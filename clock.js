// Шахматные часы: чистый счёт, без экрана. g.clk — сколько осталось у каждого на момент g.at, g.tc — «секунды+добавка».
export const CONTROLS = { '': 'No clock', '60+0': '1 min', '180+2': '3 min + 2 sec', '300+0': '5 min', '600+0': '10 min', '900+10': '15 min + 10 sec' };
const parse = (tc) => tc.split('+').map((x) => x * 1000);
export const setup = (g, tc) => { if (!tc) return; const [b] = parse(tc); Object.assign(g, { tc, clk: { w: b, b }, at: null, clks: [] }); };
export const inc = (g) => parse(g.tc)[1];
/** Часы идут после первого хода каждой стороны. */
export const running = (g) => !!g?.tc && !g.result && g.moves.length >= 2 && g.at != null;
export const left = (g, col, turn, now = Date.now()) => Math.max(0, g.clk[col] - (running(g) && col === turn ? now - g.at : 0));
/** Сторона col сделала ход. false — время уже вышло. Звать до того, как ход попал в g.moves. */
export function punch(g, col, now = Date.now()) { if (!g.tc) return true; const l = left(g, col, col, now); if (running(g) && l <= 0) return false; g.clk[col] = l + (g.moves.length >= 2 ? inc(g) : 0); g.at = now; g.clks.push(g.clk[col]); return true; }
/** Сохранить остаток: страница закрывается или, наоборот, открылась снова. Пока сайт закрыт, время не идёт. */
export function freeze(g, turn, now = Date.now()) { if (running(g)) g.clk[turn] = left(g, turn, turn, now); if (g?.at != null) g.at = now; }
export const face = (ms) => { const s = Math.floor(ms / 1000), m = Math.floor(s / 60), r = String(s % 60).padStart(2, '0'); return ms < 20000 ? `0:${r}.${Math.floor(ms / 100) % 10}` : m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${r}` : `${m}:${r}`; };
export const pgnClock = (ms) => { const s = ms / 1000, h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return `[%clk ${h}:${String(m).padStart(2, '0')}:${(s % 60).toFixed(1).padStart(4, '0')}]`; };
