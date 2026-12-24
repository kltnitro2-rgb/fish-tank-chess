// Человекоподобный бот поверх сети Maia-3: кодирование доски, стили и выбор хода. Общий для ноутбука и сайта: сеть подключает net().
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

// ── Стили. Бот выбирает только из ходов, которые человек такого уровня и так рассматривает, но предпочитает «свои».
// Чтобы стиль не превращался в зевки, сеть оценивает позицию после каждого такого хода, и явно плохие отсекаются.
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
    storm: +(m.piece === 'p' && !m.captured && Math.abs(m.from.charCodeAt(0) - k.charCodeAt(0)) <= 1 && Math.abs(own.charCodeAt(0) - k.charCodeAt(0)) >= 2), shield: +(m.piece === 'p' && 'fgh'.includes(m.from[0]) && !m.captured && own[0] > 'd'), loose: Math.max(0, e.net), sac: +sac, strike: +(sac && 'nb'.includes(m.piece) && m.to === (me === 'w' ? 'f7' : 'f2')), sharp: +SHARP.test(name), calm: +CALM.test(name) && +!/Gambit(?! Declined)/.test(name) };
}
// pool — насколько редкие ходы допускать, k — сила характера, q — как строго держаться хороших ходов (на 1% шансов на победу).
// q подобрано test/stylecal.mjs: стиль теряет на ход столько же, сколько обычный игрок того же рейтинга, поэтому сила не меняется.
export const STYLE = {
  attack: { pool: 0.018, q: 0.035, k: 1.35, f: (x) => x.check * 1.2 + x.near * 0.35 + x.ring * 0.45 + x.storm * 1.5 - x.trade * 1.1 - x.queens * 1.8 + x.sac * 1.7 + x.sharp * 1.3 - x.castle * 0.2 },
  alien: { pool: 0.012, q: 0.045, k: 1.1, f: (x) => x.strike * 2 + x.sac * 3 + x.ring * 0.25 + x.check * 0.6 + x.near * 0.15 - x.trade * 0.9 - x.queens * 1.2 + x.sharp * 1.2 },
};
export const HUMAN_STYLES = ['normal', 'attack', 'alien']; // normal — чистая Maia: характера в STYLE нет, ходит как человек своего рейтинга
/** Вероятности ходов в этом стиле, в том же порядке, что legal. */
export async function styled(r, style, elo) {
  const { c, legal, fens } = r, top = legal[0].p, st = STYLE[style], cut = st ? Math.min(top, Math.max(st.pool * 0.6, top * st.pool)) : Math.max(0.01, top * 0.04), pool = legal.filter((x) => x.p >= cut).slice(0, 12), w = new Map(pool.map((x) => [x, Math.pow(x.p, 1.15)]));
  if (st && pool.length > 1) {
    const need = pool.filter((x) => x.win === undefined); if (need.length) (await run(need.map((x) => [...fens, x.m.after]), elo, elo)).forEach((o, i) => { need[i].win = need[i].m.san.includes('#') ? 100 : (o.wdl.loss + o.wdl.draw / 2) * 100; });
    const best = Math.max(...pool.map((x) => x.win)); for (const x of pool) { x.t ??= traits(c, x.m); w.set(x, w.get(x) * Math.exp(st.k * st.f(x.t) - st.q * (best - x.win))); }
  }
  let s = 0; for (const v of w.values()) s += v; return legal.map((x) => (w.get(x) ?? 0) / s);
}
export async function humanMove({ startFen, moves, elo, style }) {
  const r = await policy(startFen, moves, elo, elo), { c, legal, wdl } = r;
  if (!legal.length) throw new Error('The game is already over');
  const w = await styled(r, style, elo); let q = Math.random(), i = 0; while (i < w.length - 1 && (q -= w[i]) > 0) i++; while (!w[i]) i--;
  const pick = legal[i], ew = (wdl.win + wdl.draw / 2) * 100;
  return { move: pick.m.lan, prob: pick.p, wdl, win: c.turn() === 'w' ? ew : 100 - ew };
}
