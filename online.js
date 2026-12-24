// Игра с живым соперником без своего сервера и без аккаунтов. Страницы обмениваются короткими сообщениями через два открытых MQTT-сервера
// сразу: если один лежит, работает другой, а повторы ничего не портят, потому что пересылается всё состояние партии, а не отдельный ход.
export const TIMES = { '180+2': ['3 + 2', '3 min + 2 sec per move'], '900+0': ['15 min', 'No added time'] };
const HOSTS = globalThis.FT_HOSTS ?? ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'], ROOT = globalThis.FT_ROOT ?? 'fish-tank-chess/1/';
const enc = new TextEncoder(), dec = new TextDecoder(), rnd = () => [...crypto.getRandomValues(new Uint8Array(9))].map((b) => b.toString(16).padStart(2, '0')).join('');
const str = (s) => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
const pack = (head, body) => { const o = [head]; let n = body.length; do { const d = n % 128; n = n >> 7; o.push(n ? d | 128 : d); } while (n); return new Uint8Array([...o, ...body]); };

/** Одно соединение MQTT 3.1.1: подписка, отправка, проверка связи и повторное подключение. */
class Link {
  constructor(url, on) { this.url = url; this.on = on; this.subs = new Set(); this.up = false; this.off = false; this.fails = 0; this.open(); }
  open() {
    clearTimeout(this.rt); if (this.off) return; this.buf = new Uint8Array(0); this.asked = 0; this.born = Date.now(); let w;
    try { w = this.ws = new WebSocket(this.url, 'mqtt'); } catch { return this.again(); }
    w.binaryType = 'arraybuffer'; w.onopen = () => w.send(pack(16, [...str('MQTT'), 4, 2, 0, 180, ...str('ft' + rnd())]));
    w.onmessage = (e) => { if (this.ws === w) this.read(new Uint8Array(e.data)); }; w.onclose = () => { if (this.ws === w) this.again(); }; w.onerror = () => {};
  }
  again() { const was = this.up; this.up = false; this.ws = null; if (was) this.on(null); if (!this.off) { clearTimeout(this.rt); this.rt = setTimeout(() => this.open(), Math.min(15000, 700 * 2 ** this.fails++)); } }
  drop() { const w = this.ws; if (w) { w.onclose = null; try { w.close(); } catch {} } this.again(); }
  read(b) { this.asked = 0; const a = new Uint8Array(this.buf.length + b.length); a.set(this.buf); a.set(b, this.buf.length); this.buf = a;
    for (;;) { const q = this.buf; let n = 0, k = 1, i = 1; for (;; i++) { if (i >= q.length) return; n += (q[i] & 127) * k; k *= 128; if (!(q[i] & 128)) break; if (i > 4) return this.drop(); }
      const at = i + 1; if (n > 65536) return this.drop(); if (q.length < at + n) return; const p = q.subarray(at, at + n), type = q[0] >> 4; this.buf = q.slice(at + n);
      if (type === 2) { if (p[1]) return this.drop(); this.up = true; this.fails = 0; for (const t of this.subs) this.sub(t); this.on(null); }
      else if (type === 3 && n < 12000) { const l = (p[0] << 8) + p[1], t = dec.decode(p.subarray(2, 2 + l)); let m; try { m = JSON.parse(dec.decode(p.subarray(2 + l + (q[0] & 6 ? 2 : 0)))); } catch { continue; } if (m && typeof m === 'object') this.on(t, m); } } }
  send(p) { if (this.up && this.ws?.readyState === 1) this.ws.send(p); }
  sub(t) { this.subs.add(t); this.send(pack(130, [0, 1, ...str(t), 0])); }
  unsub(t) { this.subs.delete(t); this.send(pack(162, [0, 1, ...str(t)])); }
  pub(t, m) { this.send(pack(48, [...str(t), ...enc.encode(JSON.stringify(m))])); }
  /** Молчит на проверку 10 секунд — соединение мёртвое, открываем новое. */
  check() { const n = Date.now(); if (this.up) { if (this.asked && n - this.asked > 10000) return this.drop(); if (!this.asked) { this.asked = n; this.send(new Uint8Array([192, 0])); } } else if (this.ws && n - this.born > 12000) this.drop(); }
  close() { this.off = true; clearTimeout(this.rt); const w = this.ws; this.ws = null; this.up = false; if (w) { w.onclose = null; try { w.close(); } catch {} } }
}

export const clean = (s) => String(s ?? '').replace(/[\p{C}"\\[\]{}<>;]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 18);
const isId = (s) => typeof s === 'string' && /^[0-9a-f]{18}$/.test(s);
/** on: changed() — список или связь изменились, start(партия) — соперник нашёлся, game(сообщение) — пришло состояние партии, fail(текст). */
export class Online {
  constructor(on) { this.on = on; this.id = rnd(); this.links = null; this.seen = new Map(); this.wait = null; this.join = null; this.last = null; this.gid = null; this.name = ''; this.n = 0; }
  get up() { return !!this.links?.some((l) => l.up); }
  open() { if (this.links) return; this.links = HOSTS.map((u) => new Link(u, (t, m) => t ? this.got(t, m) : this.linked())); for (const t of ['lobby', 'to/' + this.id, ...(this.gid ? ['game/' + this.gid] : [])]) this.links.forEach((l) => l.sub(ROOT + t)); this.timer = setInterval(() => this.beat(), 2000); }
  close() { if (!this.links) return; this.cancel(); clearInterval(this.timer); const l = this.links; this.links = null; this.seen.clear(); setTimeout(() => l.forEach((x) => x.close()), 300); }
  wake() { this.links?.forEach((l) => { if (l.up) l.check(); else { l.fails = 0; l.drop(); } }); }
  pub(t, m) { this.links?.forEach((l) => l.pub(ROOT + t, m)); }
  linked() { if (this.up) { this.pub('lobby', { k: 'who' }); this.tell(); if (this.gid) this.on.linked?.(); } this.on.changed(); }
  tell() { if (this.wait) this.pub('lobby', { k: 'wait', id: this.id, name: this.name, tc: this.wait }); }
  beat() { const now = Date.now(); this.n++; if (this.n % 5 === 0) this.links?.forEach((l) => l.check()); if (this.n % 3 === 0 && !this.gid) { this.pub('lobby', { k: 'who' }); this.tell(); }
    let gone = false; for (const [k, v] of this.seen) if (now - v.at > 21000) { this.seen.delete(k); gone = true; } if (gone) this.on.changed();
    if (this.join) { if (now - this.join.at > 9000) { this.join = null; this.on.fail('This player is no longer waiting.'); this.on.changed(); } else this.ask(); } }
  /** Встать в очередь. Если кто-то уже ждёт с тем же временем, сразу играем с ним. */
  queue(tc, name) { if (!TIMES[tc]) return; this.name = clean(name) || 'Player'; this.wait = tc; this.tell(); this.pair(); this.on.changed(); }
  cancel() { if (this.wait) this.pub('lobby', { k: 'bye', id: this.id }); this.wait = this.join = null; }
  pair() { if (!this.wait || this.join) return; for (const [id, v] of this.seen) if (v.tc === this.wait && !v.no && this.id < id) return this.to(id); }
  to(id, name) { const v = this.seen.get(id); if (!v || this.join) return; if (name != null) this.name = clean(name) || 'Player'; this.join = { id, tc: v.tc, at: Date.now() }; this.ask(); this.on.changed(); }
  ask() { this.pub('to/' + this.join.id, { k: 'join', id: this.id, name: this.name, tc: this.join.tc }); }
  got(t, m) { t = t.slice(ROOT.length);
    if (t === 'lobby') { if (m.k === 'who') { if (this.wait && Date.now() - (this.told ?? 0) > 700) { this.told = Date.now(); this.tell(); } return; } if (!isId(m.id) || m.id === this.id) return;
      if (m.k === 'bye') { if (this.seen.delete(m.id)) this.on.changed(); } else if (m.k === 'wait' && TIMES[m.tc] && (this.seen.has(m.id) || this.seen.size < 60)) { const o = this.seen.get(m.id), name = clean(m.name) || 'Player'; this.seen.set(m.id, { name, tc: m.tc, at: Date.now(), no: o?.no }); if (!o || o.name !== name || o.tc !== m.tc) this.on.changed(); this.pair(); } }
    else if (t === 'to/' + this.id) { if (!isId(m.id)) return;
      if (m.k === 'join') { if (this.last?.id === m.id && this.gid === this.last.m.gid) return this.pub('to/' + m.id, this.last.m); // ответ потерялся: повторяем
        if (!this.wait || m.tc !== this.wait) return this.pub('to/' + m.id, { k: 'no', id: this.id }); if (this.join && (this.join.id !== m.id || this.id > m.id)) return; // встречные приглашения: партию открывает меньший номер
        const you = crypto.getRandomValues(new Uint8Array(1))[0] & 1 ? 'w' : 'b', s = { k: 'start', id: this.id, name: this.name, gid: rnd(), tc: this.wait, you }; this.last = { id: m.id, m: s }; this.pub('to/' + m.id, s); this.begin(s.gid, s.tc, you === 'w' ? 'b' : 'w', m.name); }
      else if (this.join?.id !== m.id) return;
      else if (m.k === 'no') { const v = this.seen.get(m.id); if (v) v.no = true; this.seen.delete(m.id); this.join = null; this.on.fail('This player already started a game.'); this.on.changed(); }
      else if (m.k === 'start' && isId(m.gid) && m.tc === this.join.tc && (m.you === 'w' || m.you === 'b')) this.begin(m.gid, m.tc, m.you, m.name); }
    else if (this.gid && t === 'game/' + this.gid) this.on.game(m); }
  begin(gid, tc, color, name) { this.cancel(); this.enter(gid); this.on.start({ gid, tc, color, name: clean(name) || 'Player' }); }
  enter(gid) { if (this.gid === gid) return; this.leave(); this.gid = gid; this.links?.forEach((l) => l.sub(ROOT + 'game/' + gid)); }
  leave() { if (!this.gid) return; const t = ROOT + 'game/' + this.gid; this.gid = null; this.links?.forEach((l) => l.unsub(t)); }
  game(m) { if (this.gid) this.pub('game/' + this.gid, m); }
}
