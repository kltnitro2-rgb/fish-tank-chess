// Доска: рисует позицию и ловит жесты. Правил не знает: спрашивает legal(from), о ходе сообщает через onMove.
// Источник правды — FEN, переданный в set(). Анимация только догоняет его и может быть прервана в любой момент:
// у каждой клетки ровно один живой элемент фигуры, съеденные уходят в ghosts и снимаются по таймеру.
import { T, EASE, still, glideTime, anim, leave } from './motion.js';
import { readFen } from './premove.js';
import { Fx } from './fx.js';
const G = {
  brilliant: '<path d="M5 3.600h2.900l-.4 6.800H5.400zM10.100 3.600H13l-.4 6.800h-2.100z"/><circle cx="6.450" cy="13" r="1.400"/><circle cx="11.550" cy="13" r="1.400"/>',
  great: '<path d="M7.400 3.400h3.200l-.5 7.200H7.900z"/><circle cx="9" cy="13.200" r="1.550"/>',
  best: '<path d="M9 2.900l1.800 3.900 4.200.5-3.100 2.900.8 4.200L9 12.300l-3.700 2.100.8-4.200L3 7.300l4.200-.5z"/>',
  excellent: '<path d="M4 8.200h2.100v6H4zM7 8.300l2.200-4.800c1.300 0 1.900.9 1.700 2l-.4 2h3c1 0 1.500.8 1.300 1.600l-1 3.900c-.2.800-.7 1.200-1.500 1.200H8.400L7 13.700z"/>',
  good: '<path d="M7.400 13.600L3.600 9.800l1.700-1.700 2.100 2.100 5.300-5.300 1.700 1.700z"/>',
  book: '<path d="M3 4.700c2-.7 3.900-.5 5.500.6v8.400C6.900 12.700 5 12.500 3 13.100zM15 4.700c-2-.7-3.900-.5-5.500.6v8.400c1.600-1 3.500-1.200 5.500-.6z"/>',
  forced: '<path d="M3.500 7.700h6V4.900L14.700 9l-5.200 4.100v-2.800h-6z"/>',
  inaccuracy: '<path d="M3.600 6.500C3.700 4.500 5 3.500 6.700 3.500c1.800 0 3 1 3 2.500 0 1.300-.7 1.900-1.500 2.500-.6.500-.8.800-.8 1.700H5.500c0-1.600.4-2.200 1.200-2.900.6-.5.9-.7.900-1.200s-.4-.8-.9-.8c-.700 0-1.100.4-1.200 1.200zM11.300 3.600H14l-.4 6.600h-1.900z"/><circle cx="6.500" cy="12.900" r="1.250"/><circle cx="12.650" cy="12.900" r="1.250"/>',
  mistake: '<path d="M5.200 6.800C5.300 4.600 6.900 3.300 9.100 3.300c2.300 0 3.800 1.300 3.800 3.100 0 1.600-.9 2.300-1.900 3.100-.7.600-.9 1-.9 1.800H7.800c0-1.900.5-2.500 1.500-3.400.7-.6 1.100-.8 1.100-1.500 0-.6-.5-1-1.200-1-.900 0-1.400.5-1.500 1.400z"/><circle cx="8.950" cy="13.800" r="1.500"/>',
  blunder: '<path d="M2.300 6.500C2.400 4.500 3.700 3.500 5.400 3.500c1.800 0 3 1 3 2.500 0 1.300-.7 1.900-1.500 2.500-.6.500-.8.800-.8 1.700H4.200c0-1.600.4-2.200 1.200-2.900.6-.5.9-.7.900-1.200s-.4-.8-.9-.8c-.7 0-1.100.4-1.200 1.200zM9.500 6.500c.1-2 1.400-3 3.100-3 1.800 0 3 1 3 2.500 0 1.300-.7 1.900-1.500 2.500-.6.500-.8.800-.8 1.700h-1.900c0-1.600.4-2.200 1.200-2.900.6-.5.9-.7.900-1.200s-.4-.8-.9-.8c-.7 0-1.100.4-1.200 1.200z"/><circle cx="5.200" cy="12.900" r="1.300"/><circle cx="12.400" cy="12.900" r="1.300"/>',
  miss: '<path d="M5.700 4.100L9 7.400l3.300-3.300 1.600 1.600L10.600 9l3.300 3.300-1.600 1.600L9 10.600l-3.300 3.300-1.600-1.600L7.400 9 4.100 5.700z"/>',
  win: '<path d="M3.600 5.400l2.900 2.500L9 4l2.500 3.900 2.900-2.500-1 6.300H4.600zM4.700 12.600h8.600v1.500H4.700z"/>',
  mate: '<g transform="rotate(90 9 9)"><path d="M8.200 2.600h1.600v1.300h1.300v1.400H9.800v1.300c1.200-1.300 4.300-1.200 4.300 1 0 1.600-1.300 2.200-1.700 3.700H5.600C5.200 9.800 3.900 9.200 3.900 7.600c0-2.200 3.100-2.300 4.300-1V5.300H6.900V3.900h1.300zM5.400 12.300h7.200v2H5.400z"/></g>',
  draw: '<path d="M4.300 6h9.400v2.100H4.300zM4.300 9.900h9.400V12H4.300z"/>',
};
export const icon = (c) => `<svg class="ic" viewBox="0 0 18 18"><circle cx="9" cy="9.500" r="8.300" fill="#0004"/><circle cx="9" cy="9" r="8.500" fill="var(--${c})"/><g fill="#fff">${G[c]}</g></svg>`;
const F = 'abcdefgh', NS = 'http://www.w3.org/2000/svg';
const div = (cls, parent) => { const e = document.createElement('div'); e.className = cls; parent?.append(e); return e; };
const col = (s) => F.indexOf(s[0]), far = (a, b) => Math.hypot(col(a) - col(b), a[1] - b[1]);

export class Board {
  constructor(el, { legal, onMove, onCancel = () => false, onTap = () => false, onOut = () => false }) {
    Object.assign(this, { el, legal, onMove, onCancel, onTap, onOut, flipped: false, pcs: new Map(), ghosts: new Set(), marksOn: new Map(), topOn: new Map(), arrowsOn: new Map(), sel: null, user: [], sys: [], reds: new Set(), marks: { badges: [], pre: [] }, impact: 0 });
    this.under = div('under', el); this.coords = div('coords', el); this.layer = div('men', el); this.over = div('over', el);
    this.hov = div('sq hov', this.under); this.svg = document.createElementNS(NS, 'svg'); this.svg.setAttribute('viewBox', '0 0 8 8'); this.svg.setAttribute('class', 'arrows'); this.over.append(this.svg);
    el.addEventListener('pointerdown', (e) => this.down(e)); el.addEventListener('pointermove', (e) => this.move(e));
    el.addEventListener('pointerup', (e) => this.up(e)); el.addEventListener('pointercancel', () => this.cancel());
    el.addEventListener('pointerleave', () => { if (!this.drag) this.hover(null); });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    this.parts = new Fx(el); setTimeout(() => this.parts.warm()); this.drawCoords();
  }
  // Частицы для сделанного хода; позиция уже показана через set()
  fx(m, o = {}) {
    const at = (s) => this.xy(s).map((v) => v + .5); at.king = (c) => { const k = [...this.pcs].find(([, p]) => p.type === c + 'K'); return k && at(k[0]); };
    this.parts.move(m, at, { wait: this.impact, ...o });
  }
  xy(s) { const x = col(s), y = 8 - s[1]; return this.flipped ? [7 - x, 7 - y] : [x, y]; }
  at(e, r = this.el.getBoundingClientRect()) {
    let x = Math.floor((e.clientX - r.left) / r.width * 8), y = Math.floor((e.clientY - r.top) / r.height * 8);
    if (x < 0 || y < 0 || x > 7 || y > 7) return null; if (this.flipped) { x = 7 - x; y = 7 - y; } return F[x] + (8 - y);
  }

  // ── Фигуры ──
  piece(type, sq) { const el = div('pc', this.layer), img = document.createElement('i'), p = { type, sq, el, img }; img.style.backgroundImage = `url(./pieces/${type}.svg)`; el.append(img); this.put(p, sq); return p; }
  put(p, sq) { const [x, y] = this.xy(sq); p.k = [x, y]; p.loose = false; p.el.style.transition = 'none'; p.el.style.translate = `${x * 100}% ${y * 100}%`; }
  // Ведёт фигуру на её клетку из того места, где она сейчас на экране. Возвращает длительность.
  place(p, kind) {
    const [x, y] = this.xy(p.shown ?? p.sq), [ox, oy] = p.k; if (x === ox && y === oy && !p.loose) return 0;
    const dropped = p.loose; p.loose = false; p.k = [x, y];
    const d = still() ? 0 : kind === 'back' ? T.back : dropped ? T.drop : glideTime(Math.hypot(x - ox, y - oy));
    p.el.style.transition = d ? `translate ${d}ms ${dropped ? EASE.out : EASE.glide}` : 'none';
    p.el.style.translate = `${x * 100}% ${y * 100}%`;
    if (d) {
      p.el.classList.add('mv'); clearTimeout(p.t); p.t = setTimeout(() => p.el.classList.remove('mv'), d + 20);
      p.hop?.cancel(); p.hop = null;
      // Вес: в полёте фигура чуть приподнята, при броске рукой мягко вжимается в клетку.
      if (!(dropped && kind)) {
        const scale = getComputedStyle(p.img).scale; // с той высоты, на которой фигура сейчас
        p.hop = dropped ? anim(p.img, [{ scale, easing: 'ease-in' }, { scale: .955, offset: .5, easing: 'ease-out' }, { scale: 1 }], { duration: d + 80, easing: 'linear' })
          : anim(p.img, [{ scale, easing: 'ease-out' }, { scale: p.type[1] === 'N' ? 1.13 : 1.08, offset: .3, easing: 'ease-in-out' }, { scale: 1, offset: .82 }, { scale: 1 }], { duration: d, easing: 'linear' });
      }
    }
    return dropped ? 0 : d;
  }
  ghost(p, delay, to) {
    if (still()) return p.el.remove();
    clearTimeout(p.t); p.el.classList.remove('mv', 'lift', 'drag', 'touch', 'sel', 'fallen'); p.el.classList.add('ghost');
    if (to) { p.shown = to; delay = this.place(p) * .8; }
    anim(p.img, [{ scale: getComputedStyle(p.img).scale }, { scale: .78 }], { delay, duration: 150, fill: 'forwards' });
    p.gone = leave(p.el, { delay, duration: 150 }); this.ghosts.add(p); setTimeout(() => this.ghosts.delete(p), delay + 170);
  }
  revive(type, sq) {
    for (const p of this.ghosts) if (p.type === type && p.sq === sq && p.el.isConnected) {
      clearTimeout(p.gone); this.ghosts.delete(p); const o = getComputedStyle(p.el).opacity; for (const a of p.el.getAnimations({ subtree: true })) if (!(a instanceof CSSTransition)) a.cancel();
      p.el.classList.remove('ghost'); p.shown = null; this.place(p); anim(p.el, [{ opacity: o }], { duration: T.fast }); return p;
    }
  }

  set(fen, { off = false, last, check, badges = [], tint, arrows = [], pre = [] } = {}) {
    this.el.classList.toggle('off', off);
    const want = readFen(fen), first = !this.pcs.size, free = new Set(), need = new Set(), changed = fen !== this.fen;
    for (const [s, p] of this.pcs) if (want.get(s) !== p.type) { free.add(p); this.pcs.delete(s); }
    for (const s of want.keys()) if (!this.pcs.has(s)) need.add(s);
    const take = (p, s) => { free.delete(p); need.delete(s); p.sq = s; p.shown = null; this.pcs.set(s, p); };
    const from = last && [...free].find((p) => p.sq === last[0]); let promo = null;
    // 1. Сам последний ход, в том числе превращение пешки.
    if (from && need.has(last[1])) {
      if (want.get(last[1]) === from.type) take(from, last[1]);
      else if (from.type[1] === 'P' && want.get(last[1])[0] === from.type[0]) { promo = from; free.delete(from); }
    }
    // 2. Остальное (рокировка, отмена, прыжок по партии): каждой клетке ближайшая такая же фигура.
    const pairs = []; for (const p of free) for (const s of need) if (want.get(s) === p.type) pairs.push([far(p.sq, s), p, s]);
    for (const [, p, s] of pairs.sort((a, b) => a[0] - b[0])) if (free.has(p) && need.has(s)) take(p, s);
    // 3. Отмена превращения: пешка выезжает обратно с клетки ферзя.
    for (const s of [...need]) if (want.get(s)[1] === 'P') {
      const q = [...free].find((p) => p.type[0] === want.get(s)[0] && p.type[1] !== 'P' && '18'.includes(p.sq[1]) && far(p.sq, s) < 1.5); if (!q) continue;
      free.delete(q); this.ghost(q, 0); take(this.piece(want.get(s), q.sq), s);
    }
    // 4. Двигаем всех, запоминаем момент касания: к нему привязаны звук, взятие и значки.
    let long = 0; this.impact = 0;
    for (const p of this.pcs.values()) { if (this.drag?.on && this.drag.p === p && p.sq === this.drag.s) continue; const d = this.place(p); long = Math.max(long, d); if (last && p.sq === last[1]) this.impact = d * .6; }
    if (promo) { promo.shown = last[1]; const d = this.place(promo); this.impact = d * .6; promo.sq = last[1]; this.ghost(promo, d * .7); }
    if (!last) this.impact = long * .6;
    for (const p of free) this.ghost(p, this.impact * .65, last && p.sq === last[0] ? last[1] : null); // фигура, съеденная премувом сразу после своего хода, сначала доезжает
    for (const s of need) {
      let p = this.revive(want.get(s), s);
      if (!p) { p = this.piece(want.get(s), s); const [x, y] = p.k, up = promo && s === last[1]; anim(p.el, [{ opacity: 0, scale: up ? .6 : .86 }, {}], { duration: up ? 220 : 190, delay: first ? (x + y) * 9 : up ? this.impact : long * .3, fill: 'backwards', easing: up ? EASE.spring : EASE.out }); }
      this.pcs.set(s, p);
    }
    // 5. Начатый жест переживает чужой ход, если фигура на месте и ещё может ходить.
    const alive = (s, p) => this.pcs.get(s) === p && this.legal(s).length > 0;
    if (this.drag && !alive(this.drag.s, this.drag.p)) this.cancel();
    if (this.sel && !(this.selPc && alive(this.sel, this.selPc))) this.sel = null;
    if (this.promo && !alive(this.promo.from, this.promo.p)) this.closePromo();
    else if (this.promo) { this.promo.p.shown = this.promo.to; this.place(this.promo.p); this.hideVictim(true); }
    if (changed && !pre.length) { this.user = []; this.reds.clear(); }
    this.hs = undefined;
    this.fen = fen; this.marks = { last, check, badges, tint, pre }; this.sys = arrows;
    const down = badges.find((b) => b.cls === 'mate')?.sq;
    for (const [s, p] of this.pcs) { p.el.classList.toggle('fallen', s === down); p.el.classList.toggle('under', s === this.promo?.to); }
    this.el.style.setProperty('--at', Math.round(this.impact) + 'ms'); this.draw();
  }
  flip(v = !this.flipped) {
    if (v === this.flipped) return; this.closePromo(); this.cancel(); this.parts.clear();
    // Старая сторона растворяется в новой: если везти 32 фигуры сквозь центр, они слипаются в кучу.
    this.shade?.remove();
    if (!still() && this.pcs.size) { const old = this.shade = this.layer.cloneNode(true); for (const e of old.children) e.className = 'pc ghost'; this.el.insertBefore(old, this.layer); leave(old, { duration: T.turn * .55 }); anim(this.layer, [{ opacity: 0 }, {}], { duration: T.turn }); }
    this.flipped = v; for (const g of this.ghosts) g.el.remove(); for (const p of this.pcs.values()) this.put(p, p.sq);
    this.drawCoords(); this.draw();
  }

  // ── Подсветка, точки, значки, стрелки ──
  drawCoords() {
    let h = '';
    for (let i = 0; i < 8; i++) {
      h += `<span class="co ${i % 2 ? 'l' : 'd'}" style="left:.7%;top:${i * 12.5 + .8}%">${this.flipped ? i + 1 : 8 - i}</span>`;
      h += `<span class="co ${i % 2 ? 'd' : 'l'}" style="right:${(7 - i) * 12.5 + .8}%;bottom:.5%">${F[this.flipped ? 7 - i : i]}</span>`;
    }
    this.coords.innerHTML = h; anim(this.coords, [{ opacity: 0 }, {}], { duration: T.turn });
  }
  // Сверяет слой с тем, что должно быть видно: новое проявляется, лишнее гаснет, общее не трогается.
  sync(map, parent, want) {
    for (const [k, el] of map) if (!want.has(k)) { map.delete(k); leave(el, { duration: k[0] === 'l' ? T.base : T.fast }); }
    for (const [k, o] of want) {
      let el = map.get(k);
      if (!el) { el = div('', parent); if (o.html) el.innerHTML = o.html; if (o.delay) el.style.setProperty('--d', o.delay + 'ms'); map.set(k, el); }
      if (el.className !== o.cls) el.className = o.cls;
      const [x, y] = this.xy(o.sq); el.style.translate = `${x * 100}% ${y * 100}%`; if (o.bg !== undefined) el.style.backgroundColor = o.bg;
    }
  }
  draw() {
    const m = this.marks, want = new Map(), mate = m.badges.some((x) => x.cls === 'mate');
    for (const s of m.last ?? []) want.set('last' + s, { sq: s, cls: 'sq last', bg: m.tint ? `color-mix(in srgb,var(--${m.tint}) 55%,transparent)` : '' });
    for (const s of m.pre) want.set('pre' + s, { sq: s, cls: 'sq pre' });
    for (const s of this.reds) want.set('red' + s, { sq: s, cls: 'sq red' });
    if (mate) { const s = m.badges.find((x) => x.cls === 'mate').sq; want.set('mated' + s, { sq: s, cls: 'sq mated', html: '<u></u>' }); } else if (m.check) want.set('check' + m.check, { sq: m.check, cls: 'sq check' });
    if (this.sel) {
      want.set('sel' + this.sel, { sq: this.sel, cls: 'sq sel' });
      for (const d of this.legal(this.sel)) if (!d.own) want.set('to' + this.sel + d.to, { sq: d.to, cls: 'sq ' + (this.pcs.has(d.to) || d.captured ? 'ring' : 'dot'), delay: Math.round(far(this.sel, d.to) * 9) });
    }
    this.selPc = this.sel ? this.pcs.get(this.sel) : null;
    for (const p of this.pcs.values()) p.el.classList.toggle('sel', p === this.selPc);
    this.sync(this.marksOn, this.under, want);
    this.sync(this.topOn, this.over, new Map(m.badges.map((x) => { const [a, b] = this.xy(x.sq); return [x.cls + x.sq + (x.label ?? ''), { sq: x.sq, cls: 'badge' + (a === 7 ? ' edge' : '') + (b === 0 ? ' topedge' : ''), html: icon(x.cls) + (x.label ? `<em style="background:var(--${x.cls})">${x.label}</em>` : '') }]; })));
    this.drawArrows();
  }
  arrow([a, b, c = '#ffaa00']) {
    let [x1, y1] = this.xy(a), [x2, y2] = this.xy(b); x1 += .5; y1 += .5; x2 += .5; y2 += .5;
    const dx = Math.abs(x2 - x1), dy = Math.abs(y2 - y1), knight = Math.round(dx * dy) === 2, kx = dx > dy ? x2 : x1, ky = dx > dy ? y1 : y2;
    const [px, py] = knight ? [kx, ky] : [x1, y1], L = Math.hypot(x2 - px, y2 - py) || 1, u = (x2 - px) / L, v = (y2 - py) / L, bx = x2 - u * .38, by = y2 - v * .38;
    const start = knight ? `${x1 + Math.sign(kx - x1) * .3} ${y1 + Math.sign(ky - y1) * .3}L${kx} ${ky}` : `${x1 + u * .3} ${y1 + v * .3}`;
    return `<path pathLength="1" d="M${start}L${bx} ${by}" stroke="${c}" stroke-width=".2" fill="none"/><path d="M${x2} ${y2}L${bx - v * .26} ${by + u * .26}L${bx + v * .26} ${by - u * .26}Z" fill="${c}"/>`;
  }
  drawArrows() {
    const want = new Map([...this.sys, ...this.user].map((a) => [a.join(), a])); if (this.sketch) want.set('sketch', this.sketch);
    for (const [k, g] of this.arrowsOn) if (!want.has(k)) { this.arrowsOn.delete(k); leave(g); }
    for (const [k, a] of want) {
      let g = this.arrowsOn.get(k); if (!g) { g = document.createElementNS(NS, 'g'); g.setAttribute('class', k === 'sketch' ? '' : 'ar'); this.svg.append(g); this.arrowsOn.set(k, g); }
      const v = a.join() + this.flipped; if (g._v !== v) { g._v = v; g.innerHTML = this.arrow(a); }
    }
  }

  // ── Жесты ──
  hover(s, frame = false) {
    if (s === this.hs && frame === this.hf) return; this.hs = s; this.hf = frame;
    const target = s && this.sel && s !== this.sel && this.legal(this.sel).some((m) => m.to === s && !m.own);
    this.hov.classList.toggle('on', !!s && (frame || !!target)); this.hov.classList.toggle('frame', frame);
    if (s) { const [x, y] = this.xy(s); this.hov.style.translate = `${x * 100}% ${y * 100}%`; }
    this.el.style.cursor = frame ? 'grabbing' : target ? 'pointer' : s && this.legal(s).length ? 'grab' : 'default';
  }
  down(e) {
    if (!e.isPrimary || e.target.closest('.promo')) return;
    if (this.promo) return this.closePromo();
    const s = this.at(e); if (!s) return;
    if (e.button === 2) { if (this.drag) return this.cancel(); this.rs = this.onCancel() ? null : s; if (this.rs) this.el.setPointerCapture(e.pointerId); return; }
    if (e.button) return;
    if (this.user.length || this.reds.size) { this.user = []; this.reds.clear(); this.draw(); }
    if (this.onTap(s)) { this.sel = null; this.painted = s; this.el.setPointerCapture(e.pointerId); return; }
    if (this.sel && this.sel !== s && this.tryMove(this.sel, s, false)) return;
    if (this.legal(s).length) {
      const was = this.sel === s; this.sel = s; this.draw(); const p = this.pcs.get(s); p.el.classList.add('lift');
      this.drag = { p, s, was, x: e.clientX, y: e.clientY, id: e.pointerId, r: this.el.getBoundingClientRect(), touch: e.pointerType === 'touch' };
      this.el.setPointerCapture(e.pointerId);
    } else if (this.sel) { this.sel = null; this.draw(); if (this.pcs.has(s)) this.refuse(); } else if (!this.onCancel() && this.pinned(s)) this.refuse();
  }
  move(e) {
    const d = this.drag;
    if (!d) {
      if (this.painted) { const b = this.at(e); if (b && b !== this.painted) { this.painted = b; this.onTap(b); } return; }
      if (this.rs) { const b = this.at(e); this.sketch = b && b !== this.rs ? [this.rs, b] : null; return this.drawArrows(); }
      if (e.pointerType === 'mouse') this.hover(this.at(e)); return;
    }
    if (e.pointerId !== d.id || (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) < (d.touch ? 6 : 3))) return;
    const { r } = d, q = r.width / 8, x = e.clientX - r.left - q / 2, y = e.clientY - r.top - q / 2;
    if (!d.on) { // хват за край: фигура за 120 мс подтягивается центром под палец, а не прыгает
      d.on = true; const now = d.p.el.getBoundingClientRect(); d.p.loose = true; d.p.hop?.cancel(); d.p.el.classList.add('drag'); if (d.touch) d.p.el.classList.add('touch');
      anim(d.p.img, [{ translate: `${now.left - r.left - x}px ${now.top - r.top - y}px`, offset: 0 }], { duration: 120 });
    }
    d.p.el.style.translate = `${x}px ${y}px`; this.hover(this.at(e, r), true);
  }
  up(e) {
    if (e.button === 2) {
      const a = this.rs, b = this.at(e); this.rs = this.sketch = null; if (!a) return;
      if (!b) return this.drawArrows();
      if (a === b) this.reds.has(a) ? this.reds.delete(a) : this.reds.add(a);
      else { const i = this.user.findIndex((x) => x[0] === a && x[1] === b); i < 0 ? this.user.push([a, b]) : this.user.splice(i, 1); } return this.draw();
    }
    this.painted = null; const d = this.drag; if (!d || e.pointerId !== d.id) return; this.release();
    if (!d.on) { if (d.was) { this.sel = null; this.draw(); } return; }
    const to = this.at(e, d.r); this.hover(null);
    if (to && to !== d.s && this.tryMove(d.s, to, true)) { if (d.p.loose && !d.p.el.classList.contains('ghost')) this.place(d.p, 'back'); return; }
    if (!to && this.onOut(d.s)) return;
    this.place(d.p, 'back'); if (to && to !== d.s) this.refuse();
  }
  release() { const d = this.drag; this.drag = null; d?.p.el.classList.remove('lift', 'drag', 'touch'); return d; }
  cancel() { this.painted = null; const d = this.release(); this.rs = this.sketch = null; if (!d) return; this.hover(null); if (this.pcs.get(d.p.sq) === d.p) this.place(d.p, 'back'); }
  // Своя фигура, которая не спасает от шаха: ходить ею нельзя, и это стоит объяснить.
  pinned(s) { const c = this.marks.check && this.pcs.get(this.marks.check)?.type[0]; return !!c && this.pcs.get(s)?.type[0] === c && [...this.pcs].some(([x, p]) => p.type[0] === c && this.legal(x).length); }
  // Ход невозможен: тихий глухой стук, а если король под шахом, коротко напоминаем, где проблема.
  refuse() { const c = this.marks.check && this.marksOn.get('check' + this.marks.check); if (c) anim(c, [{ opacity: 1 }, { opacity: .25 }, { opacity: 1 }, { opacity: .25 }, { opacity: 1 }], { duration: 420, easing: 'ease-in-out' }); }
  tryMove(from, to, dragged) {
    const m = this.legal(from).find((x) => x.to === to && (dragged || !x.own)); if (!m) return false;
    this.sel = null;
    if (m.promotion) this.askPromo(from, to); else this.onMove(from + to, dragged);
    return true;
  }
  hideVictim(v) { const p = this.promo && this.pcs.get(this.promo.to); p?.el.classList.toggle('under', v); }
  askPromo(from, to) {
    const p = this.pcs.get(from), [x, y] = this.xy(to), el = div('promo' + (y ? ' up' : ''), this.el); div('dim', this.el);
    el.style.left = x * 12.5 + '%'; this.promo = { el, from, to, p }; this.hideVictim(true); p.shown = to; this.place(p);
    for (const t of 'qnrb') { const b = document.createElement('button'); b.ariaLabel = { q: 'Queen', n: 'Knight', r: 'Rook', b: 'Bishop' }[t]; b.style.backgroundImage = `url(./pieces/${p.type[0]}${t.toUpperCase()}.svg)`; let own = false; b.onpointerdown = () => { own = true; }; b.onclick = (e) => { if (e.detail && !own) return; this.closePromo(true); this.onMove(from + to + t); if (p.shown && this.pcs.get(from) === p) { p.shown = null; this.place(p, 'back'); } }; el.append(b); }
    this.draw();
  }
  closePromo(keep) {
    const o = this.promo; if (!o) return; if (!keep) this.hideVictim(false); this.promo = null; o.el.style.pointerEvents = 'none';
    leave(o.el, { to: { scale: .94 } }); for (const d of this.el.querySelectorAll('.dim')) leave(d);
    if (!keep) { o.p.shown = null; if (this.pcs.get(o.from) === o.p) this.place(o.p, 'back'); }
  }
}
