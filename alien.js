// Alien Gambit: готовая книга за белых. Ключ — позиция, значение — ход. Собрана и проверена Stockfish, см. test/alien.mjs.
import { ALIEN } from './alienbook.js';
export const key4 = (fen) => fen.split(' ', 4).join(' ');
/** Ход из книги, если он есть и законен. */
export const alienBook = (c) => { const u = ALIEN[key4(c.fen())]; return u && c.moves({ verbose: true }).some((m) => m.lan === u) ? u : null; };
/** Белые уже пожертвовали коня на f7 (или e6), и король чёрных ещё под огнём. */
export const abducted = (c) => c.turn() === 'w' && c.moveNumber() <= 22 && c.history({ verbose: true }).some((m) => m.color === 'w' && m.piece === 'n' && (m.to === 'f7' || m.to === 'e6') && m.before.split(' ')[5] <= 9);
