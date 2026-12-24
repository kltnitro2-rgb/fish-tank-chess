// Определение жертвы: сколько материала соперник реально может выиграть после хода.
// Работает прямо на внутренней доске chess.js (0x88), без записи ходов и FEN: перебор зовёт это сотни раз за ход.
export const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const NAMES = { n: 'a knight', b: 'a bishop', r: 'a rook', q: 'the queen', p: 'a pawn' };
const idx = (s) => 'abcdefgh'.indexOf(s[0]) + (8 - s[1]) * 16, name = (i) => 'abcdefgh'[i & 7] + (8 - (i >> 4));
const other = (c) => c === 'w' ? 'b' : 'w';

function cheapestCapture(c, sq) { // самое дешёвое ЛЕГАЛЬНОЕ взятие (учитывает связки)
  const us = c._turn, B = c._board, t = B[sq];
  const from = c._attacked(us, sq, true).map(idx).sort((a, b) => VAL[B[a].type] - VAL[B[b].type]);
  for (const f of from) {
    const p = B[f], last = p.type === 'p' && (sq >> 4 === 0 || sq >> 4 === 7);
    const m = { color: us, from: f, to: sq, piece: p.type, captured: t.type, promotion: last ? 'q' : undefined, flags: last ? 18 : 2 };
    c._makeMove(m); const bad = c._isKingAttacked(us); c._undoMove();
    if (!bad) return m;
  }
  return null;
}
function see(c, sq) { // выигрыш стороны, которая ходит, от размена на поле sq
  const t = c._board[sq]; if (!t || t.color === c._turn) return 0;
  const m = cheapestCapture(c, sq); if (!m) return 0;
  c._makeMove(m); const back = see(c, sq); c._undoMove();
  return Math.max(0, VAL[t.type] - back);
}
function* men(c, color) { for (let i = 0; i < 120; i++) { if (i & 0x88) { i += 7; continue; } const p = c._board[i]; if (p && p.color === color && p.type !== 'k') yield [i, p]; } }
function bestCaptureGain(c) {
  let best = 0; for (const [i, p] of men(c, other(c._turn))) if (VAL[p.type] > best) best = Math.max(best, see(c, i));
  return best;
}
function expose(c, m, pawns) {
  const me = c._turn, got = (m.captured ? VAL[m.captured] : 0) + (m.promotion ? VAL[m.promotion] - 1 : 0);
  let res = { net: 0, piece: null, square: null };
  c._makeMove(m);
  for (const [i, p] of [...men(c, me)]) {
    if ((p.type === 'p' && !pawns) || VAL[p.type] - got <= res.net) continue;
    const g = see(c, i); if (g - got <= res.net) continue;
    // если после взятия мы тут же отыгрываем не меньше в другом месте — это не жертва
    c._makeMove(cheapestCapture(c, i)); const regain = bestCaptureGain(c); c._undoMove();
    if (regain >= g && regain >= 3) continue;
    res = { net: g - got, piece: p.type, square: name(i), name: NAMES[p.type] };
  }
  c._undoMove();
  return res;
}

/** Чистая потеря материала после хода m (позиция c до хода). pawns=true учитывает и пешки. */
export function exposure(c, m, pawns = false) {
  return expose(c, c._moves({ square: m.from }).find((x) => x.to === idx(m.to) && x.promotion === m.promotion), pawns);
}

/** Лёгкая фигура за две пешки (чистая потеря 1) — тоже жертва; для ладьи и ферзя нужно не меньше 2. */
export const isSac = (e) => e.net >= (e.piece === 'n' || e.piece === 'b' ? 1 : 2);

/** Все жертвенные ходы. Пусто, если материал теряется при любом ходе (выбора нет). */
export function sacrifices(c, pawns = false) {
  const out = []; let calm = false;
  for (const m of c._moves()) {
    if (m.promotion && m.promotion !== 'q') continue;
    const e = expose(c, m, pawns);
    if (pawns ? e.net >= 1 : isSac(e)) out.push({ lan: name(m.from) + name(m.to) + (m.promotion ?? ''), ...e }); else calm = true;
  }
  return calm ? out : [];
}
