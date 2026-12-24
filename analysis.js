import { Chess } from './chess.js';
import { win, toWhite } from './engine.js';
import { exposure, sacrifices, isSac } from './sacrifice.js';
import { bookTrail } from './names.js';
import { pack, sanLine } from './bots.js';
import { whyBad, whyBest } from './why.js';

export const START = new Chess().fen();

export function parsePgn(pgn) {
  const c = new Chess();
  try { c.loadPgn(pgn.replace(/\r/g, '').trim()); } catch (e) { throw new Error('Could not read the PGN: ' + e.message.slice(0, 200)); }
  const h = c.getHeaders(), moves = c.history({ verbose: true });
  if (!moves.length) throw new Error('This PGN has no moves');
  const clocks = new Map(c.getComments().map((x) => [x.fen, x.comment?.match(/%clk ([\d:.]+)/)?.[1]]));
  return { headers: h, startFen: moves[0].before, moves, clocks };
}

function terminal(c) { // оценка законченной позиции, с точки зрения белых
  if (c.isCheckmate()) { const w = c.turn() === 'b'; return { cp: null, mate: 0, win: w ? 100 : 0, over: true, winner: w ? 'w' : 'b' }; }
  if (c.isStalemate() || c.isInsufficientMaterial()) return { cp: 0, mate: null, win: 50, over: true };
  return null;
}

/** Оценивает позицию. Все числа в ответе — с точки зрения белых. */
export async function evalPosition(engine, { startFen, moves, movetime, signal, priority, onInfo, multipv = 3 }) {
  const c = new Chess(startFen);
  for (const u of moves) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  const t = terminal(c); if (t) return { eval: t, lines: [], legal: 0 };
  const fen = c.fen(), turn = c.turn(), legal = c.moves().length;
  let told = 0; const conv = (ls) => {
    const lines = ls.map((l) => ({ ...pack(toWhite(l, turn)), uci: l.pv[0], san: sanLine(fen, l.pv) }));
    return { eval: lines[0], lines, legal };
  };
  const r = await engine.search({ fen: startFen, moves, movetime, multipv, legal, signal, priority, onInfo: onInfo && ((ls) => { const n = Date.now(); if (n - told > 200) { told = n; onInfo(conv(ls)); } }) });
  return conv(r.lines);
}

const moveAcc = (before, after) => after >= before ? 100
  : Math.max(0, Math.min(100, 103.1668100711649 * Math.exp(-0.04354415386753951 * (before - after)) - 3.166924740191411 + 1));

// Когда партия уже решена, шансы на победу упираются в 0 или 100, и отданная ладья на них не видна. Поэтому рядом есть вторая,
// пологая шкала по самой оценке: около равенства она всегда мягче обычной, а при большом перевесе продолжает замечать потери.
const GRADES = ['best', 'excellent', 'good', 'inaccuracy', 'mistake', 'blunder'], grade = (loss) => loss <= 2 ? 1 : loss <= 5 ? 2 : loss <= 10 ? 3 : loss <= 20 ? 4 : 5;
const points = (e, col) => { const x = e.over && e.winner ? (e.winner === 'w' ? 3000 : -3000) : e.mate != null ? (e.mate > 0 ? 3000 : -3000) : Math.max(-3000, Math.min(3000, e.cp ?? 0)); return col === 'w' ? x : -x; };
const soft = (x) => 100 / (1 + Math.exp(-0.0013 * x));

/** Категория хода. a — позиция до, b — после, prevLoss — потеря соперника предыдущим ходом, bk — что о ходе знает дебютная база, open — все ходы до него были книжными. */
function classify(m, a, b, prev, prevLoss, bk, open) {
  const pov = (w) => m.color === 'w' ? w : 100 - w;
  const best = pov(a.eval.win), isBest = a.lines[0]?.uci === m.lan;
  const after = isBest ? Math.max(best, pov(b.eval.win)) : pov(b.eval.win);
  const loss = isBest ? 0 : Math.max(0, best - after);
  const alt = a.lines.find((l) => l.uci !== m.lan), altWin = alt ? pov(alt.win) : 0;
  const res = (cls, extra) => ({ cls, loss, best, after, ...extra });

  // Известный вариант прощает и гамбит. Просто популярный ход книжный, только если он хорош и партия ещё не вышла из дебюта.
  if (!m.san.includes('#') && (bk.line ? loss < 10 : bk.run && open && loss <= 5)) return res('book', { opening: bk.name });
  if (a.legal === 1) return res('forced');
  if (loss <= 2 && after >= 45 && altWin < 93 && !m.san.includes('#')) {
    const c = new Chess(m.before), e = exposure(c, m);
    if (isSac(e) && sacrifices(c).some((s) => s.lan === m.lan)) return res('brilliant', { sac: e.name });
  }
  const recapture = prev && m.captured && prev.captured && prev.to === m.to;
  if (isBest && !recapture && alt && best - altWin >= 12 && altWin < 75 && best >= 40) return res('great');
  if (prevLoss >= 10 && best >= 65 && loss >= 10 && after <= 65 && after >= 30) return res('miss');
  if (isBest) return res('best');
  // Ход есть среди вариантов движка — верим и той оценке: два отдельных поиска в решённой позиции легко расходятся на пару очков.
  const own = a.lines.find((l) => l.uci === m.lan), now = Math.max(points(b.eval, m.color), own ? points(own, m.color) : -3000), was = points(a.eval, m.color), fall = soft(was) - soft(now);
  if (loss < 0.3 && was - now <= 10) return res('best');
  // Просто отдал фигуру, и соперник её берёт: это ошибка, даже если партия и так решена. Мат на доске важнее фигуры.
  let gift = 0; if (was - now > 60 && now > -3000 && now < 3000) { const e = exposure(new Chess(m.before), m, true); if (e.net >= 2 && b.lines[0]?.uci.slice(2, 4) === e.square) gift = e.net >= 4 ? 5 : 4; }
  return res(GRADES[Math.max(grade(loss), Math.min(grade(fall), after >= 90 ? 3 : 5), gift)]); // выигрыш остался выигрышем: без отданной фигуры строже неточности не судим
}

const NAME = { p: 'a pawn', n: 'a knight', b: 'a bishop', r: 'a rook', q: 'the queen' };
function explain(m, a, b, k) { // короткая реплика тренера
  const mine = (l) => l?.mate != null && l.mate !== 0 && (l.mate > 0) === (m.color === 'w'), c = new Chess(m.before);
  if (m.san.includes('#')) return 'Checkmate! Game over.';
  if (k.cls === 'book') return k.opening ? `Book move: ${k.opening}.` : 'A known opening move.';
  if (k.cls === 'forced') return 'The only legal move.';
  if (k.cls === 'brilliant') return `Sacrifices ${k.sac}, and it works!`;
  if (['blunder', 'mistake', 'miss', 'inaccuracy'].includes(k.cls)) {
    if (b.eval.mate && !mine(b.eval) && !(a.eval.mate && !mine(a.eval))) return `Now the opponent has mate in ${Math.abs(b.eval.mate)}.`;
    if (mine(a.eval) && !mine(b.eval)) return `There was mate in ${Math.abs(a.eval.mate)} here.`;
    const w = whyBad(m, b.lines[0]?.san); if (w) return w;
    const e = exposure(c, m, true); if (e.net >= 1 && b.lines[0]?.uci.slice(2, 4) === e.square) return `This gives away ${e.name}.`;
    const u = a.lines[0]?.uci, t = u && c.get(u.slice(2, 4)); if (t && NAME[t.type]) return `It was possible to take ${NAME[t.type]}.`;
    return k.cls === 'miss' ? 'The opponent slipped, but the chance was missed.' : k.cls === 'inaccuracy' ? 'There is a more precise move.' : 'The position got noticeably worse.';
  }
  if (k.cls === 'great') return 'The only move that holds the position.';
  if (/[kq]/.test(m.flags)) return 'Castling tucks the king away and activates the rook.';
  if (m.promotion) return 'The pawn made it all the way!';
  if (mine(b.eval)) return `Mate in ${Math.abs(b.eval.mate)}.`;
  if (m.captured) { const e = exposure(c, m, true); return e.net > -1 && e.piece ? 'A trade of pieces.' : `Takes ${NAME[m.captured]}.`; }
  if (m.san.includes('+')) return 'Check!';
  return k.cls === 'best' ? 'The strongest move here.' : k.cls === 'excellent' ? 'Almost the best move.' : 'A fine move, but there is a slightly better one.';
}

function accuracy(wins, marks, startColor) { // агрегация как в открытом коде lichess
  const n = wins.length, size = Math.max(2, Math.min(8, Math.floor((n - 1) / 10)));
  const windows = [...Array(Math.max(0, Math.min(size, n) - 2)).fill(wins.slice(0, size))];
  for (let i = 0; i + size <= n; i++) windows.push(wins.slice(i, i + size));
  if (!windows.length) windows.push(wins);
  const sd = (a) => { const m = a.reduce((x, y) => x + y, 0) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length); };
  const out = { w: null, b: null }, acc = { w: [], b: [] };
  for (let i = 0; i + 1 < n; i++) {
    const col = (i % 2 === 0) === (startColor === 'w') ? 'w' : 'b';
    acc[col].push([moveAcc(marks[i].loss, 0), Math.max(0.5, Math.min(12, sd(windows[Math.min(i, windows.length - 1)])))]);
  }
  for (const k of ['w', 'b']) if (acc[k].length) {
    const W = acc[k].reduce((s, x) => s + x[1], 0), mean = acc[k].reduce((s, x) => s + x[0] * x[1], 0) / W;
    const harm = acc[k].length / acc[k].reduce((s, x) => s + 1 / Math.max(x[0], 1), 0);
    out[k] = Math.round((mean + harm) * 5) / 10;
  }
  return out;
}

const SLIP = ['blunder', 'mistake', 'miss', 'inaccuracy'];
/** Чем был хорош лучший ход: только для ошибок и только если это можно показать на доске. */
const better = (m, a, k) => SLIP.includes(k.cls) && a.lines[0]?.uci !== m.lan ? whyBest(m.before, a.lines[0]?.san ?? [], m) : null;

/** Оценивает последний ход варианта так же, как ход партии. before — уже готовая оценка позиции до хода, если она есть у сайта. */
export async function judgeMove(engine, { startFen, moves, movetime, signal, onInfo, before, prevLoss, prevBook, quick = 700 }, emit) {
  if (!moves.length) throw new Error('No move to analyze');
  const c = new Chess(startFen), done = moves.map((u) => c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })), m = done.at(-1), prev = done.at(-2), trail = bookTrail(done), open = prevBook ?? (trail.at(-2)?.run ?? true);
  const o = { startFen, moves, signal, priority: true }, ready = Number.isFinite(before?.eval?.win) && before.lines?.length && before.lines.every((l) => typeof l?.uci === 'string' && Number.isFinite(l.win) && Array.isArray(l.san));
  const a = ready ? { ...before, legal: new Chess(m.before).moves().length } : await evalPosition(engine, { ...o, moves: moves.slice(0, -1), movetime: Math.min(movetime, 450) });
  const send = (b) => { const k = classify(m, a, b, prev, prevLoss, trail.at(-1), open); k.why = explain(m, a, b, k); k.bestWhy = better(m, a, k); k.bestSan = a.lines[0]?.san[0]; k.bestUci = a.lines[0]?.uci; emit({ ...b, mark: k }); };
  const fast = await evalPosition(engine, { ...o, movetime: Math.min(movetime, quick), onInfo }); send(fast); // быстрый ответ сразу
  if (!fast.eval.over && movetime > quick) send(await evalPosition(engine, { ...o, movetime: movetime - quick })); // и уточнённый
}

export async function analyzeGame(engine, pgn, movetime, signal, emit) {
  const { headers, startFen, moves, clocks } = parsePgn(pgn);
  const url = headers.ECOUrl?.split('/openings/')[1]?.replace(/-/g, ' ').replace(/\.\.\./g, '… ');
  const trail = bookTrail(moves), opening = trail.at(-1).name; let open = true;
  emit({ type: 'game', headers, startFen, opening: opening || url || null, moves: moves.map((m) => ({ san: m.san, uci: m.lan, color: m.color, from: m.from, to: m.to, before: m.before, after: m.after, clk: clocks.get(m.after) })) });
  const pos = [], ucis = moves.map((m) => m.lan), wins = [], marks = []; let prevLoss = 0;
  for (let i = 0; i <= moves.length; i++) {
    const p = await evalPosition(engine, { startFen, moves: ucis.slice(0, i), movetime, signal });
    pos.push(p); wins.push(p.eval.win);
    let mark = null;
    if (i) {
      mark = classify(moves[i - 1], pos[i - 1], p, moves[i - 2], prevLoss, trail[i - 1], open);
      prevLoss = mark.loss; open &&= mark.cls === 'book'; marks.push(mark);
      mark.why = explain(moves[i - 1], pos[i - 1], p, mark);
      mark.bestWhy = better(moves[i - 1], pos[i - 1], mark);
      mark.bestSan = pos[i - 1].lines[0]?.san[0]; mark.bestUci = pos[i - 1].lines[0]?.uci;
    }
    emit({ type: 'pos', i, eval: p.eval, lines: p.lines, mark });
  }
  emit({ type: 'done', accuracy: accuracy(wins, marks, moves[0].color) });
}
