// Alien Gambit: готовая книга. За белых ключ — позиция, значение — ход. Собрана и проверена Stockfish, см. test/alien.mjs.
import { ALIEN } from './alienbook.js'; import { Chess } from './chess.js';
export const key4 = (fen) => fen.split(' ', 4).join(' ');
// За чёрных он тоже знает острые дебюты: Траксер, Шлиман, контргамбит Альбина, Будапештский. Ходы проверены test/alienblack.mjs.
export const BLACK = `e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 Bc5 Nxf7 Bxf2+ Kxf2 Nxe4+ Kg1 Qh4 g3 Nxg3 hxg3 Qxg3+ Kf1 Rf8
e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 Bc5 Nxf7 Bxf2+ Kxf2 Nxe4+ Ke3 Qh4
e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 Bc5 Nxf7 Bxf2+ Kf1 Qe7 Nxh8 d5 exd5 Nd4
e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 Bc5 Bxf7+ Ke7 Bb3 Rf8
e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 Bc5 Bxf7+ Ke7 Bd5 Rf8
e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 Bc5 d4 d5 Bxd5 Nxd4
e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5
e4 e5 Nf3 Nc6 Bc4 Nf6 Nc3 Nxe4 Nxe4 d5
e4 e5 Nf3 Nc6 Bc4 Nf6 O-O Nxe4
e4 e5 Nf3 Nc6 Bc4 Nf6 d4 exd4 e5 d5
e4 e5 Nf3 Nc6 Bc4 Nf6 d4 exd4 O-O Nxe4 Re1 d5
e4 e5 Nf3 Nc6 Bb5 f5 Nc3 fxe4 Nxe4 d5 Nxe5 dxe4 Nxc6 Qg5
e4 e5 Nf3 Nc6 Bb5 f5 d3 fxe4 dxe4 Nf6
e4 e5 Nf3 Nc6 Bb5 f5 exf5 e4 Qe2 Qe7
e4 e5 Nf3 Nc6 Bb5 f5 d4 fxe4 Nxe5 Nxe5 dxe5 c6
e4 e5 Nf3 Nc6 Bb5 f5 Bxc6 dxc6 Nxe5 Qd4
e4 e5 Nf3 Nc6 Bb5 f5 O-O fxe4
e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Qh4
e4 e5 Nf3 Nc6 d4 exd4 Bc4 Nf6
e4 e5 Nf3 Nc6 d4 exd4 c3 d5
e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 Nd4
e4 e5 Nf3 Nc6 Nc3 Nf6 d4 exd4 Nxd4 Bb4
e4 e5 Nf3 Nc6 c3 Nf6
e4 e5 f4 exf4 Nf3 g5 h4 g4 Ne5 Nf6
e4 e5 f4 exf4 Nf3 g5 Bc4 g4 O-O gxf3 Qxf3 Qf6
e4 e5 f4 exf4 Bc4 Nf6 Nc3 c6
e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4
e4 e5 Nc3 Nf6 Bc4 Nxe4 Qh5 Nd6 Bb3 Nc6
e4 e5 Bc4 Nf6 d3 c6
e4 e5 d4 exd4 c3 d5
e4 e5 d4 exd4 Qxd4 Nc6
e4 e5 Qh5 Nc6 Bc4 g6 Qf3 Nf6
d4 d5 c4 e5 dxe5 d4 Nf3 Nc6 g3 Nge7
d4 d5 c4 e5 dxe5 d4 e3 Bb4+ Bd2 dxe3 Bxb4 exf2+ Ke2 fxg1=N+
d4 d5 c4 e5 dxe5 d4 Nf3 Nc6 a3 Nge7
d4 d5 c4 e5 cxd5 Qxd5
d4 d5 c4 e5 e3 exd4
d4 d5 c4 e5 Nc3 exd4
d4 Nf6 c4 e5 dxe5 Ng4 Nf3 Bc5 e3 Nc6
d4 Nf6 c4 e5 dxe5 Ng4 Bf4 Nc6 Nf3 Bb4+
d4 Nf6 c4 e5 dxe5 Ng4 e4 Nxe5
d4 Nf6 c4 e5 d5 Bc5
c4 e5 Nc3 Nf6 Nf3 e4
c4 e5 g3 c6
Nf3 d5 g3 Bg4
Nf3 d5 c4 d4`;
let dark = null; // позиция → ходы; разбирается один раз, когда понадобится
const night = () => { if (dark) return dark; dark = {}; for (const l of BLACK.split('\n')) { const c = new Chess(); for (const s of l.split(' ')) { const k = key4(c.fen()), t = c.turn(), u = c.move(s).lan; if (t === 'b' && !(dark[k] ??= []).includes(u)) dark[k].push(u); } } return dark; };
/** Ход из книги, если он есть и законен. */
export const alienBook = (c) => { const k = key4(c.fen()), l = c.turn() === 'w' ? [ALIEN[k]] : night()[k], u = l?.[Math.random() * l.length | 0]; return u && c.moves({ verbose: true }).some((m) => m.lan === u) ? u : null; };
/** Белые уже пожертвовали коня на f7 (или e6), и король чёрных ещё под огнём. */
export const abducted = (c) => c.turn() === 'w' && c.moveNumber() <= 22 && c.history({ verbose: true }).some((m) => m.color === 'w' && m.piece === 'n' && (m.to === 'f7' || m.to === 'e6') && m.before.split(' ')[5] <= 9);
