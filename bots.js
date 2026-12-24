import { Chess } from './chess.js';
import { win, toWhite } from './engine.js';
import { sacrifices, VAL } from './sacrifice.js';
import { humanMove, HUMAN_STYLES } from './human.js'; import { alienBook, abducted } from './alien.js';

export const STYLES = { stockfish: ['max', 'sac', 'brilliant', 'fortress'], human: HUMAN_STYLES };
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

  if (style === 'fortress') return fortress({ c, search, done, pure, movetime, legal, moves });
  return hunt({ engine, c, search, done, movetime, legal, bril: style === 'brilliant' });
}

// ── Fortress Fish: глухая оборона без разменов, удар только после ошибки соперника ──
// Пока позиция около равенства, из почти равных по силе ходов берём самый надёжный. Перевес от strike и выше значит, что соперник ошибся:
// тогда ищем ход, на который у него всего один хороший ответ. slack и cp ограничивают уступку: проценты у края шкалы не видят потерь.
const F = { deep: 0.55, look: 0.2, wide: 4, slack: 1.6, cp: 16, floor: 46.5, strike: 62, sure: 90, trade: 5, offer: 2, king: 0.1, loose: 0.5, again: 2.5, only: 0.1 }; // подобрано test/trades.mjs
const key = (c) => c.fen().split(' ').slice(0, 4).join(' ');
function risk(c, line, seen) { // чем меньше, тем спокойнее позиция после хода
  const me = c.turn(), foe = me === 'w' ? 'b' : 'w', q = new Chess(c.fen()); let r = 0;
  for (const [i, u] of line.pv.slice(0, 12).entries()) { let m; try { m = q.move(mvo(u)); } catch { break; } if (m.captured && m.captured !== 'p') r += F.trade * (i < 4 ? 1 : i < 8 ? 0.6 : 0.35); }
  const p = new Chess(c.fen()); p.move(mvo(line.pv[0])); if (seen.has(key(p))) r += F.again;
  let offers = 0; for (const m of p.moves({ verbose: true })) if (m.captured && m.captured !== 'p' && m.piece !== 'p' && m.piece !== 'k' && VAL[m.piece] <= VAL[m.captured] + 0.5 && p.attackers(m.to, me).length) offers++; // размены, которые соперник может предложить сам
  r += F.offer * Math.min(offers, 3);
  for (const [y, row] of p.board().entries()) for (const [x, s] of row.entries()) { if (!s || s.color !== me) continue; const sq = 'abcdefgh'[x] + (8 - y);
    if (s.type !== 'k') { if (s.type !== 'p' && p.isAttacked(sq, foe) && !p.isAttacked(sq, me)) r += F.loose; continue; }
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (x + a >= 0 && x + a < 8 && y + b >= 0 && y + b < 8) r += F.king * p.attackers('abcdefgh'[x + a] + (8 - y - b), foe).length; }
  return r;
}
async function fortress({ c, search, done, pure, movetime, legal, moves }) {
  const calm = +c.fen().split(' ')[4]; if (calm > 50 || c.moveNumber() > 80) return pure(); // топтаться хватит
  // Сначала расчёт в полную глубину, как у обычного Stockfish: он находит лучший ход и честную оценку. Память движка общая, и сравнение ходов начинается уже с этой глубины.
  const deep = await search({ movetime: movetime * F.deep }), main = deep.lines.find((l) => l.pv[0] === deep.bestmove) ?? deep.lines[0]; if (!main) return pure();
  if (main.mate == null && win(main) < F.floor + 0.5) { const r = await search({ movetime: movetime * (1 - F.deep) }); return done(r.bestmove, r.lines.find((l) => l.pv[0] === r.bestmove) ?? r.lines[0]); } // трудная защита: только сила
  const v = (await search({ movetime: movetime * F.look, multipv: Math.min(F.wide, legal.length) })).lines, best = v.find((l) => l.pv[0] === main.pv[0]) ?? main, top = win(main); if (!v.includes(best)) v.unshift(best);
  if (best.mate != null || top >= F.sure || top < F.floor + 0.5) { // мат, лёгкий выигрыш или трудная защита: только сила
    const r = await search({ movetime: movetime * (1 - F.deep - F.look) }); return done(r.bestmove, r.lines.find((l) => l.pv[0] === r.bestmove) ?? r.lines[0]); }
  const slack = Math.max(0.5, Math.min(F.slack, top - F.floor)), fits = (l, b) => l.mate == null && win(b) - win(l) <= slack && b.cp - l.cp <= F.cp; let cand = v.filter((l) => fits(l, best));
  if (top >= F.strike) { // удар: сколько у соперника хороших ответов
    cand = cand.slice(0, 4); for (const l of cand) { const q = new Chess(c.fen()); q.move(mvo(l.pv[0])); const n = q.moves().length; let gap = 30;
      if (n > 1) { const [a, b] = (await search({ moves: [...moves, l.pv[0]], legal: n, movetime: movetime * 0.03, multipv: 2 })).lines; gap = a && b ? Math.min(30, win(a) - win(b)) : 0; } l.score = win(l) + gap * F.only; }
  } else { const seen = new Set(); for (const m of c.history({ verbose: true })) seen.add(m.before.split(' ').slice(0, 4).join(' ')); if (top < 48) seen.clear(); for (const l of cand) l.score = win(l) - risk(c, l, seen); }
  const pick = cand.sort((a, b) => b.score - a.score)[0]; if (pick === best) return done(best.pv[0], best);
  const two = (await search({ movetime: movetime * (1 - F.deep - F.look), searchmoves: [best.pv[0], pick.pv[0]], multipv: 2 })).lines, x = two.find((l) => l.pv[0] === pick.pv[0]); // последняя проверка вдвоём
  return x && fits(x, two[0]) ? done(x.pv[0], x) : done(two[0].pv[0], two[0]);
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
