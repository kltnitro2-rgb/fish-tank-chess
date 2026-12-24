// Объясняет ход словами: что наказывает ошибку и чем хорош лучший ход. Всё проверяется на доске и по линии движка, поэтому выдумок нет:
// если приём не подтверждён выигрышем материала в линии, о нём не говорится.
import { Chess } from './chess.js';
import { VAL } from './sacrifice.js';
const PIECE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }, SIDE = { w: 'White', b: 'Black' }, other = (c) => c === 'w' ? 'b' : 'w';
const the = (c, s) => `the ${PIECE[c.get(s).type]} on ${s}`, list = (a) => a.length < 2 ? a[0] : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
const men = (c, col) => c.board().flat().filter((p) => p && p.color === col);
const sum = (c, col) => men(c, col).reduce((n, p) => n + (p.type === 'k' ? 0 : VAL[p.type]), 0);
const goods = (n) => n >= 8 ? 'the queen' : n >= 5 ? 'a rook' : n >= 3 ? 'a piece' : n === 2 ? 'material' : 'a pawn';

/** Сколько материала сторона, которая ходит, выигрывает в этой линии. Считается только после ответа соперника, чтобы не принять начало размена за выигрыш. */
export function gain(fen, line, max = 6) {
  const c = new Chess(fen), me = c.turn(), d0 = sum(c, me) - sum(c, other(me)); let last = 0, n = 0;
  for (const s of line.slice(0, max + 1)) { let m; try { m = c.move(s); } catch { break; } n++; if (c.isCheckmate()) return m.color === me ? 99 : -99; if (n % 2 === 0) last = sum(c, me) - sum(c, other(me)) - d0; }
  return n < 2 ? sum(c, me) - sum(c, other(me)) - d0 : last;
}
/** На что нападает фигура с поля s: ценные или незащищённые фигуры и король. */
function targets(c, s) {
  const p = c.get(s), foe = other(p.color); return men(c, foe).filter((q) => c.attackers(q.square, p.color).includes(s) && (q.type === 'k' || VAL[q.type] > VAL[p.type] || (q.type !== 'p' && !c.attackers(q.square, foe).length))).sort((a, b) => VAL[b.type] - VAL[a.type]);
}
/** Связка или сквозной удар: за первой фигурой на линии стоит вторая. */
function ray(c, s) {
  const p = c.get(s), foe = other(p.color), D = { b: [[1, 1], [1, -1], [-1, 1], [-1, -1]], r: [[1, 0], [-1, 0], [0, 1], [0, -1]] }, dirs = p.type === 'q' ? [...D.b, ...D.r] : D[p.type] ?? [];
  for (const [f, r] of dirs) { const hit = []; for (let x = s.charCodeAt(0) + f, y = +s[1] + r; x > 96 && x < 105 && y > 0 && y < 9 && hit.length < 2; x += f, y += r) { const q = String.fromCharCode(x) + y, t = c.get(q); if (t) { if (t.color !== foe) break; hit.push({ ...t, square: q }); } }
    if (hit.length < 2) continue; const [a, b] = hit; if (a.type === 'p') continue;
    if (b.type === 'k' || (b.type === 'q' && VAL[a.type] < 9 && p.type !== 'q')) return { kind: 'pin', a, b }; if ((a.type === 'k' || VAL[a.type] > VAL[b.type]) && b.type !== 'p' && VAL[a.type] > VAL[p.type]) return { kind: 'skewer', a, b }; }
  return null;
}
/** Что делает первый ход линии. Возвращает сказуемое («forks …») или null. */
export function idea(fen, line) {
  if (!line?.length) return null; const c = new Chess(fen), me = c.turn(), foe = other(me); let m; try { m = c.move(line[0]); } catch { return null; }
  if (c.isCheckmate()) return 'is checkmate'; const g = gain(fen, line);
  if (g >= 99) return `starts a forced mate`;
  if (g < 1) return null;
  if (m.captured) { const b = new Chess(fen), safe = !m.flags.includes('e') && !b.attackers(m.to, foe).length; if (g >= VAL[m.captured] - .5) return safe ? `takes ${the(b, m.to)} for free` : m.flags.includes('e') ? 'wins a pawn' : `wins ${the(b, m.to)}`; return `wins ${goods(g)}`; }
  if (m.promotion) return `promotes the pawn`;
  const t = targets(c, m.to), safe = !c.attackers(m.to, foe).length || c.attackers(m.to, me).length;
  if (safe && t.length > 1) return `forks ${list(t.slice(0, 3).map((q) => the(c, q.square)))}`;
  const r = safe && ray(c, m.to); if (r) return r.kind === 'pin' ? `pins ${the(c, r.a.square)} to the ${PIECE[r.b.type]}` : `attacks ${the(c, r.a.square)} with ${the(c, r.b.square)} behind it`;
  if (t.length === 1 && t[0].type !== 'k') return `attacks ${the(c, t[0].square)} and wins ${goods(g)}`;
  return `wins ${goods(g)} by force`;
}
/** Почему ход m плох: reply — лучшая линия соперника после него. */
export function whyBad(m, reply) {
  if (!reply?.length) return null; const foe = SIDE[other(m.color)], took = m.captured ? VAL[m.captured] : 0, lost = gain(m.after, reply) - took - (m.promotion ? VAL[m.promotion] - 1 : 0);
  if (lost < 1) return null; const c = new Chess(m.after); let r; try { r = c.move(reply[0]); } catch { return null; } const say = `${foe} plays ${reply[0]}`;
  if (lost >= 90) return null; // мат объясняется отдельно, числом ходов
  if (r.captured && !r.flags.includes('e')) {
    const b = new Chess(m.before), a = new Chess(m.after), hit = the(a, r.to), free = !a.attackers(r.to, m.color).length;
    if (r.to === m.to) return free ? `${cap(the(a, r.to))} has no protection there: ${reply[0]} just takes it.` : `${cap(the(a, r.to))} can be taken there: ${reply[0]} wins ${goods(lost)}.`;
    if (free && b.attackers(r.to, m.color).includes(m.from)) return `The ${PIECE[m.piece]} was protecting ${hit}. Now ${reply[0]} takes it for free.`;
    if (free) return b.attackers(r.to, r.color).length ? `${cap(hit)} was under attack and stayed unprotected: ${reply[0]} takes it.` : `This opens the way to ${hit}: ${reply[0]} takes it for free.`;
    return `${say} and wins ${goods(lost)}.`;
  }
  const i = idea(m.after, reply); return i ? `${say}, which ${i}.` : null;
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);
/** Чем хорош лучший ход: сказуемое после «it». Сначала выигрыш, потом спасение своей фигуры, потом понятные вещи. */
export function whyBest(fen, line, m) {
  const i = idea(fen, line); if (i) return i; const c = new Chess(fen), me = c.turn(), foe = other(me); let b; try { b = c.move(line[0]); } catch { return null; }
  const was = new Chess(fen), loose = (x, s) => { const p = x.get(s); if (!p || p.type === 'k' || p.type === 'p') return false; const at = x.attackers(s, foe); return at.length && (!x.attackers(s, me).length || at.some((q) => VAL[x.get(q).type] < VAL[p.type])); };
  if (loose(was, b.from) && !loose(c, b.to)) return `moves ${the(was, b.from)} out of danger`;
  const saved = men(was, me).find((p) => p.square !== b.from && loose(was, p.square) && !loose(c, p.square)); if (saved) return `protects ${the(was, saved.square)}`;
  if (/[kq]/.test(b.flags)) return 'gets the king to safety'; if (m?.captured !== b.captured && b.captured) { const g = gain(fen, line); return g >= 0 && VAL[b.captured] === VAL[b.piece] ? `trades ${b.captured === 'q' ? 'queens' : 'pieces'} on good terms` : null; }
  return null;
}
