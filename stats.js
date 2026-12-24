// Статистика партии по оценкам ходов. Чистые функции: на входе ходы и marks (loss — потеря шансов на победу в процентах).
const acc = (loss) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354415 * loss) - 2.1669));
const avg = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
// Рейтинг партии по шкале Lichess. Подобран по партиям людей с известным рейтингом (Lichess, 2013-01) и партиям Maia, см. test/rating.mjs.
// Берём только живые ходы: не из книги, не единственные и пока партия не решена. Чем их меньше, тем ближе ответ к середине, 1300.
const FIT = { a: -3.291, b: 0.000975, v: 4.387, mid: 1300, sd: 550 };
export function rating(marks) {
  const l = marks.filter((k) => k && k.cls !== 'forced' && k.cls !== 'book' && k.best > 10 && k.best < 90); if (l.length < 3) return null;
  const y = -avg(l.map((k) => Math.sqrt(k.loss))), sure = FIT.b ** 2 * l.length / FIT.v, prior = 1 / FIT.sd ** 2;
  return Math.max(100, Math.min(3200, Math.round(((y - FIT.a) / FIT.b * sure + FIT.mid * prior) / (sure + prior) / 50) * 50));
}
export const grade = (a) => a == null ? null : a >= 95 ? 'best' : a >= 89 ? 'excellent' : a >= 79 ? 'good' : a >= 66 ? 'inaccuracy' : a >= 50 ? 'mistake' : 'blunder';
const men = (fen) => (fen.split(' ')[0].match(/[nbrq]/gi) ?? []).length;
const BAD = ['inaccuracy', 'miss', 'mistake', 'blunder'], TOP = ['brilliant', 'great', 'best', 'book'];
// moves: [{ san, color, before }], marks[i] — оценка хода i или undefined
export function gameStats(moves, marks) {
  const out = {};
  for (const col of 'wb') {
    const all = moves.map((m, i) => ({ ...m, i, k: marks[i] })).filter((m) => m.color === col && m.k), free = all.filter((m) => m.k.cls !== 'forced');
    const phase = (m) => men(m.before) <= 6 ? 'end' : m.i < 20 ? 'open' : 'mid';
    // Тактика: ход или лучший ход — взятие, шах, превращение, либо оценка резко меняется
    const sharp = (m) => /[x+#=]/.test(m.san + (m.k.bestSan ?? '')) || ['brilliant', 'great', 'miss', 'blunder'].includes(m.k.cls);
    const of = (f) => { const l = free.filter(f); return avg(l.map((m) => acc(m.k.loss))); }, tac = free.filter(sharp);
    let run = 0, streak = 0; for (const m of all) { run = BAD.includes(m.k.cls) ? 0 : run + 1; streak = Math.max(streak, run); }
    out[col] = {
      n: all.length, rating: rating(all.map((m) => m.k)), opening: of((m) => phase(m) === 'open'), tactics: of(sharp), strategy: of((m) => !sharp(m) && phase(m) !== 'open'),
      middlegame: of((m) => phase(m) === 'mid'), endgame: of((m) => phase(m) === 'end'),
      found: tac.length ? `${tac.filter((m) => m.k.loss <= 2).length}/${tac.length}` : null,
      top: all.length ? Math.round(all.filter((m) => TOP.includes(m.k.cls)).length / all.length * 100) + '%' : null,
      lost: free.length ? avg(free.map((m) => m.k.loss)).toFixed(1) + '%' : null, streak: all.length ? streak : null,
    };
  }
  return out;
}
