// Статистика партии по оценкам ходов. Чистые функции: на входе ходы и marks (loss — потеря шансов на победу в процентах).
const acc = (loss) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354415 * loss) - 2.1669));
const avg = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
// Рейтинг партии — прикидка по точности. Точки подобраны на глаз, это не формула chess.com.
const SCALE = [[0, 100], [45, 100], [55, 300], [65, 700], [75, 1200], [82, 1650], [88, 2050], [93, 2450], [97, 2850], [100, 3200]];
export function rating(a) { if (a == null) return null; const i = Math.max(1, SCALE.findIndex(([x]) => x >= a)), [x0, y0] = SCALE[i - 1], [x1, y1] = SCALE[i]; return Math.round((y0 + (y1 - y0) * (a - x0) / (x1 - x0)) / 50) * 50; }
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
      n: all.length, opening: of((m) => phase(m) === 'open'), tactics: of(sharp), strategy: of((m) => !sharp(m) && phase(m) !== 'open'),
      middlegame: of((m) => phase(m) === 'mid'), endgame: of((m) => phase(m) === 'end'),
      found: tac.length ? `${tac.filter((m) => m.k.loss <= 2).length}/${tac.length}` : null,
      top: all.length ? Math.round(all.filter((m) => TOP.includes(m.k.cls)).length / all.length * 100) + '%' : null,
      lost: free.length ? avg(free.map((m) => m.k.loss)).toFixed(1) + '%' : null, streak: all.length ? streak : null,
    };
  }
  return out;
}
