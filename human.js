// Боты с рейтингом для лёгкого сайта: вместо Maia (156 МБ) — Stockfish, который ошибается как игрок нужного уровня.
// Он видит все ходы, но выбирает не лучший, а случайный среди похожих по силе; чем ниже рейтинг, тем шире разброс. Сила подобрана матчами против Maia.
import { Chess } from './chess.js'; import { win } from './engine.js'; import { exposure, isSac } from './sacrifice.js'; import { bookName, popular, people } from './names.js';
const other = (x) => x === 'w' ? 'b' : 'w', VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const dist = (a, b) => Math.max(Math.abs(a.charCodeAt(0) - b.charCodeAt(0)), Math.abs(a[1] - b[1]));
const ring = (k) => { const o = []; for (let f = -1; f < 2; f++) for (let r = -1; r < 2; r++) { const x = k.charCodeAt(0) + f, y = +k[1] + r; if (x > 96 && x < 105 && y > 0 && y < 9) o.push(String.fromCharCode(x) + y); } return o; };
const press = (c, k, by) => ring(k).reduce((n, s) => n + c.attackers(s, by).filter((q) => !'pk'.includes(c.get(q).type)).length, 0); // сколько фигур смотрит на поля вокруг короля
const SHARP = /Gambit|Attack|Sicilian|Dragon|King's Indian|Dutch|Fried Liver|Vienna|Danish|Scotch|Benoni/, CALM = /Caro-Kann|London|Slav|Gambit Declined|Petrov|Russian|Exchange|Colle|Knights|Berlin|Giuoco|Italian|Ruy|French|Closed|Hedgehog/;
/** Всё, что стили хотят знать о ходе. */
export function traits(c, m) {
  const me = m.color, foe = other(me), k = c.findPiece({ type: 'k', color: foe })[0], own = c.findPiece({ type: 'k', color: me })[0], a0 = press(c, k, me), d0 = press(c, own, foe), e = exposure(c, m, true), sac = isSac(exposure(c, m));
  c.move(m.san); const a1 = press(c, k, me), o1 = c.findPiece({ type: 'k', color: me })[0], d1 = press(c, o1, foe); c.undo(); const name = bookName(m.after) ?? '';
  return { check: +/[+#]/.test(m.san), near: m.piece === 'k' ? 0 : dist(m.from, k) - dist(m.to, k), ring: a1 - a0, guard: d0 - d1, castle: +/[kq]/.test(m.flags), trade: +(!!m.captured && m.piece !== 'p' && VAL[m.captured] === VAL[m.piece]), queens: +(m.captured === 'q' && m.piece === 'q'),
    storm: +(m.piece === 'p' && !m.captured && Math.abs(m.from.charCodeAt(0) - k.charCodeAt(0)) <= 1 && Math.abs(own.charCodeAt(0) - k.charCodeAt(0)) >= 2), shield: +(m.piece === 'p' && 'fgh'.includes(m.from[0]) && !m.captured && own[0] > 'd'), loose: Math.max(0, e.net), sac: +sac, sharp: +SHARP.test(name), calm: +CALM.test(name) && +!/Gambit(?! Declined)/.test(name) };
}
// pool — насколько редкие ходы допускать, k — сила характера, q — как строго держаться хороших ходов (на 1% шансов на победу).
// q подобрано test/stylecal.mjs: стиль теряет на ход столько же, сколько обычный игрок того же рейтинга, поэтому сила не меняется.
const STYLE = {
  attack: { pool: 0.03, q: 0.03, k: 1.3, f: (x) => x.check * 1 + x.near * 0.3 + x.ring * 0.35 + x.storm * 1.3 - x.trade * 0.9 - x.queens * 1.5 + x.sac * 0.6 + x.sharp * 1.2 - x.castle * 0.2 },
  solid: { pool: 0.03, q: 0.01, k: 1.6, f: (x) => x.castle * 2.2 + x.trade * 1.5 + x.guard * 0.35 - x.shield * 1.3 - x.loose * 0.6 - x.sac * 1.5 - x.check * 0.3 - x.near * 0.12 + x.calm * 1.3 - x.sharp * 0.8 },
  sac: { pool: 0.012, q: 0.06, k: 1, f: (x) => x.sac * 3.2 + x.ring * 0.15 + x.check * 0.4 - x.trade * 0.8 - x.queens + x.sharp * 1.2 + (x.loose === 1 && !x.sac ? 0.7 : 0) },
};

export const HUMAN_STYLES = ['normal', 'attack', 'solid', 'sac'];
const mvo = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
export const WIDE = [[600, 4.1], [700, 3.8], [1100, 2.8], [1500, 1.85], [1900, 1.25], [2300, 0.9], [2600, 0.6]]; // подобрано партиями против Maia того же рейтинга, пока счёт не стал равным
export const wide = (e) => { const a = WIDE, i = Math.max(0, Math.min(a.length - 2, a.findIndex((x) => x[0] > e) < 0 ? a.length - 2 : a.findIndex((x) => x[0] > e) - 1)), [x, y] = [a[i], a[i + 1]], t = Math.max(0, Math.min(1, (e - x[0]) / (y[0] - x[0]))); return Math.exp(Math.log(x[1]) * (1 - t) + Math.log(y[1]) * t); };
export const NODES = 4500; // считаем позиции, а не время: сила одинакова на любом телефоне
export async function odds(engine, { startFen, moves, elo, style = 'normal', signal, s = wide(elo) * (style === 'attack' || style === 'sac' ? .87 : 1), nodes = NODES }) {
  const c = new Chess(startFen); for (const u of moves) c.move(mvo(u)); const legal = c.moves({ verbose: true }); if (!legal.length) throw new Error('The game is already over');
  const { lines } = await engine.search({ fen: startFen, moves, legal: legal.length, multipv: legal.length, nodes: legal.length === 1 ? 200 : nodes, signal, priority: true }), best = win(lines[0]), st = STYLE[style], by = new Map(legal.map((m) => [m.lan, m])), prev = c.history({ verbose: true }).at(-1);
  let pool = lines.filter((l) => by.has(l.pv[0])).map((l) => ({ m: by.get(l.pv[0]), l, loss: best - win(l) })); if (moves.length < 12) { const book = pool.filter((x) => x.loss < 9 && popular(x.m.after)); if (book.length) pool = book; }
  for (const x of pool) { const m = x.m; x.w = .88 * Math.exp(-x.loss / s) + .12 * Math.exp(-x.loss / (s * 5)); // чаще близкий по силе ход, изредка грубая ошибка
    if (m.captured) x.w *= prev?.to === m.to ? 4 : 1.8; if (/[kq]/.test(m.flags)) x.w *= 3; if (m.san.includes('#')) x.w *= 6; if (m.promotion && m.promotion !== 'q') x.w *= .05; if (m.piece === 'k' && !c.isCheck() && c.moveNumber() < 25 && !/[kq]/.test(m.flags)) x.w *= .25; if (m.piece === 'p' && /[ah]/.test(m.from[0]) && !m.captured && moves.length < 24) x.w *= .4; }
  if (st) { const top = Math.max(...pool.map((x) => x.w)); for (const x of pool) if (x.w > top * .03) x.w *= Math.exp(Math.max(-3, Math.min(3, st.k * .6 * st.f(traits(c, x.m)))) - .03 * x.loss); }
  return { c, pool };
}
// Дебют: готовая таблица, как в этой позиции ходят люди с рейтингом 800, 1500 и 2200; между ними — плавно.
function book(c, elo, style) {
  const t = people(c.fen()); if (!t) return null; const x = Math.max(0, Math.min(2, elo < 1500 ? (elo - 800) / 700 : 1 + (elo - 1500) / 700)), i = Math.min(1, x | 0), f = x - i, st = STYLE[style], by = new Map(c.moves({ verbose: true }).map((m) => [m.lan, m]));
  const pool = t.split(' ').map((e) => { const u = e.slice(0, -6), p = [0, 1, 2].map((k) => +e.slice(-6).slice(k * 2, k * 2 + 2)); return { m: by.get(u), w: p[i] * (1 - f) + p[i + 1] * f }; }).filter((q) => q.m && q.w >= 2); if (!pool.length) return null;
  if (st) for (const q of pool) q.w *= Math.exp(Math.max(-3, Math.min(3, st.k * .6 * st.f(traits(c, q.m))))); return pool;
}
export async function humanMove(engine, o) {
  const b = new Chess(o.startFen); for (const u of o.moves) b.move(mvo(u)); const known = o.moves.length < 16 && book(b, o.elo, o.style);
  if (known) { const t = known.reduce((a, x) => a + x.w, 0); let q = Math.random() * t, pick = known[0]; for (const x of known) if ((q -= x.w) <= 0) { pick = x; break; }
    const { lines: [l] } = await engine.search({ fen: o.startFen, moves: [...o.moves, pick.m.lan], nodes: 8000, signal: o.signal, priority: true }), w = win(l); return { move: pick.m.lan, prob: pick.w / t, win: b.turn() === 'w' ? 100 - w : w, loss: 0 }; }
  const { c, pool } = await odds(engine, o);
  let q = Math.random() * pool.reduce((a, x) => a + x.w, 0), pick = pool[0]; for (const x of pool) if ((q -= x.w) <= 0) { pick = x; break; } const w = win(pick.l), t = pool.reduce((a, x) => a + x.w, 0);
  return { move: pick.m.lan, prob: Math.min(1, pick.w / t), win: c.turn() === 'w' ? w : 100 - w, loss: pick.loss };
}
