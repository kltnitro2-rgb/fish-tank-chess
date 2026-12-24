// Тренажёр дебютов. У каждого дебюта короткий курс: главные линии (сколько — у каждого своё), потом следующий шаг, редкие варианты спрятаны.
// Линия учится в два прохода: сначала со стрелками, потом по памяти. Засчитана, когда по памяти сыграна без ошибок.
import { Chess } from './chess.js'; import { ROUNDS } from './plan.js';
const uci = (s) => s.match(/[a-h][1-8][a-h][1-8][qrbn]?(?=$|[a-h][1-8])/g) ?? [], mv = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }), pre = (l, u) => u.every((x, i) => l.u[i] === x);
export const trainer = ({ board, evalbar, view, patch, esc, I, icon, store, sfx, still, on, pairs, reveal, START }) => ({
  db: null, all: false, rare: false, q: '', o: null, side: null, L: [], goal: null, phase: null, u: [], miss: 0, slip: 0, done: false, msg: null, t: 0,
  get prog() { return store.get('course', {}); },
  got(name = this.o?.name, side = this.side) { return new Set(this.prog[name + '|' + side] ?? []); },
  async load() { if (this.db) return; try { const r = await (await fetch('./openings.json')).json(); this.db = r.list.map(([name, side, main, core, rare]) => ({ name, side, main, core, rare })); this.start = r.start; this.pop = r.popular; } catch { this.fail = true; } if (on()) this.render(); },
  /** Дебюты, где выучены все главные линии. */
  known() { const P = this.prog; return (this.db ?? []).flatMap((o) => ['w', 'b'].filter((s) => { const g = new Set(P[o.name + '|' + s] ?? []); return o.main.slice(0, o.core).every((x) => g.has(x[1])); }).map((side) => ({ name: o.name, side, n: P[o.name + '|' + side].length }))); },
  wipe(name, side) { const p = this.prog; delete p[name + '|' + side]; store.set('course', p); },
  find(n) { return this.db.find((x) => x.name === n); },
  /** Страница дебюта: что учить и что уже выучено. */
  pick(name, side) { clearTimeout(this.t); const o = this.find(name); if (!o) return; if (this.o !== o) this.rare = false; this.o = o; this.side = side ?? o.side; this.L = [...o.main.map(([t, s, idea], i) => ({ t, k: s, u: uci(s), idea, lvl: i < o.core ? 0 : 1 })), ...o.rare.map(([t, s]) => ({ t, k: s, u: uci(s), lvl: 2 }))]; this.plan(); },
  plan() { clearTimeout(this.t); Object.assign(this, { goal: null, phase: null, u: [], done: false, msg: null, fx: null }); board.flip(this.side === 'b'); sfx.cut(); this.render(); },
  /** Что учить дальше: сначала главное, потом следующий шаг. Редкое само не предлагается, только если человек уже учит редкое. */
  after(l) { const g = this.got(), todo = this.L.filter((x) => !g.has(x.k) && x !== l); return todo.find((x) => x.lvl < 2) ?? (l?.lvl === 2 ? todo[0] : null) ?? null; },
  go(l, phase = 'learn', rd = 1) { clearTimeout(this.t); if (!l) return this.plan(); this.goal = l; Object.assign(this, { phase, rd, u: [], miss: 0, slip: 0, done: false, msg: null, fresh: false }); sfx.cut(); this.render(); this.reply(600); },
  mix() { const g = this.got(), l = this.L.filter((x) => g.has(x.k)), p = l.length > 1 ? l.filter((x) => x !== this.goal) : l; this.go(p[Math.random() * p.length | 0], 'mix'); },
  chess() { const c = new Chess(); for (const x of this.u) c.move(mv(x)); return c; },
  get mine() { return (this.u.length % 2 === 0) === (this.side === 'w'); },
  get want() { return this.goal?.u[this.u.length]; },
  legal(s) { return this.goal && !this.done && this.mine ? this.chess().moves({ square: s, verbose: true }) : []; },
  userMove(x) {
    if (!this.goal || this.done || !this.mine) return this.render(); const g = this.got();
    if (x !== this.want && this.phase === 'mix') { const l = this.L.find((q) => g.has(q.k) && pre(q, [...this.u, x])); if (l) this.goal = l; } // в повторении годится любая выученная линия
    if (x !== this.want) {
      const san = this.chess().move(mv(x)).san, book = this.L.some((l) => pre(l, [...this.u, x])); this.miss++; if (!book && this.phase !== 'learn') this.slip++;
      this.msg = ['no', this.phase === 'learn' ? `This line does not play ${san}. Follow the arrow.` : (book ? `${san} is a known move too, but this line goes another way.` : `${san} is not the move here.`) + (this.miss > 1 ? ' The arrow shows it.' : ' Try again.')]; if (this.miss > 1 && this.phase !== 'learn') this.slip ||= 1; return this.render();
    }
    this.play(x); this.msg = ['ok', this.phase === 'learn' ? 'Good. Remember this move.' : 'Correct.']; this.miss = 0; this.finish(); this.render(); this.reply();
  },
  play(x) { const m = this.chess().move(mv(x)); this.u.push(x); if (on()) this.fx = m; },
  finish() { if (this.u.length < this.goal.u.length) return; this.done = true; if (this.phase === 'learn' || this.slip || (this.phase === 'recall' && this.rd < ROUNDS)) return; const p = this.prog, k = this.o.name + '|' + this.side, a = this.got(), n = a.size; a.add(this.goal.k); p[k] = [...a]; store.set('course', p); this.fresh = a.size > n; },
  reply(ms = 420) { clearTimeout(this.t); if (!this.goal || this.done || this.mine) return; this.t = setTimeout(() => { if (!on() || !this.goal || this.mine) return; this.play(this.want); this.finish(); this.render(); }, ms); },
  show() { if (this.done || !this.mine) return; this.slip++; this.miss = 2; this.msg = ['no', 'The arrow shows the move.']; this.render(); },
  /** Главная кнопка после линии: всегда ведёт вперёд. */
  next() {
    if (this.phase === 'learn') return this.go(this.goal, 'recall'); if (this.phase === 'mix') return this.mix(); if (this.slip || this.rd < ROUNDS) return this.go(this.goal, 'recall', this.slip ? this.rd : this.rd + 1);
    this.go(this.after(this.goal));
  },
  again() { this.go(this.goal, this.phase); }, skip() { this.go(this.after(this.goal) ?? this.L.filter((x) => x.lvl < 2 && x !== this.goal)[0]); },
  wake() { if (this.o) { board.flip(this.side === 'b'); this.reply(500); } }, sleep() { clearTimeout(this.t); },
  back() { if (this.goal) return this.plan(); clearTimeout(this.t); this.o = null; board.flip(false); this.render(); },
  render() {
    if (!on()) return; const c = this.goal ? this.chess() : new Chess(), last = this.goal && this.u.at(-1), go = this.goal && !this.done, w = go && this.mine && (this.phase === 'learn' || this.miss > 1) && this.want; board.sel = null;
    board.set(c.fen(), { last: last && [last.slice(0, 2), last.slice(2, 4)], arrows: w ? [[w.slice(0, 2), w.slice(2, 4), '#96bc4b']] : [] }); evalbar(null, false);
    if (this.fx) { const m = this.fx; this.fx = null; this.knock(m); }
    const strip = (you) => `<img class="av" src="./avatars/${you ? 'you' : 'max'}.svg" alt=""><div><b>${you ? 'You' : 'Opening book'}</b></div>`;
    for (const [id, you] of [['#top', false], ['#bottom', true]]) { const e = document.querySelector(id); patch(e, strip(you)); e.classList.toggle('turn', !!go && this.mine === you); }
    !this.o ? this.list() : this.goal ? this.drill() : this.page();
  },
  // ── Список дебютов ──
  row(o, sub, side = o.side) { const g = this.got(o.name, side), n = o.main.slice(0, o.core).filter((x) => g.has(x[1])).length; return `<button class="op" data-key="${esc(o.name)}" data-open="${esc(o.name)}"><img src="./pieces/${side === 'w' ? 'w' : 'o'}K.svg" alt="${side === 'w' ? 'White' : 'Black'}"><span><b>${esc(o.name)}</b><small>${sub ? esc(sub) + ', ' : ''}${n ? `${n} of ${o.core} learned` : `${o.core} main ${o.core === 1 ? 'line' : 'lines'}`}</small></span>${n === o.core ? `<i class="okk">${I.ok}</i>` : `<i class="pbar"><i style="width:${n / o.core * 100}%"></i></i>`}</button>`; },
  rows() {
    const q = this.q.trim().toLowerCase(), db = this.db ?? []; if (q) { const own = (o) => o.name.toLowerCase().includes(q), l = db.filter((o) => own(o) || [...o.main, ...o.rare].some(([n]) => n.toLowerCase().includes(q))).sort((a, b) => own(b) - own(a) || b.rare.length - a.rare.length); return l.length ? l.slice(0, 40).map((o) => this.row(o)).join('') : '<p class="status">No opening with this name.</p>'; }
    const P = this.prog, begun = db.filter((o) => ['w', 'b'].some((k) => P[o.name + '|' + k]?.length)), pop = this.pop.map((n) => this.find(n)).filter((o) => o && !begun.includes(o)), rest = db.filter((o) => !begun.includes(o) && !this.pop.includes(o.name));
    return `${begun.length ? `<h3>Continue</h3>${begun.map((o) => this.row(o, '', P[o.name + '|' + o.side]?.length ? o.side : o.side === 'w' ? 'b' : 'w')).join('')}` : ''}<h3>Popular</h3>${pop.map((o) => this.row(o)).join('')}<h3>All openings</h3>${this.all ? rest.map((o) => this.row(o)).join('') : `<div class="pad"><button class="btn" style="width:100%" data-act="allopen">Show ${rest.length} more openings</button></div>`}<div style="height:14px"></div>`;
  },
  list() { view('train', `<div class="ph"><button class="l" data-act="plan0" aria-label="Back to your plan">${I.back}</button>${icon('book')}All openings</div><div class="pad" style="padding-bottom:4px"><input id="opq" style="width:100%" placeholder="Find an opening" value="${esc(this.q)}" autocomplete="off" aria-label="Find an opening"></div><div class="scroll" id="oplist">${this.fail ? '<p class="status">The list of openings did not load. Reload the page.</p>' : this.db ? this.rows() : '<p class="status">Loading openings…</p>'}</div>`); },
  // ── Курс одного дебюта ──
  page() {
    const o = this.o, g = this.got(), core = this.L.filter((l) => !l.lvl), more = this.L.filter((l) => l.lvl === 1), rare = this.L.filter((l) => l.lvl === 2), n = core.filter((l) => g.has(l.k)).length, nx = this.after(), all = n === core.length;
    const line = (l) => { const i = this.L.indexOf(l), ok = g.has(l.k); return `<button class="ln ${ok ? 'won' : ''} ${l === nx ? 'on' : ''}" data-line="${i}"><em>${ok ? I.ok : l.lvl === 2 ? '' : l.lvl ? '+' : i + 1}</em><span><b>${esc(l.t)}</b><small>${l.idea ? esc(l.idea) : `${Math.ceil(l.u.length / 2)} moves`}</small></span></button>`; };
    view('course' + o.name, `<div class="ph"><button class="l" data-act="openings" aria-label="Back">${I.back}</button>${icon('book')}${esc(o.name)}</div>
    <div class="pad"><div class="seg two">${[['w', 'White'], ['b', 'Black']].map(([c, s]) => `<button data-train="${c}" class="${this.side === c ? 'on' : ''}">Play ${s}</button>`).join('')}</div><p class="note" style="padding:10px 2px 6px">${all ? `You know the main ${core.length > 1 ? 'lines' : 'line'}. This is enough to play it!` : `${n} of ${core.length} main ${core.length > 1 ? 'lines' : 'line'} learned`}</p><i class="pbar wide"><i style="width:${n / core.length * 100}%"></i></i></div>
    <div class="scroll"><h3>${core.length > 1 ? `Learn these ${core.length} first` : 'Learn this first'}</h3>${core.map(line).join('')}${more.length ? `<h3>Next step, when you are ready</h3>${more.map(line).join('')}` : ''}${rare.length ? `<h3>Rare variations</h3>${this.rare ? rare.map(line).join('') : `<div class="pad"><button class="btn" style="width:100%" data-act="rare">Show ${rare.length} rare ${rare.length === 1 ? 'line' : 'lines'}</button></div>`}` : ''}<div style="height:14px"></div></div>
    <div class="foot">${nx ? `<button class="go" data-act="tstart">${n || g.size ? (all ? 'Learn more' : 'Continue') : 'Start'}</button>` : ''}${g.size ? `<button class="${nx ? 'btn' : 'go'}" style="width:100%${nx ? ';margin-top:10px' : ''}" data-act="tmix">Practice what I know</button>` : ''}</div>`);
  },
  // ── Сама линия ──
  drill() {
    const o = this.o, l = this.goal, g = this.got(), core = this.L.filter((x) => !x.lvl), n = core.filter((x) => g.has(x.k)).length, sans = this.chess().history(), ph = this.phase, clean = this.done && !this.slip, nx = this.after(l), full = this.fresh && !l.lvl && core.length > 1 && n === core.length;
    let k = this.msg?.[0], h, t, btn;
    if (!this.done) { h = k === 'no' ? 'Not this move' : k === 'ok' ? 'Correct' : ph === 'learn' ? 'Follow the arrows' : 'From memory'; t = this.msg?.[1] ?? (ph === 'learn' ? l.idea ?? 'Play the moves and try to remember them.' : ph === 'mix' ? 'The book picks the line. Answer from memory.' : 'Now play the same line without arrows.'); }
    else if (ph === 'learn') { k = 'ok'; h = 'You have seen the line'; t = 'Now play it from memory.'; btn = 'Play from memory'; }
    else if (!clean) { k = 'no'; h = 'Almost'; t = `${this.slip} ${this.slip === 1 ? 'mistake' : 'mistakes'}. ${ph === 'mix' ? 'Repeat this line once more.' : 'Play it once more without mistakes.'}`; btn = ph === 'mix' ? 'Next' : 'Try again'; }
    else if (ph === 'recall' && this.rd < ROUNDS) { k = 'ok'; h = `${this.rd} of ${ROUNDS} from memory`; t = 'Correct. Play it again to remember it better.'; btn = 'Play again'; }
    else { k = 'ok'; h = ph === 'mix' ? 'Correct' : full ? 'Main lines done!' : 'Line learned'; t = ph === 'mix' ? 'No mistakes.' : full ? `You know the main lines of the ${o.name}. This is enough to play it.` : l.idea ?? 'No mistakes.'; btn = ph === 'mix' ? 'Next' : full ? 'Practice them mixed' : nx ? `Next: ${nx.t}` : 'Back to the course'; }
    const act = this.done && full && ph !== 'mix' ? 'tmix' : 'tnext';
    view('drill' + o.name, `<div class="ph"><button class="l" data-act="openings" aria-label="Back">${I.back}</button>${icon('book')}${esc(o.name)}</div>
    <div class="pad lhead"><b>${ph === 'mix' && !this.done ? 'Practice' : esc(l.t)}</b><span>${l.lvl ? '' : ph === 'mix' ? '' : `Line ${core.indexOf(l) + 1} of ${core.length}`}</span></div>${ph === 'mix' ? '' : `<div class="pad steps"><i class="${ph === 'learn' && !this.done ? 'on' : 'ok'}">1. With arrows</i><i class="${ph === 'recall' ? (clean ? 'ok' : 'on') : ''}">2. From memory${ph === 'recall' ? `, ${this.rd} of ${ROUNDS}` : ` ×${ROUNDS}`}</i></div>`}
    <div class="coach"><img src="./avatars/max.svg" alt=""><div class="bub"><div class="swap" data-key="${ph + this.u.length + '/' + this.miss + this.done}"><div class="t">${k === 'ok' ? icon('best') : k === 'no' ? icon('inaccuracy') : icon('book')}${h}</div>${esc(t)}</div></div></div>
    <div class="pad"><i class="pbar wide"><i style="width:${this.u.length / l.u.length * 100}%"></i></i></div><div class="scroll" style="margin-top:10px">${sans.length ? pairs(sans, sans.length, START) : ''}</div>
    <div class="foot">${this.done ? `<button class="go s" style="width:100%;margin-bottom:10px" data-act="${act}">${esc(btn)}</button><div class="row"><button class="btn" data-act="tagain">${I.back}Repeat</button><button class="btn" data-act="tplan">All lines</button></div>` : `<div class="row">${ph === 'learn' ? '' : `<button class="btn" data-act="tshow" ${this.mine ? '' : 'disabled'}>${I.bulb}Show move</button>`}${ph === 'mix' ? '<button class="btn" data-act="tplan">All lines</button>' : '<button class="btn" data-act="tskip">Skip line</button>'}</div>`}</div>`); reveal();
  },
});
