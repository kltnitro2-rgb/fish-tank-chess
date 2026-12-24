// Проверка и чистка позиции перед движком. Общий код для сайта и сервера, поэтому без импортов.
const NAME = { w: 'White', b: 'Black' }, START = { q: 1, r: 2, b: 2, n: 2 }, F = 'abcdefgh';
// Клетка → 'wK'. null, если расстановка записана неверно.
export function parse(fen) {
  const rows = String(fen).trim().split(/\s+/)[0].split('/'), m = new Map(); if (rows.length !== 8) return null;
  for (let i = 0; i < 8; i++) { let x = 0; for (const ch of rows[i]) { if (/[1-8]/.test(ch)) x += +ch; else if (/[pnbrqk]/i.test(ch) && x < 8) m.set(F[x++] + (8 - i), (ch < 'a' ? 'w' : 'b') + ch.toUpperCase()); else return null; } if (x !== 8) return null; }
  return m;
}
// Дописывает недостающие поля и убирает невозможное: рокировку без короля или ладьи на месте, взятие на проходе без пешки.
export function normalize(fen) {
  const m = parse(fen); if (!m) return String(fen);
  const [place, t, c = '-', e = '-', h, n] = String(fen).trim().split(/\s+/), turn = t === 'b' ? 'b' : 'w';
  const can = { K: ['e1', 'wK', 'h1', 'wR'], Q: ['e1', 'wK', 'a1', 'wR'], k: ['e8', 'bK', 'h8', 'bR'], q: ['e8', 'bK', 'a8', 'bR'] };
  const rights = [...'KQkq'].filter((k) => c.includes(k) && m.get(can[k][0]) === can[k][1] && m.get(can[k][2]) === can[k][3]).join('') || '-';
  let ep = '-';
  if (/^[a-h][36]$/.test(e) && e[1] === (turn === 'w' ? '6' : '3')) {
    const x = F.indexOf(e[0]), d = turn === 'w' ? -1 : 1, y = +e[1], foe = turn === 'w' ? 'b' : 'w';
    if (!m.has(e) && !m.has(e[0] + (y - d)) && m.get(e[0] + (y + d)) === foe + 'P' && [x - 1, x + 1].some((i) => F[i] && m.get(F[i] + (y + d)) === turn + 'P')) ep = e;
  }
  return `${place} ${turn} ${rights} ${ep} ${/^\d+$/.test(h) ? +h : 0} ${/^[1-9]\d*$/.test(n) ? +n : 1}`;
}
// Можно ли отдать позицию движку. Возвращает текст проблемы или null.
export function problem(fen, Chess) {
  const m = parse(fen); if (!m) return 'This is not a valid FEN'; const men = [...m.values()];
  for (const c of 'wb') {
    const n = (t) => men.filter((x) => x === c + t.toUpperCase()).length, k = n('k'), p = n('p');
    if (k !== 1) return k ? `${NAME[c]} has more than one king` : `Add a ${NAME[c].toLowerCase()} king`;
    if (p > 8) return `${NAME[c]} has more than 8 pawns`;
    if (Object.entries(START).reduce((a, [t, max]) => a + Math.max(0, n(t) - max), 0) > 8 - p) return `${NAME[c]} has too many pieces`;
  }
  if ([...m].some(([s, p]) => p[1] === 'P' && '18'.includes(s[1]))) return 'Pawns cannot stand on the first or last rank';
  let c; try { c = new Chess(fen); } catch { return 'This position is not possible'; }
  const t = c.turn(), o = t === 'w' ? 'b' : 'w';
  if (c.isAttacked(c.findPiece({ type: 'k', color: o })[0], t)) return `${NAME[o]} is in check, so it has to be ${NAME[o]}'s move`;
  return null;
}
