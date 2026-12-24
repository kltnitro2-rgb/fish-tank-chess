import { Chess } from './chess.js';
import { win, toWhite } from './engine.js';
import { sacrifices } from './sacrifice.js';
import { humanMove, HUMAN_STYLES } from './human.js'; import { alienBook, abducted } from './alien.js';

export const STYLES = { stockfish: ['max', 'sac', 'brilliant'], human: HUMAN_STYLES };
const mvo = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
export function replay(startFen, moves) { const c = new Chess(startFen); for (const u of moves) c.move(mvo(u)); return c; }
export const pack = (l) => ({ cp: l.cp, mate: l.mate, depth: l.depth, win: win(l) }); // всегда с точки зрения белых
export function sanLine(fen, pv, max = 10) {
  const c = new Chess(fen), out = [];
  for (const u of pv.slice(0, max)) { try { out.push(c.move(mvo(u)).san); } catch { break; } }
  return out;
}

// Сколько человек думал бы над ходом: дебют и единственные ходы быстро, трудный выбор дольше, в цейтноте почти сразу.
function ponder({ left, inc }, ply, prob, n) {
  if (left < 10000) return 100 + Math.random() * 250; const budget = left / 36 + inc * 0.7, hard = n === 1 ? 0.12 : (ply < 12 ? 0.3 : 0.45) + (1 - prob) * (ply < 12 ? 0.6 : 1.3);
  return Math.max(250, Math.min(budget * hard * (0.45 + Math.random() * 1.1), left * 0.12, 25000));
}

// Alien знает свой гамбит: сначала книга, а после жертвы коня — наказание за ошибку, если лучший ход заметно сильнее остальных. Обычные ходы выбирает Maia.
async function alien(engine, c, { startFen, moves, signal }) {
  const legal = c.moves().length, look = (x) => engine.search({ fen: startFen, moves, legal, signal, priority: true, ...x }), out = (l, prob) => { const w = win(l); return { move: l.pv[0], prob, win: c.turn() === 'w' ? w : 100 - w }; };
  const u = alienBook(c); if (u) return out({ ...(await look({ movetime: 120, searchmoves: [u] })).lines[0], pv: [u] }, 0.9);
  if (legal < 2 || !abducted(c)) return null; const [a, b] = (await look({ movetime: 350, multipv: 2 })).lines;
  return a && b && (a.mate > 0 || (win(a) >= 45 && win(a) - win(b) >= 6)) ? out(a, 0.6) : null;
}

export async function botMove(engine, o) {
  const { startFen, moves, movetime, signal, style } = o, c = replay(startFen, moves);
  if (c.isGameOver()) throw new Error('The game is already over');
  if (o.engine === 'human') {
    const t = Date.now(), quick = o.clock?.left < 20000, r = (style === 'alien' && await alien(engine, c, o)) || await humanMove(quick ? { ...o, style: null } : o), n = c.moves().length, wait = (o.pace ? o.pace : o.instant ? 0 : o.clock ? ponder(o.clock, moves.length, r.prob, n) : 350 + Math.random() * 600 + (1 - r.prob) * 1800) - (Date.now() - t);
    if (wait > 0) await new Promise((ok) => setTimeout(ok, wait));
    return { move: r.move, eval: { cp: Math.round(Math.log(r.win / (100 - r.win)) / 0.00368208), mate: null, win: r.win }, note: null };
  }
  const legal = c.moves({ verbose: true }), turn = c.turn();
  const search = (x) => engine.search({ fen: startFen, moves, legal: legal.length, signal, priority: true, ...x }); search.signal = signal;
  const done = (lan, line, note = null) => ({ move: lan, note, eval: line && pack(toWhite(line, turn)), depth: line?.depth, nps: line?.nps });
  if (legal.length === 1) { const r = await search({ movetime: 100 }); return done(legal[0].lan, r.lines[0]); }
  const pure = async () => { const r = await search({ movetime }); return done(r.bestmove, r.lines.find((l) => l.pv[0] === r.bestmove) ?? r.lines[0]); };
  if (style === 'max') return pure();

  return hunt({ engine, c, search, done, movetime, legal, bril: style === 'brilliant' });
}

// ── Sacrifice Fish и Brilliant Fish: стиль важнее силы ──
// Сколько процентов победы можно отдать за жертву и за её подготовку, и ниже какой черты не опускаться.
// keep: если уже выигрываем, жертвовать можно почти что угодно, лишь бы остался такой перевес. Подобрано турниром test/tune.mjs.
const S = { sac: { give: 20, floor: 27, keep: 56, prep: 8, cost: 0.07, net: 3 }, brilliant: { prep: 14, floor: 38, cost: 0.03 } };
const SOUND = 1.9;            // «!!» анализ даёт при потере до 2%
const CEIL = 91;              // если выиграно и без жертвы (93%), «!!» уже не бывает: держим перевес ниже этой черты
const LONG = 110;             // после 55-го хода хватит играть с едой, пора выигрывать

async function hunt({ engine, c, search, done, movetime, legal, bril }) {
  const k = bril ? S.brilliant : S.sac, low = (t) => Math.max(k.floor, Math.min(t - k.give, k.keep)), sacs = sacrifices(c), t0 = Date.now(), real = true;
  const v = (await search({ movetime: movetime * 0.35, multipv: Math.min(bril ? 14 : 10, legal.length) })).lines, best = v[0], top = win(best);
  const quick = v.find((l) => l.mate > 0 && l.mate <= 3);
  if (best.mate < 0) return done(best.pv[0], best);

  if (sacs.length) {
    const ls = (await search({ movetime: movetime * 0.25, searchmoves: sacs.map((x) => x.lan), multipv: Math.min(bril ? 3 : 8, sacs.length) })).lines;
    const of = (l) => sacs.find((q) => q.lan === l.pv[0]);
    if (bril) {
      const x = of(ls[0]), near = (l, b) => win(b) - win(l) <= SOUND && win(l) >= 46;
      if (near(ls[0], best) || best.pv[0] === x.lan) {
        const rest = best.pv[0] !== x.lan ? [best.pv[0]] : v[1] ? [v[1].pv[0]] : [];
        const w = (await search({ movetime: movetime * 0.4, searchmoves: [x.lan, ...rest], multipv: 2 })).lines; // повторная проверка вдвоём
        const l = w.find((q) => q.pv[0] === x.lan), alt = w.find((q) => q.pv[0] !== x.lan);
        if (l && near(l, w[0]) && (!alt || win(alt) < 92.5)) return done(x.lan, l, 'Sound sacrifice');
      }
    } else {
      // Чем крупнее жертва, тем охотнее; но не в проигранную позицию и не мимо мата в 1–2 хода.
      const ok = ls.filter((l) => l.mate > 0 || (!(quick?.mate <= 2) && l.mate == null && win(l) >= low(top)))
        .map((l) => ({ l, x: of(l), u: win(l) + Math.min(of(l).net, 9) * k.net })).sort((a, b) => b.u - a.u)[0];
      if (ok) return done(ok.x.lan, ok.l, `Sacrifices ${ok.x.name}`);
    }
  }

  // Жертвы сейчас нет: готовим. Пробуем свои ходы и вероятные ответы и считаем, где появится верная жертва.
  const long = c.history().length > LONG || c.moveNumber() > LONG / 2, toy = bril && !long && top > CEIL && (best.mate == null || best.mate > 3) && (best.cp ?? 0) < 1400;
  if (quick || (long && top > 90)) return done(best.pv[0], best);
  const fits = (l) => { const w = win(l); return l.mate == null && (toy ? w <= CEIL && w >= 68 : top - w <= k.prep && (w >= k.floor || top - w < 1)); };
  let cand = v.filter(fits);
  if (toy && cand.length < 4) cand = (await search({ movetime: movetime * 0.2, multipv: legal.length })).lines.filter(fits);
  cand = cand.slice(0, bril ? 12 : 8);
  if (!cand.length) return done(best.pv[0], best);
  const start = c.fen(), end = t0 + movetime * 1.15, tiny = Math.max(12, movetime * 0.35 / (cand.length * 7)); let pick = null;
  const look = (fen, o) => engine.search({ fen, moves: [], priority: true, signal: search.signal, ...o });
  for (const l of cand) {
    let gain = 0; const q = new Chess(start); q.move(mvo(l.pv[0]));
    const n = q.moves().length;
    if (n && !q.isGameOver() && (!real || Date.now() < end)) {
      const reps = (await look(q.fen(), { movetime: tiny, multipv: Math.min(4, n), legal: n })).lines;
      for (const [i, r] of reps.entries()) {
        q.move(mvo(r.pv[0])); const next = q.isGameOver() ? [] : sacrifices(q);
        if (next.length) {
          const f = q.fen(), a = (await look(f, { movetime: tiny })).lines[0], b = (await look(f, { movetime: tiny, searchmoves: next.map((x) => x.lan) })).lines[0], d = win(a) - win(b);
          const good = bril ? d <= SOUND + 0.6 && win(b) >= 46 && win(b) < 94 : win(b) >= low(win(a));
          // Верная жертва даёт полный балл, почти верная немного: так позиция остаётся острой и рано или поздно созревает.
          gain += [0.45, 0.27, 0.17, 0.11][i] * (good ? (bril ? 1 : Math.max(0.4, 1 - d / (k.give * 1.5))) : 0.3 * Math.exp(-Math.max(0, d) / 6));
        }
        q.undo();
      }
    }
    const swap = c.get(l.pv[0].slice(2, 4))?.type, lost = toy ? (CEIL - win(l)) * 0.012 : (top - win(l)) * k.cost, u = gain - lost - (swap && swap !== 'p' && !toy ? 0.06 : 0); // размены гасят остроту
    if (!pick || u > pick.u) pick = { u, l };
  }
  return done(pick.l.pv[0], pick.l);
}
