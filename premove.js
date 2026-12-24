// Премувы: ход задаётся, пока думает соперник, поэтому обычные правила ещё не применимы.
// Здесь только геометрия: куда фигура МОГЛА БЫ пойти после какого-нибудь ответа. Законность проверяет chess.js в момент хода.
const F = 'abcdefgh', sq = (x, y) => x >= 0 && x < 8 && y >= 1 && y <= 8 ? F[x] + y : null;
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], LINE = [[1, 0], [-1, 0], [0, 1], [0, -1]], KNIGHT = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];

export function readFen(fen) {
  const m = new Map(); let y = 8;
  for (const row of fen.split(' ')[0].split('/')) { let x = 0; for (const ch of row) { if (+ch) x += +ch; else m.set(F[x++] + y, (ch < 'a' ? 'w' : 'b') + ch.toUpperCase()); } y--; }
  return m;
}
export function writeFen(map) {
  const rows = [];
  for (let y = 8; y; y--) { let r = '', e = 0; for (const f of F) { const p = map.get(f + y); if (!p) { e++; continue; } r += (e || '') + (p[0] === 'w' ? p[1] : p[1].toLowerCase()); e = 0; } rows.push(r + (e || '')); }
  return rows.join('/');
}
const rookHop = (u) => ({ g: ['h', 'f'], c: ['a', 'd'] })[u[2]].map((f) => f + u[1]);
export function applyPre(map, u) {
  const from = u.slice(0, 2), to = u.slice(2, 4), p = map.get(from); if (!p) return map;
  map.delete(from); map.set(to, u[4] ? p[0] + u[4].toUpperCase() : p);
  if (p[1] === 'K' && Math.abs(F.indexOf(u[0]) - F.indexOf(u[2])) === 2) { const [a, b] = rookHop(u), r = map.get(a); map.delete(a); if (r) map.set(b, r); }
  return map;
}
// map: доска с уже поставленными премувами; rights: поле рокировок из FEN; queue: очередь премувов.
export function preMoves(map, rights, queue, from) {
  const p = map.get(from); if (!p) return [];
  const [c, t] = p, x = F.indexOf(from[0]), y = +from[1], out = [], mine = (s) => map.get(s)?.[0] === c;
  const add = (s) => s && out.push({ to: s, own: mine(s), captured: map.has(s) && !mine(s) });
  // Своя фигура закрывает линию (съедят её — на её место встанет чужая), чужая может и уйти.
  const ray = (dirs) => { for (const [dx, dy] of dirs) for (let i = 1; i < 8; i++) { const s = sq(x + dx * i, y + dy * i); if (!s) break; add(s); if (mine(s)) break; } };
  if (t === 'N') KNIGHT.forEach(([dx, dy]) => add(sq(x + dx, y + dy)));
  if (t === 'B' || t === 'Q') ray(DIAG);
  if (t === 'R' || t === 'Q') ray(LINE);
  if (t === 'P') {
    const d = c === 'w' ? 1 : -1, one = sq(x, y + d), two = sq(x, y + 2 * d);
    if (one && !mine(one)) { add(one); if (y === (c === 'w' ? 2 : 7) && !mine(two)) add(two); }
    add(sq(x - 1, y + d)); add(sq(x + 1, y + d));
    if (y + d === (c === 'w' ? 8 : 1)) out.forEach((m) => { m.promotion = 'q'; });
  }
  if (t === 'K') {
    [...DIAG, ...LINE].forEach(([dx, dy]) => add(sq(x + dx, y + dy)));
    const r = c === 'w' ? '1' : '8', touched = (s) => queue.some((u) => u.startsWith(s) || u.slice(2, 4) === s);
    for (const [flag, to, rook, path] of [['k', 'g', 'h', 'fg'], ['q', 'c', 'a', 'bcd']])
      if (from === 'e' + r && rights.includes(c === 'w' ? flag.toUpperCase() : flag) && map.get(rook + r) === c + 'R' && !touched(from) && !touched(rook + r) && ![...path].some((f) => mine(f + r))) add(to + r);
  }
  return out;
}
