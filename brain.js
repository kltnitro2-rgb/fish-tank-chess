// Поток, в котором живёт всё, что на ноутбуке делал сервер: боты, анализ, партии с chess.com. Доска его не ждёт.
import { Engine } from './engine.js'; import { STYLES, botMove } from './bots.js'; import { analyzeGame, evalPosition, judgeMove } from './analysis.js';
import { Chess } from './chess.js'; import { problem, normalize as cleanFen } from './position.js'; import { loaded } from './names.js'; import * as maia from './maia.js';
const engine = new Engine(), UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/, live = new Map(), time = (v, def) => Math.max(50, Math.min(120000, +v || def));
function game(b) {
  if (typeof b.startFen !== 'string' || /[\r\n]/.test(b.startFen) || !Array.isArray(b.moves) || !b.moves.every((m) => UCI.test(m))) throw new Error('Invalid game data');
  const startFen = cleanFen(b.startFen), bad = problem(startFen, Chess); if (bad) throw new Error(bad); return { startFen, moves: b.moves };
}
async function chesscom(path, signal) {
  let r; try { r = await fetch('https://api.chess.com/pub/' + path, { signal: signal }); } catch (e) { if (signal.aborted) throw e; throw new Error('Could not reach chess.com. Check your internet connection.'); }
  if (r.status === 404) throw new Error('Player not found on chess.com'); if (!r.ok) throw new Error('chess.com returned an error ' + r.status); return r.json();
}
async function api(path, q, b, signal, line) {
  if (path === '/api/info') { engine.start().catch(() => {}); return { build: 1, page: 0, engine: 'Stockfish 19 Lite', styles: STYLES, maia: { ok: await maia.have(), size: maia.size }, elo: await (await fetch('./elo.json')).json().catch(() => null) }; }
  if (path === '/api/chesscom') {
    const user = (q.user || '').trim().toLowerCase(), month = q.month; if (!/^[\w-]{1,50}$/.test(user)) throw new Error('Check the username: letters, digits, _ and - only'); if (month && !/^\d{4}\/\d\d$/.test(month)) throw new Error('Invalid month');
    const months = (await chesscom(`player/${user}/games/archives`, signal)).archives.map((a) => a.slice(-7)).reverse(), m = month || months[0], games = m ? (await chesscom(`player/${user}/games/${m}`, signal)).games : [];
    return { months, month: m, games: games.filter((g) => g.rules === 'chess' && g.pgn).reverse().map((g) => ({ url: g.url, pgn: g.pgn, time: g.end_time, cls: g.time_class,
      white: { name: g.white.username, rating: g.white.rating, result: g.white.result }, black: { name: g.black.username, rating: g.black.rating, result: g.black.result } })) };
  }
  if (path === '/api/maia/get') return void await maia.get(signal, line);
  if (path === '/api/maia/drop') { await maia.drop(); return { ok: true }; }
  await loaded;
  if (path === '/api/move') {
    if (!STYLES[b.engine]?.includes(b.style)) throw new Error('No such engine or style');
    if (b.engine === 'human' && !await maia.have()) throw new Error('Download Maia first');
    return botMove(engine, { ...game(b), engine: b.engine, style: b.style, elo: Math.max(600, Math.min(2600, +b.elo || 1500)), movetime: time(b.movetime, 3000), instant: !!b.instant, pace: Math.max(0, Math.min(120000, +b.pace || 0)), clock: Number.isFinite(b.clock?.left) ? { left: Math.max(0, b.clock.left), inc: Math.max(0, +b.clock.inc || 0) } : null, signal });
  }
  if (path === '/api/analyze') return void await analyzeGame(engine, String(b.pgn || ''), time(b.movetime, 700), signal, line);
  const o = { ...game(b), movetime: time(b.movetime, 2000), signal, priority: true, onInfo: line };
  if (path === '/api/eval') return void line(await evalPosition(engine, o));
  if (path === '/api/judge') return void await judgeMove(engine, { ...o, quick: time(b.quick, 700), before: b.before, prevLoss: +b.prevLoss || 0, prevBook: typeof b.prevBook === 'boolean' ? b.prevBook : undefined }, line);
  throw new Error('Not found');
}
onmessage = async ({ data: { id, abort, path, q, b } }) => {
  if (abort) return live.get(id)?.abort(); const ac = new AbortController(), say = (t, v) => ac.signal.aborted || postMessage({ id, t, v }); live.set(id, ac);
  try { const r = await api(path, q, b, ac.signal, (v) => say('line', v)); r === undefined ? say('done') : say('json', r); } catch (e) { say('fail', e.message); } finally { live.delete(id); }
};
