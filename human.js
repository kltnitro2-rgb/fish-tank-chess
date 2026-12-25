// Человекоподобный бот поверх сети Maia-3: кодирование доски, признаки ходов и выбор хода. Общий для ноутбука и сайта: сеть подключает net().
import { Chess } from './chess.js'; import { exposure, isSac } from './sacrifice.js'; import { bookName } from './names.js';
const P = { p: 0, n: 1, b: 2, r: 3, q: 4, k: 5 }, F = 'abcdefgh';
const flipSq = (s) => s[0] + (9 - s[1]);
const idx = (s) => (s[1] - 1) * 8 + F.indexOf(s[0]);
function tokens(fen, out, off, ch) { // доска всегда глазами того, кто ходит
  const [b, turn] = fen.split(' '); let r = 8;
  for (const row of b.split('/')) { let f = 0; for (const c of row) { if (+c) { f += +c; continue; }
    const white = c < 'a', mine = white === (turn === 'w'), sq = F[f++] + r, s = idx(turn === 'w' ? sq : flipSq(sq));
    out[off + s * ch.width + ch.slot * 12 + P[c.toLowerCase()] + (mine ? 0 : 6)] = 1; } r--; }
}
export function moveIndex(uci, turn) {
  let a = uci.slice(0, 2), b = uci.slice(2, 4); if (turn === 'b') { a = flipSq(a); b = flipSq(b); }
  return uci[4] ? 4096 + F.indexOf(a[0]) * 32 + F.indexOf(b[0]) * 4 + 'qrbn'.indexOf(uci[4]) : idx(a) * 64 + idx(b);
}
let forward = null;
/** f(T, H, n, эло своё, эло соперника) → { L, V } : один прогон сети для n позиций. */
export const net = (f) => { forward = f; };
/** boards — списки FEN, последний в каждом — текущая позиция. */
async function run(boards, eloSelf, eloOppo) {
  const n = boards.length, H = new Float32Array(n * 64 * 96), T = new Float32Array(n * 64 * 12);
  boards.forEach((fens, k) => { const h = fens.slice(-8); while (h.length < 8) h.unshift(h[0]); h.forEach((f, i) => tokens(f, H, k * 64 * 96, { width: 96, slot: i })); tokens(fens.at(-1), T, k * 64 * 12, { width: 12, slot: 0 }); });
  const { L, V } = await forward(T, H, n, eloSelf, eloOppo), w = L.length / n;
  return boards.map((_, k) => { const v = [...V.slice(k * 3, k * 3 + 3)], m = Math.max(...v), e = v.map((x) => Math.exp(x - m)), t = e[0] + e[1] + e[2]; return { L: L.subarray(k * w, k * w + w), wdl: { loss: e[0] / t, draw: e[1] / t, win: e[2] / t } }; });
}
export async function policy(startFen, moves, eloSelf, eloOppo) {
  const c = new Chess(startFen), fens = [c.fen()];
  for (const u of moves) { c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); fens.push(c.fen()); }
  const [{ L, wdl }] = await run([fens], eloSelf, eloOppo), turn = c.turn();
  const legal = c.moves({ verbose: true }).map((m) => ({ m, l: L[moveIndex(m.lan, turn)] }));
  const max = Math.max(...legal.map((x) => x.l)); let sum = 0; for (const x of legal) sum += x.p = Math.exp(x.l - max); for (const x of legal) x.p /= sum;
  return { c, fens, legal: legal.sort((a, b) => b.p - a.p), wdl };
}

// ── Признаки ходов для характеров (persona.mjs) ──
const other = (x) => x === 'w' ? 'b' : 'w', VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const dist = (a, b) => Math.max(Math.abs(a.charCodeAt(0) - b.charCodeAt(0)), Math.abs(a[1] - b[1]));
const ring = (k) => { const o = []; for (let f = -1; f < 2; f++) for (let r = -1; r < 2; r++) { const x = k.charCodeAt(0) + f, y = +k[1] + r; if (x > 96 && x < 105 && y > 0 && y < 9) o.push(String.fromCharCode(x) + y); } return o; };
const press = (c, k, by) => ring(k).reduce((n, s) => n + c.attackers(s, by).filter((q) => !'pk'.includes(c.get(q).type)).length, 0); // сколько фигур смотрит на поля вокруг короля
const SHARP = /Gambit|Attack|Sicilian|Dragon|King's Indian|Dutch|Fried Liver|Vienna|Danish|Scotch|Benoni/;
/** Всё, что стили хотят знать о ходе. */
export function traits(c, m) {
  const me = m.color, k = c.findPiece({ type: 'k', color: other(me) })[0], own = c.findPiece({ type: 'k', color: me })[0], a0 = press(c, k, me), sac = isSac(exposure(c, m));
  c.move(m.san); const a1 = press(c, k, me); c.undo();
  return { check: +/[+#]/.test(m.san), near: m.piece === 'k' ? 0 : dist(m.from, k) - dist(m.to, k), ring: a1 - a0, castle: +/[kq]/.test(m.flags), trade: +(!!m.captured && m.piece !== 'p' && VAL[m.captured] === VAL[m.piece]), queens: +(m.captured === 'q' && m.piece === 'q'),
    storm: +(m.piece === 'p' && !m.captured && Math.abs(m.from.charCodeAt(0) - k.charCodeAt(0)) <= 1 && Math.abs(own.charCodeAt(0) - k.charCodeAt(0)) >= 2), strike: +(sac && 'nb'.includes(m.piece) && m.to === (me === 'w' ? 'f7' : 'f2')), sharp: +SHARP.test(bookName(m.after) ?? '') };
}
export const HUMAN_STYLES = ['normal', 'alien', 'brilliant', 'teacher']; // normal — чистая Maia; остальные характеры в persona.mjs
/** Шансы на победу (0..100) после каждого хода: глазами человека этого рейтинга. */
export async function values(fens, pool, elo) { return (await run(pool.map((x) => [...fens, x.m.after]), elo, elo)).map((o, i) => pool[i].m.san.includes('#') ? 100 : (o.wdl.loss + o.wdl.draw / 2) * 100); }
/** Для каждого хода из ms: с какой вероятностью соперник ответит ходом, который подходит под ok. */
export async function stays(fens, ms, elo, ok) {
  return (await run(ms.map((m) => [...fens, m.after]), elo, elo)).map(({ L }, i) => { const l = new Chess(ms[i].after).moves({ verbose: true }).map((m) => [L[moveIndex(m.lan, m.color)], ok(m)]), top = Math.max(...l.map((x) => x[0])); let all = 0, in_ = 0; for (const [v, k] of l) { const p = Math.exp(v - top); all += p; if (k) in_ += p; } return all ? in_ / all : 0; });
}
/** Вероятности ходов обычного игрока: редкие случайные ходы отброшены. */
export function plain(legal) { const top = legal[0].p, cut = Math.max(0.01, top * 0.04), w = legal.map((x, i) => i < 12 && x.p >= Math.min(cut, top) ? Math.pow(x.p, 1.15) : 0), s = w.reduce((a, b) => a + b, 0); return w.map((x) => x / s); }
export async function humanMove({ startFen, moves, elo }) {
  const r = await policy(startFen, moves, elo, elo), { c, legal, wdl } = r;
  if (!legal.length) throw new Error('The game is already over');
  const w = plain(legal); let q = Math.random(), i = 0; while (i < w.length - 1 && (q -= w[i]) > 0) i++; while (!w[i]) i--;
  const pick = legal[i], ew = (wdl.win + wdl.draw / 2) * 100;
  return { move: pick.m.lan, prob: pick.p, wdl, win: c.turn() === 'w' ? ew : 100 - ew };
}
