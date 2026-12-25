// Характеры Maia: Alien, Brilliant и Fortress. Ходы предлагает сеть (человек выбранного рейтинга), характер выбирает из них «свои»,
// а короткий расчёт Stockfish проверяет дебют и жертвы. Поправка LEVEL держит силу около выбранного рейтинга, подобрана test/persona.mjs.
import { Chess } from './chess.js'; import { win } from './engine.js'; import { sacrifices } from './sacrifice.js';
import { policy, values, traits } from './human.js'; import { alienBook, abducted } from './alien.js';
const mvo = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }), rnd = Math.random;
const at = (elo, low, high) => low + (high - low) * Math.max(0, Math.min(1, (elo - 600) / 2000)); // от 600 к 2600
export const LEVEL = { alien: [-120, -50, 0], brilliant: [-150, 0, -120], fortress: [-200, -600, -500] }; // поправка рейтинга на 800, 1400 и 2000
const shift = (s, e) => { const [a, b, c] = LEVEL[s], t = (e - 800) / 600; return Math.max(600, Math.min(2600, Math.round(e + (t < 1 ? a + (b - a) * Math.max(0, t) : b + (c - b) * Math.min(1, t - 1))))); };

const LIKE = { // чего хочет характер. t — признаки хода из human.mjs
  alien: { pool: 0.012, q: 0.045, f: (t) => t.check * 1.3 + t.near * 0.45 + t.ring * 0.6 + t.storm * 1.6 + t.strike * 2 - t.trade * 1.6 - t.queens * 2.6 + t.sharp * 1.2 - t.castle * 0.2 },
  brilliant: { pool: 0.02, q: 0.06, f: (t) => t.check * 0.3 + t.near * 0.25 + t.ring * 0.45 - t.trade * 0.9 - t.queens * 1.5 + t.sharp * 0.7 },
  fortress: { pool: 0.015, q: 0.045, f: (t) => t.guard * 0.6 + t.castle * 2 - t.trade * 2.6 - t.queens * 2.2 - t.loose * 0.8 - t.sac * 2 - t.shield * 1.1 - t.storm * 1.2 - t.offers * 0.9 + t.calm * 1.2 - t.sharp * 1.2 - t.again * 1.5 },
};
const pickBy = (xs, w) => { const s = xs.reduce((n, x) => n + w(x), 0); let q = rnd() * s; for (const x of xs) if ((q -= w(x)) <= 0) return x; return xs[0]; };

/** Ход в характере. null — характеру нечего добавить, пусть ходит обычная Maia. */
export async function personaMove(engine, c, { startFen, moves, elo, style, signal }) {
  const legal = c.moves({ verbose: true }); if (legal.length < 2) return null;
  const look = async (x) => (await engine.search({ fen: startFen, moves, legal: legal.length, signal, priority: true, ...x })).lines, turn = c.turn();
  const out = (u, w, prob = 0.6) => ({ move: u, prob, win: turn === 'w' ? w : 100 - w }), san = new Map(legal.map((m) => [m.lan, m])), line = (l, prob) => out(l.pv[0], win(l), prob);
  if (style === 'alien') { const u = alienBook(c); if (u) return line({ ...(await look({ movetime: 80, searchmoves: [u] }))[0], pv: [u] }, 0.9); } // выучено наизусть

  const lvl = shift(style, elo), r = await policy(startFen, moves, lvl, elo), prob = new Map(r.legal.map((x) => [x.m.lan, x.p])), sacs = sacrifices(c), mine = (x) => x.square === x.lan.slice(2, 4); // жертва самой пошедшей фигурой
  const like = LIKE[style], T = (m) => { const t = traits(c, m); if (style === 'fortress') Object.assign(t, calmness(c, m)); return like.f(t); };
  const top = (await look({ movetime: 160, multipv: Math.min(style === 'fortress' || (style === 'alien' && c.moveNumber() > 12) ? 2 : 8, legal.length) })), best = top[0], w0 = win(best);

  if (style === 'alien') {
    const early = c.moveNumber() <= 12, risky = early ? 9 : at(elo, 26, 16), low = w0 > 80 ? 62 : Math.max(26, w0 - risky);
    if (sacs.length && !(best.mate > 0 && best.mate <= 3)) {
      const ls = await look({ movetime: 160, searchmoves: sacs.map((x) => x.lan), multipv: Math.min(6, sacs.length) }), of = (l) => sacs.find((x) => x.lan === l.pv[0]);
      const ok = ls.filter((l) => l.mate > 0 || (l.mate == null && win(l) >= low)).map((l) => { const x = of(l), t = traits(c, san.get(x.lan)); return { l, u: Math.min(x.net, 9) * 0.8 + (mine(x) ? 3 : 0) + t.check * 2 + t.ring * 1.2 + t.near * 0.5 + t.strike * 3 - (w0 - win(l)) * 0.35 + Math.log10(prob.get(x.lan) + 1e-4) * 1.5 }; }).sort((a, b) => b.u - a.u)[0];
      if (ok && ok.u > -5 && rnd() < 0.92) return line(ok.l, 0.4);
    }
    // Дебют без ошибок, а пока король соперника под огнём после гамбита — и дальше: только ходы, почти равные лучшему, из них самый атакующий.
    if (early || abducted(c)) { const fit = top.filter((l) => l === best || (l.mate == null && best.mate == null && w0 - win(l) <= 3 && best.cp - l.cp <= 45)), sc = new Map(fit.map((l) => [l, Math.exp(1.2 * T(san.get(l.pv[0])) - 0.6 * (w0 - win(l)) + 0.35 * Math.log(prob.get(l.pv[0]) + 0.003))])); return line(pickBy(fit, (l) => sc.get(l)), 0.6); }
  }
  if (style === 'brilliant' && sacs.length && !(best.mate > 0 && best.mate <= 2)) { // «!!»: фигура отдана, а оценка не упала
    const l = (await look({ movetime: 140, searchmoves: sacs.map((x) => x.lan) }))[0], x = sacs.find((q) => q.lan === l.pv[0]);
    if (win(l) >= 46 && w0 - win(l) <= 2.5) { const two = await look({ movetime: 200, searchmoves: [...new Set([x.lan, best.pv[0], top[1]?.pv[0]])].filter(Boolean), multipv: 2 }), a = two.find((q) => q.pv[0] === x.lan), b = two.find((q) => q.pv[0] !== x.lan); if (a && win(two[0]) - win(a) <= 1.9 && (!b || win(b) < 92.5) && rnd() < at(elo, 0.75, 0.97)) return line(a, 0.35); }
  }
  if (style === 'fortress' && top[1] && w0 - win(top[1]) >= 8 && rnd() < at(elo, 0, 0.55)) return line(best, 0.5); // ошибка соперника или единственная защита: точный ход

  // Обычный ход: из тех, что рассмотрел бы человек этого рейтинга, но по вкусу характера.
  const p0 = r.legal[0].p, pool = r.legal.filter((x) => x.p >= Math.min(p0, Math.max(like.pool * 0.6, p0 * like.pool))).slice(0, 8), wins = await values(r.fens, pool, lvl), high = Math.max(...wins);
  let xs = pool.map((x, i) => ({ x, i, s: 1.15 * Math.log(x.p) + T(x.m) - like.q * (high - wins[i]) }));
  if (style === 'brilliant') for (const l of top) if (l.mate == null && w0 - win(l) <= 7 && !xs.some((y) => y.x.m.lan === l.pv[0])) { const m = san.get(l.pv[0]); xs.push({ x: { m, p: prob.get(m.lan) }, s: 1.15 * Math.log(Math.max(prob.get(m.lan), 0.006)) + T(m) - like.q * (w0 - win(l)) }); }
  if (style !== 'fortress' && xs.length > 1) { const b = style === 'brilliant'; for (const y of xs.sort((a, b) => b.s - a.s).slice(0, b ? 7 : 4)) y.s += (b ? 5 : 2) * await ripe(engine, y.x.m, signal, b ? 2.5 : 12); } // готовим жертву на следующий ход
  const m = Math.max(...xs.map((y) => y.s)); xs = xs.map((y) => ({ ...y, e: Math.exp(y.s - m) })); const pick = pickBy(xs, (y) => y.e), e = (r.wdl.win + r.wdl.draw / 2) * 100; return out(pick.x.m.lan, e, pick.x.p);
}
// Насколько вероятно, что после этого хода и ответа соперника найдётся верная жертва.
async function ripe(engine, m, signal, give) { // give — сколько процентов победы жертва может стоить
  const q = new Chess(m.after), n = q.moves().length; if (!n) return 0; let g = 0;
  const go = async (fen, o) => (await engine.search({ fen, moves: [], priority: true, signal, movetime: 16, ...o })).lines;
  for (const [i, a] of (await go(q.fen(), { multipv: Math.min(3, n), legal: n })).entries()) { q.move(mvo(a.pv[0])); const s = q.isGameOver() ? [] : sacrifices(q); if (s.length) { const [x] = await go(q.fen(), {}), [y] = await go(q.fen(), { searchmoves: s.map((z) => z.lan) }), d = win(x) - win(y); if (d <= give && win(y) >= (give > 3 ? 32 : 46) && win(y) < 94) g += [0.5, 0.3, 0.2][i]; } q.undo(); }
  return g;
}
const KIND = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
function calmness(c, m) { // сколько разменов остаётся сопернику и не было ли уже такой позиции
  const p = new Chess(m.after), key = (f) => f.split(' ', 4).join(' '), k = key(m.after); let n = 0;
  for (const x of p.moves({ verbose: true })) if (x.captured && x.captured !== 'p' && x.piece !== 'p' && x.piece !== 'k' && KIND[x.piece] <= KIND[x.captured] + 0.5 && p.attackers(x.to, m.color).length) n++;
  return { offers: Math.min(n, 3), again: +c.history({ verbose: true }).some((h) => key(h.before) === k) };
}
