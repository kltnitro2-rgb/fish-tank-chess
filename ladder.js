// Лестница: соперники по порядку, следующий открывается победой над предыдущим.
const M = (name, elo, style) => ({ name, engine: 'human', style, elo, time: 1000 }), S = (name, style, time) => ({ name, engine: 'stockfish', style, time });
export const RUNGS = [M('Guppy', 600, 'normal'), M('Goldfish', 800, 'sac'), M('Clownfish', 1000, 'solid'), M('Angelfish', 1200, 'attack'), M('Pufferfish', 1400, 'normal'), M('Lionfish', 1600, 'sac'), M('Moray Eel', 1800, 'solid'), M('Piranha', 2000, 'attack'), M('Barracuda', 2200, 'normal'), M('Swordfish', 2400, 'attack'), M('Great White', 2600, 'solid'), S('Sacrifice Fish', 'sac', 1000), S('Brilliant Fish', 'brilliant', 1000), S('Stockfish', 'max', 3000)];
export const fresh = () => ({ won: {}, tries: {} });
/** Первый непобеждённый; RUNGS.length — пройдены все. */
export const next = (p) => { const i = RUNGS.findIndex((_, k) => !p.won[k]); return i < 0 ? RUNGS.length : i; };
export function record(p, rung, result, moves) { p.tries[rung] = (p.tries[rung] ?? 0) + 1; if (result === 'win') { const w = p.won[rung]; p.won[rung] = Math.min(w || 1e9, moves); return !w; } return false; }
