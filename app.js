import { Chess } from './chess.js';
import { call } from './api.js';
import * as pack from './pack.js';
import { Board, icon } from './board.js';
import { patch, memo, still, calm } from './motion.js';
import { readFen, writeFen, applyPre, preMoves } from './premove.js';
import { parse, normalize, problem } from './position.js';
import * as sfx from './sound.js';
import { sky } from './sky.js';
import * as clock from './clock.js';
import * as lad from './ladder.js';
import { Online, TIMES as FAST, clean } from './online.js';
import { trainer } from './trainer.js';
import { planner } from './planner.js';
import { gameStats, grade } from './stats.js';
const $ = (s, r = document) => r.querySelector(s), panel = $('#panel');
const view = (key, html) => (document.documentElement.dataset.view = /^game\d/.test(key) ? 'game' : /^(planrep|course|drill)/.exec(key)?.[0] ?? key, 0) || patch(panel, `<div class="view" data-key="${key}">${html}</div>`);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const START = new Chess().fen(), mv = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
// Все позиции партии по порядку: перемотка берёт готовую, а не переигрывает ходы.
const fensOf = (start, ucis) => { const c = new Chess(start); return [c.fen(), ...ucis.map((u) => { c.move(mv(u)); return c.fen(); })]; };
const store = { get: (k, d) => { try { return JSON.parse(localStorage[k]) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage[k] = JSON.stringify(v); } catch {} } };
let toastT; const toast = (t, good, ms = good ? 2500 : 6000) => { const e = $('#toast'); e.textContent = t; e.classList.toggle('good', !!good); e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), ms); };
const post = (url, b, signal) => call(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b), signal });
async function getJson(r) { const j = await r.json(); if (!r.ok) throw new Error(j.error); return j; }
async function stream(url, b, signal, on) {
  const r = await post(url, b, signal); if (!r.ok) throw new Error((await r.json()).error);
  const rd = r.body.pipeThrough(new TextDecoderStream()).getReader(); let buf = '';
  for (;;) { const { value, done } = await rd.read(); if (done) break; buf += value; const ls = buf.split('\n'); buf = ls.pop(); for (const l of ls) if (l) { const o = JSON.parse(l); if (o.type === 'error') throw new Error(o.error); if (signal.aborted) return; on(o); } }
}
const svg = (d, x = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.800" stroke-linecap="round" stroke-linejoin="round" ${x}>${d}</svg>`;
const I = { flag: svg('<path d="M6 21V4h12l-3 4.500 3 4.500H6" stroke-width="2.400"/>'), fish: svg('<path d="M2.500 12C5 7.500 8.500 6 12 6c3 0 5.200 1.600 7 4l2.700-2.600v9.200L19 14c-1.800 2.400-4 4-7 4-3.500 0-7-1.500-9.500-6z" fill="currentColor" stroke-width="1"/><circle cx="8" cy="11" r="1.300" fill="#262522" stroke="none"/>'), duo: svg('<circle cx="8.500" cy="8" r="3.300" fill="currentColor" stroke="none"/><path d="M2 19c0-4 3-6 6.500-6s6.500 2 6.500 6z" fill="currentColor" stroke="none"/><circle cx="17" cy="8.500" r="2.700" fill="currentColor" stroke="none"/><path d="M16.800 19h5.200c0-3.400-2-5.200-5-5.200" fill="currentColor" stroke="none"/>'), hand: svg('<path d="M7 9h10M7 15h10"/>'), man: svg('<circle cx="12" cy="8" r="4.600" fill="currentColor" stroke="none"/><path d="M3.500 21c.5-5 3.700-7 8.500-7s8 2 8.500 7z" fill="currentColor" stroke="none"/>'), bolt: '<svg class="bolt" viewBox="0 0 24 24"><path d="M14 1.500L4.500 13.500H11L9.500 22.500 19.500 10H13z" fill="#f0b429"/><path d="M14 1.500L4.500 13.500H11z" fill="#ffd56b"/></svg>', down: svg('<path d="M6 9l6 6 6-6" stroke-width="3"/>'), first: svg('<path d="M5 5v14M18 5l-8 7 8 7"/>'), prev: svg('<path d="M15 5l-8 7 8 7"/>'), next: svg('<path d="M9 5l8 7-8 7"/>'), last: svg('<path d="M19 5v14M6 5l8 7-8 7"/>'), play: svg('<path d="M7 4.500l13 7.500-13 7.500z" fill="currentColor"/>'), pause: svg('<path d="M8 5v14M16 5v14"/>'), back: svg('<path d="M20 12H4M11 5l-7 7 7 7"/>'), flip: svg('<path d="M7 20V5M3 9l4-4 4 4M17 4v15M13 15l4 4 4-4"/>'), go: svg('<path d="M4 12h16M13 5l7 7-7 7"/>', 'style="width:20px"'), bulb: svg('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 10.900V15h7v-1.100A6 6 0 0 0 12 3z" stroke-width="2.200"/>'), star: svg('<path d="M12 3l2.700 5.700 6.300.8-4.600 4.300 1.200 6.200L12 17l-5.600 3 1.200-6.200L3 9.500l6.300-.8z" fill="currentColor" stroke-width="1"/>'),
  tick: svg('<circle cx="12" cy="12" r="9" stroke-width="2.200"/><path d="M12 7v5l3 2" stroke-width="2.200"/>', 'class="bolt"'), cup: svg('<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H3.500q0 4.500 4 5M17 6h3.500q0 4.500-4 5M12 14v4M8 20h8" stroke-width="2.200"/>'), ok: svg('<path d="M5 12.500l4.500 4.500L19 7.500"/>'), lock: svg('<rect x="5.500" y="11" width="13" height="9" rx="2" fill="currentColor" stroke-width="1.500"/><path d="M8.500 11V8a3.500 3.500 0 0 1 7 0v3" stroke-width="2.200"/>'),
  clock: svg('<circle cx="12" cy="12" r="9" stroke-width="2.200"/><path d="M12 7v5l3 2" stroke-width="2.200"/>'), snd: (on) => svg('<path d="M4 9.500v5h3.500L12 19V5L7.500 9.500z" fill="currentColor" stroke-width="1.500"/>' + (on ? '<path d="M15.500 9q2 3 0 6M18.500 6.500q4 5.500 0 11" stroke-width="2"/>' : '<path d="M16 9.500l5 5m0-5l-5 5" stroke-width="2"/>')), wave: svg('<path d="M3 8h11M3 12h16M3 16h9" stroke-width="2.400"/>'), bars: svg('<path d="M7 20V9M12 20V4M17 20v-7"/>'),
  gear: svg('<path d="M12 2.500l1.200 2.900 2.500 1 2.900-1.200 1.700 2.900-1.900 2.400v3l1.900 2.400-1.700 2.900-2.900-1.200-2.500 1L12 21.500l-1.200-2.900-2.500-1-2.900 1.200-1.700-2.900 1.900-2.400v-3L3.700 8.100l1.700-2.900 2.900 1.200 2.500-1z" fill="currentColor" stroke-width="1"/><circle cx="12" cy="12" r="3.300" fill="#2a2731" stroke="none"/>'), share: svg('<path d="M17 5.500L7 12l10 6.500" stroke-width="2.200"/><g fill="currentColor"><circle cx="17.500" cy="5" r="2"/><circle cx="6.500" cy="12" r="2"/><circle cx="17.500" cy="19" r="2"/></g>'), plus: svg('<path d="M12 4v16M4 12h16" stroke-width="3.500"/>'), copy: svg('<rect x="9" y="9" width="11" height="11" rx="2" fill="currentColor"/><path d="M5.500 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v.5" stroke-width="2.200"/>'), erase: svg('<path d="M13.500 4.500l6 6-8.500 9H7.500l-4-4z" fill="currentColor" stroke-width="1.500"/><path d="M12 20h8" stroke-width="2.200"/>'), x: svg('<path d="M5 5l14 14M19 5L5 19" stroke-width="3.200"/>'), list: svg('<path d="M8.500 6H20M8.500 12H20M8.500 18H20M4 6h.01M4 12h.01M4 18h.01"/>'), rev: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#fff"/><path d="M12 5.200l2.100 4.400 4.800.6-3.500 3.300.9 4.800-4.300-2.300-4.300 2.300.9-4.800-3.500-3.300 4.800-.6z" fill="#5f9a46"/></svg>' };

const sty2 = (s) => ['normal', 'alien', 'brilliant', 'teacher'].includes(s) ? s : ['solid', 'fortress', 'human'].includes(s) || !s ? 'normal' : 'alien'; // прежние стили Maia: ближайший из нынешних
const low = (s) => s.engine === 'human' && s.human === 'teacher' ? 1800 : 600, rate = (s) => Math.max(low(s), s.elo); // учитель начинается с 1800
const settings = { engine: 'stockfish', sf: 'max', human: 'normal', elo: 1500, color: 'w', time: 3000, evalbar: false, sound: true, vol: 90, motion: true, speed: 700, user: '', tc: '', ...store.get('settings', {}) };
if (!(settings.tc in clock.CONTROLS)) settings.tc = '';
settings.cats = { moves: true, events: true, ...settings.cats }; // какие звуки включены
const mix = () => sfx.setup({ on: settings.sound, vol: settings.vol, cats: settings.cats }); mix();
// Звук сделанного хода: звучит, когда фигура касается доски. У хода соперника, то есть верхней стороны, звук свой.
const knock = (m, o = {}) => sfx.move(m, { wait: board.impact, mine: m.color === (board.flipped ? 'b' : 'w'), ...o });
// У анализа и Best Move свой выбор движка: он не меняет соперника в игре.
settings.an = { engine: 'stockfish', sf: 'max', human: 'normal', elo: 1500, arrows: 1, lines: true, badges: true, full: true, ...settings.an };
settings.best = { engine: 'stockfish', sf: 'max', human: 'normal', elo: 1500, time: 3000, pace: 0, ...settings.best };
for (const s of [settings, settings.an, settings.best]) { s.human = sty2(s.human); if (s.sf === 'sac') s.sf = 'brilliant'; }
const TIMES = { 500: '0.5 sec', 1000: '1 sec', 3000: '3 sec', 5000: '5 sec', 10000: '10 sec', 30000: '30 sec' };
for (const s of [settings, settings.best]) if (!TIMES[s.time]) s.time = 3000;
const save = () => store.set('settings', settings);
let info = { styles: {}, elo: null }, tab = 'play';

const STY = { max: ['Stockfish', 'Pure strength, no limits'], brilliant: ['Brilliant Fish', 'Hunts for brilliant moves'], fortress: ['Fortress Fish', 'Defends, avoids trades and strikes when you slip'],
  normal: ['Normal', 'Plays like a real person of this rating'], alien: ['Alien', 'Knows its wild openings by heart, then sacrifices and attacks'], mbrilliant: ['Brilliant', 'Sets up sacrifices that really work'], teacher: ['Teacher', 'Plays every opening by the book, then like a real person. From 1800'] };
const sk = (s, hu) => hu && STY['m' + s] ? 'm' + s : s; // у Maia свой Brilliant: другое имя и другая картинка
const oldAv = (n) => { if (n === 'Sacrifice Fish') return 'brilliant'; if (/^Maia · Fortress$/.test(n ?? '')) return 'normal'; const m = /^(?:Maia|Human) · (.*)$/.exec(n ?? ''); return m && (Object.keys(STY).findLast((s) => STY[s][0] === m[1]) ?? 'alien'); }; // партии с прежними стилями
const sfElo = (style, time) => info.elo?.[style]?.[time];
const live = (g) => g?.engine === 'friend';
const opp = (g) => live(g) ? { name: g.name, av: 'you', friend: true } : g.rung != null && lad.RUNGS[g.rung] ? { name: lad.RUNGS[g.rung].name, elo: g.engine === 'human' ? g.elo : sfElo(g.style, g.time), av: STY[g.style] ? sk(g.style, g.engine === 'human') : 'max', human: g.engine === 'human' } : g.engine === 'human' ? { name: 'Maia · ' + STY[sk(g.style, true)][0], elo: g.elo, av: sk(g.style, true), human: true } : { name: STY[g.style]?.[0] ?? 'Stockfish', elo: sfElo(g.style, g.time), av: STY[g.style] ? g.style : 'max' };
const RU = { 'Обычный': 'Normal', 'Атакующий': 'Aggressive', 'Осторожный': 'Solid', 'Рисковый': 'Risky', 'Ты сдался': 'You resigned', 'Мат': 'Checkmate', 'Stalemate': 'Stalemate', 'Троекратное повторение': 'Threefold repetition', 'Недостаточно материала': 'Insufficient material', 'Правило 50 ходов': '50-move rule' }; // партии, сыгранные до перевода сайта
const fix = (g) => { if (g) { delete g.info; g.why = RU[g.why] ?? g.why; } if (g && !g.engine) { g.engine = 'stockfish'; g.style = g.bot === 'sac' ? 'sac' : 'max'; } if (g?.engine === 'human') g.style = sty2(g.style); else if (g?.style === 'sac') g.style = 'brilliant'; return g; }; // партии из старой версии

const evTxt = (e) => !e ? '' : e.over ? (e.winner ? (e.winner === 'w' ? '1-0' : '0-1') : '½') : e.mate != null ? (e.mate < 0 ? '-' : '+') + 'M' + Math.abs(e.mate) : (e.cp >= 0 ? '+' : '-') + (Math.abs(e.cp) / 100).toFixed(2);
function evalbar(e, show = true) {
  const el = $('#evalbar'), w = e ? e.mate != null && !e.over ? (e.mate > 0 ? 100 : 0) : e.win : 50;
  el.className = 'evalbar' + (show ? '' : ' off') + (board.flipped ? ' flip' : '') + (w < 50 ? ' neg' : '');
  const share = (e?.over || e?.mate != null ? w : Math.max(4, Math.min(96, w))) / 100; $('i', el).style.cssText = `--ev:${share};transform:scaleY(${share})`; $('span', el).textContent = !e ? '' : e.over ? evTxt(e) : e.mate != null ? 'M' + Math.abs(e.mate) : (Math.abs(e.cp) / 100).toFixed(1);
}
const cur = () => ({ play, analysis: an, best: bm, train: pl.lib ? tr : pl })[tab];
const board = new Board($('#board'), { legal: (s) => cur().legal(s), onMove: (u, dragged) => cur().userMove(u, dragged), onCancel: () => tab === 'play' && play.dropPre(), onTap: (s) => tab === 'best' && bm.tap(s), onOut: (s) => tab === 'best' && bm.out(s) });
const checkSq = (c) => c.inCheck() ? c.findPiece({ type: 'k', color: c.turn() })[0] : null;
const kingSq = (c, col) => c.findPiece({ type: 'k', color: col })[0];
const endBadges = (c, winner, label) => !winner ? ['w', 'b'].map((k) => ({ sq: kingSq(c, k), cls: 'draw' })) : [{ sq: kingSq(c, winner), cls: 'win', label: label && 'Victory' }, { sq: kingSq(c, winner === 'w' ? 'b' : 'w'), cls: 'mate', label: label && (c.isCheckmate() ? 'Checkmate' : 'Resigned') }];
function captured(fen, startFen, color) {
  const n = (f) => { const o = {}; for (const ch of f.split(' ')[0]) if (/[a-z]/i.test(ch)) o[ch] = (o[ch] || 0) + 1; return o; };
  const a = n(startFen), b = n(fen), V = { p: 1, n: 3, b: 3, r: 5, q: 9 }, k = (p, c) => c === 'w' ? p.toUpperCase() : p, o = color === 'w' ? 'b' : 'w';
  let h = '', d = 0; for (const p of 'pbnrq') { const l = (a[k(p, o)] || 0) - (b[k(p, o)] || 0); if (l > 0) h += `<span data-key="${p}">${`<img src="./pieces/${o === 'b' ? 'o' : o}${p.toUpperCase()}.svg" alt="">`.repeat(l)}</span>`; d += V[p] * ((b[k(p, color)] || 0) - (b[k(p, o)] || 0)); }
  return `<span class="cap">${h}${d > 0 ? `<em>+${d}</em>` : ''}</span>`;
}
const GL = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞' }, GLB = { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘' };
const fig = (san, w = true) => { const g = (w ? GL : GLB)[san[0]]; return g ? `<span class="fg">${g}\uFE0E</span>${esc(san.slice(1))}` : esc(san); };
const SHOW = ['brilliant', 'great', 'inaccuracy', 'miss', 'mistake', 'blunder'];
const pairs = (sans, now, start, cls = () => null, side) => { const off = start.split(' ')[1] === 'b' ? 1 : 0, n0 = +start.split(' ')[5] || 1; let h = '';
  if (off && sans.length) h += `<span class="n">${n0}.</span><span></span>`;
  sans.forEach((s, i) => { const k = cls(i); if ((i + off) % 2 === 0) h += `<span class="n">${n0 + (i + off >> 1)}.</span>`; h += `<button data-ply="${i + 1}" class="" ${k ? `style="color:var(--${k})"` : ''}>${k ? icon(k) : ''}${fig(s, (i + off) % 2 === 0)}</button>`; if (side && i === Math.min(sans.length - 1, side.at + ((side.at + off) % 2 ? 0 : 1))) h += ((i + off) % 2 ? '' : '<span></span>') + side.html; }); return `<div class="moves" data-memo="${memo(h)}" data-now="${now}"></div>`; };
let rv = 0; const reveal = () => { rv ||= requestAnimationFrame(() => { rv = 0; show(); }); }; // раз в кадр: иначе браузер лишний раз пересчитывает страницу
const show = () => { const e = $('.moves .on'), s = e?.closest('.scroll'); if (!e) return void $('.moves')?.closest('.scroll').scrollTo({ left: 0 }); const a = e.getBoundingClientRect(), b = s.getBoundingClientRect(); if (getComputedStyle(e.closest('.moves')).display === 'flex') return s.scrollTo({ left: s.scrollLeft + a.left - b.left - (b.width - a.width) / 2, behavior: still() ? 'auto' : 'smooth' }); if (a.top < b.top || a.bottom > b.bottom) s.scrollTo({ top: s.scrollTop + a.top - b.top - b.height / 2, behavior: still() ? 'auto' : 'smooth' }); };
const NAV = (mid = '') => `<div class="nav"><button class="btn" data-nav="first" aria-label="First move">${I.first}</button><button class="btn" data-nav="prev" aria-label="Previous move">${I.prev}</button>${mid}<button class="btn" data-nav="next" aria-label="Next move">${I.next}</button><button class="btn" data-nav="last" aria-label="Last move">${I.last}</button></div>`;
const FLIP = `<button class="r" data-act="flip" aria-label="Flip board">${I.flip}</button>`;

// ───────── ОБЩИЕ ЧАСТИ ─────────
// Выбор движка один и тот же в игре, анализе и Best Move: s — свои настройки места, at — где их искать при клике.
const tabs = (s, at, page) => `<div class="tabs">${[['stockfish', I.fish, 'Stockfish'], ['human', I.man, 'Maia']].map(([v, i, t]) => `<button class="${s.engine === v && (!page || page === 'new') ? 'on' : ''}" data-set="engine" data-in="${at}" data-v="${v}">${i}${t}</button>`).join('')}${page ? `<button class="${page === 'friend' ? 'on' : ''}" data-act="friend">${I.duo}Friend</button><button class="${page === 'ladder' ? 'on' : ''}" data-act="ladder">${I.cup}Ladder</button><button class="${page === 'games' ? 'on' : ''}" data-act="games">${I.list}Games</button>` : ''}</div>`;
// Часы у Maia в игре; в Best Move — сколько она думает над ответом.
const pickTime = (s, at) => { const [id, now, map] = at === 'best' ? ['pace', s.pace, { 0: 'Instant', ...TIMES }] : ['tc', s.tc, clock.CONTROLS]; return `<label class="big pick" style="margin-top:8px">${I.tick}<select id="${id}" data-in="${at}" aria-label="${id === 'tc' ? 'Clock' : 'Time per move'}">${Object.entries(map).map(([v, t]) => `<option value="${v}" ${String(now) === v ? 'selected' : ''}>${t}${id === 'pace' && v !== '0' ? ' per move' : ''}</option>`).join('')}</select>${I.down}</label>${id === 'pace' ? '<p class="about" style="margin:8px 0 4px">Maia\'s strength comes from its rating. Time only sets how long it takes to answer.</p>' : ''}`; };
const strength = (s, at, time = true) => s.engine === 'human' ? `<div class="big eloRow"><span>Rating</span><input type="range" id="elo" data-in="${at}" min="${low(s)}" max="2600" step="50" value="${rate(s)}" aria-label="Rating"><output>${rate(s)}</output></div>${time ? pickTime(s, at) : ''}`
  : time ? `<label class="big pick">${I.bolt}<select id="time" data-in="${at}" aria-label="Time per move">${Object.entries(TIMES).map(([v, t]) => `<option value="${v}" ${s.time === +v ? 'selected' : ''}>${t} per move</option>`).join('')}</select>${I.down}</label>` : '';
const modeOf = (s) => ({ engine: s.engine, style: s.engine === 'human' ? s.human : s.sf, elo: rate(s), time: s.time, ...(s.engine === 'human' && s.pace ? { pace: s.pace } : {}) });
const styles = (s, at, mini) => { const hu = s.engine === 'human', key = hu ? 'human' : 'sf', now = modeOf(s).style;
  return `<div class="stys${mini ? ' mini' : ''}">${(info.styles[s.engine] ?? []).map((v) => { const k = sk(v, hu), e = hu || mini ? null : sfElo(v, s.time); return `<button class="big sty ${s[key] === v ? 'on' : ''}" data-set="${key}" data-in="${at}" data-v="${v}" title="${STY[k][1]}"><img src="./avatars/${k}.svg" alt=""><span>${STY[k][0]}</span>${e ? `<em>${e}</em>` : ''}</button>`; }).join('')}</div><p class="about">${STY[sk(now, hu)]?.[1] ?? ''}</p>`; };
// На сайте Maia скачивается по желанию; на ноутбуке она уже есть, и info.maia пуст.
const maia = { ctl: null, got: 0, get off() { return !!info.maia && !info.maia.ok; }, mb: (n) => Math.round(n / 1e6),
  card(why = 'Four bots that make human moves at any rating from 600 to 2600.') { const m = info.maia, p = this.got / m.size * 100; return `<div class="getm" data-key="getm"><div class="duo">${info.styles.human.map((v) => sk(v, true)).map((k) => `<figure><img src="./avatars/${k}.svg" alt=""><figcaption>${STY[k][0]}</figcaption></figure>`).join('')}</div><p>${why}</p>${this.ctl ? `<i class="pbar wide"><i id="mbar" style="width:${p}%"></i></i><small id="mtxt">${this.mb(this.got)} of ${this.mb(m.size)} MB</small><button class="btn" data-act="maiastop">Cancel</button>` : `<button class="go" data-act="maiaget">Download Maia</button><small>${this.mb(m.size)} MB, once. After that it works offline.</small>`}</div>`; },
  async get() { if (this.ctl) return; const ctl = this.ctl = new AbortController(); this.got = 0; cur().render(); try { let bad = null; await stream('/api/maia/get', {}, ctl.signal, (o) => { if (o.error) bad = o.error; if (o.got == null) return; this.got = o.got; const b = $('#mbar'); if (b) { b.style.width = o.got / info.maia.size * 100 + '%'; $('#mtxt').textContent = `${this.mb(o.got)} of ${this.mb(info.maia.size)} MB`; } }); if (bad) throw new Error(bad); info.maia.ok = true; toast('Maia is ready', true); } catch (e) { if (!ctl.signal.aborted) toast(e.message); } this.ctl = null; label(); cur().render(); if (tab === 'play') play.think(); },
  async drop() { if (!confirm('Remove Maia from this device? You can download it again later.')) return; try { await getJson(await post('/api/maia/drop', {})); info.maia.ok = false; toast('Maia removed', true); } catch (e) { toast(e.message); } label(); cur().render(); } };
const label = () => { $('#engine').textContent = info.engine + (maia.off ? '' : ' and Maia-3'); };

// ───────── ИСТОРИЯ ПАРТИЙ С БОТАМИ ─────────
const past = {
  // Всё, что старый сайт записал по-русски, переводится при первом же чтении, в каком бы виде запись ни была.
  all() { const l = store.get('history', []); if (this.clean) return l; this.clean = true; let raw = JSON.stringify(l); if (!/[а-яё]/i.test(raw)) return l;
    for (const [a, b] of [['Партия против бота', 'Game vs bot'], ...Object.entries(RU)]) raw = raw.replaceAll(a, b); raw = raw.replaceAll('\\"Ты\\"', '\\"You\\"'); const n = JSON.parse(raw); store.set('history', n); return n; },
  // Старые записи: только текст PGN и имя по-русски. Один раз приводим к новому виду.
  migrate() { const l = this.all(); if (!l.some((h) => !h.id)) return; const seen = new Set();
    for (const h of l) { h.id ??= String(h.date); while (seen.has(h.id)) h.id += '_'; seen.add(h.id); if (h.av) continue;
      const [, n, e] = (h.name ?? 'Bot').match(/^(.*?)(?: \((\d+)\))?$/), k = n.split(' · '); h.name = k.length > 1 ? k[0] + ' · ' + (RU[k[1]] ?? k[1]) : n; h.elo ??= e && +e;
      h.av = Object.keys(STY).find((s) => h.name === STY[s][0]) ?? oldAv(h.name) ?? 'max'; h.engine = /^(Maia|Human) ·/.test(h.name) ? 'human' : 'stockfish'; h.color = /\[Black "You"\]/.test(h.pgn) ? 'b' : 'w'; }
    store.set('history', l); },
  add(h) { store.set('history', [h, ...this.all().filter((x) => x.id !== h.id)].slice(0, 500)); },
  scored(id, acc) { const l = this.all(), h = l.find((x) => x.id === id); if (h) { h.acc = acc; store.set('history', l); } },
  list(n) { const l = this.all(), day = (t) => new Date(t).toLocaleDateString('en', { month: 'short', day: 'numeric', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
    if (!l.length) return '<div class="hh"><b>Game History</b><span class="cnt">0</span></div><p class="status">Finished games will show up here.</p>';
    return `<div class="hh"><b>Game History</b><span class="cnt">${l.length}</span><em>Accuracy</em></div>${l.slice(0, n).map((h) => { const a = h.acc?.[h.color], sq = { win: '+', loss: '−', draw: '=' }[h.r];
      return `<button class="h" data-hist="${esc(h.id)}" title="Review this game"><span class="en ${h.engine === 'human' ? 'm' : ''}">${h.engine === 'friend' ? I.duo : h.engine === 'human' ? I.man : I.bolt}</span><img src="./avatars/${STY[h.av] || h.av === 'you' ? h.av : oldAv(h.name) ?? 'max'}.svg" alt=""><span class="nm"><b>${esc(h.name)}</b> ${h.elo ? `(${esc(h.elo)})` : ''}<small>${h.n} moves, ${day(h.date)}</small></span><i class="pm ${h.r}">${sq}</i>${a != null ? `<span class="acc">${a.toFixed(1)}</span>` : `<span class="rv">${I.rev}</span>`}</button>`; }).join('')}${l.length > n ? '<div class="pad" style="padding-top:12px"><button class="btn" style="width:100%" data-act="allgames">Show all games</button></div>' : ''}<div style="height:14px"></div>`; },
  open(id) { const h = this.all().find((x) => x.id === id); if (!h) return; setTab('analysis'); an.run(h.pgn, h.id); },
};
past.migrate();

// ───────── ИГРА ─────────
const play = {
  g: fix(store.get('game', null)), view: null, ctl: null, page: 'new', thinking: false, hint: null, fresh: false, pre: [], broken: false,
  chess(n = this.g.moves.length) { const c = new Chess(this.g.startFen); for (const u of this.g.moves.slice(0, n)) c.move(mv(u)); return c; },
  get live() { return this.g && this.view == null; },
  // Текущая позиция партии живёт в кэше и растёт вместе с ней: переигрывать всю партию на каждый ход и движение мыши дорого.
  key() { return this.g.startFen + this.g.moves.join(); },
  get now() { const k = this.key(); if (this.nowKey !== k) { this.nowKey = k; this.nowPos = this.chess(); this.nowSans = this.nowPos.history(); this.fens = fensOf(this.g.startFen, this.g.moves); this.nowLegal = {}; } return this.nowPos; },
  // Доска с уже поставленными премувами. Это только картинка: настоящая партия лежит в g.moves.
  get ahead() { return this.pre.reduce(applyPre, readFen(this.now.fen())); },
  // Премув, а не ход: очередь соперника. Пока очередь премувов не разобрана, считаем так же, иначе начатый жест оборвётся на полпути.
  get early() { return this.now.turn() !== this.g.color || this.pre.length > 0; },
  legal(s) {
    if (!this.live || this.g.result || this.lack) return []; const c = this.now;
    if (!this.early) return this.nowLegal[s] ??= c.moves({ square: s, verbose: true });
    if (this.broken) return []; const m = this.ahead; return m.get(s)?.[0] === this.g.color ? preMoves(m, c.fen().split(' ')[2], this.pre, s) : [];
  },
  get lack() { return maia.off && this.g?.engine === 'human' && !this.g.result; },
  dropPre() { if (!this.pre.length) return false; this.pre = []; this.render(); return true; },
  // Соперник сходил: первый премув из очереди играется сразу, если он законен; иначе вся очередь снимается.
  firePre() {
    if (!this.pre.length || this.g.result) { if (this.pre.length) { this.pre = []; this.render(); } return; }
    const u = this.pre.shift(); if (!this.now.moves({ square: u.slice(0, 2), verbose: true }).some((m) => m.lan === u)) { this.pre = []; return this.render(); }
    this.apply(u, true, 90); this.think();
  },
  stop() { this.ctl?.abort(); this.ctl = null; this.thinking = this.broken = false; this.pre = []; },
  start(rung = null, flip = null) { net.cancel(); this.stop(); this.page = 'new'; if (maia.off && (rung != null ? lad.RUNGS[rung] : settings).engine === 'human') { settings.engine = 'human'; save(); this.g = this.view = null; this.keep(); return this.render(); } const col = flip ?? (settings.color === 'r' ? 'wb'[Math.random() * 2 | 0] : settings.color), human = settings.engine === 'human';
    this.g = { engine: settings.engine, style: human ? settings.human : settings.sf, elo: rate(settings), color: col, time: settings.time, startFen: START, moves: [], eval: null, result: null, date: Date.now() };
    if (rung != null) { const { engine, style, elo, time } = lad.RUNGS[rung]; Object.assign(this.g, { engine, style, elo, time, rung }); } else if (human) clock.setup(this.g, settings.tc);
    this.unlocked = null;     this.view = this.hint = null; board.flip(col === 'b'); this.keep(); this.render(); sfx.cut(); sfx.play('start'); this.think(); },
  keep() { store.set('game', this.g); },
  userMove(u) {
    if (!this.live || this.g.result) return this.render();
    if (this.early) { if (!this.broken) { this.pre.push(u); sfx.play('premove'); } return this.render(); }
    if (!this.now.moves({ square: u.slice(0, 2), verbose: true }).some((m) => m.lan === u)) return this.render();
    this.apply(u, true); this.think();
  },
  apply(u, mine, wait = 0, left = null) { const c = this.now; if (left != null) { const g = this.g; g.clk[c.turn()] = left; g.at = Date.now(); g.clks.push(left); } else if (!clock.punch(this.g, c.turn())) return this.flag(c.turn()); const m = c.move(mv(u)); this.g.moves.push(m.lan); this.nowKey = this.key(); this.nowSans.push(m.san); this.fens.push(c.fen()); this.nowLegal = {}; this.hint = null; this.view = null; this.finish(c); this.keep(); this.render(); if (tab !== 'play') return; board.fx(m); knock(m, { mine, end: !!this.g.result, wait: wait + board.impact }); },
  // Время вышло. Одинокий король выиграть не может, тогда ничья.
  flag(col) { const g = this.g, w = col === 'w' ? 'b' : 'w', lone = this.now.board().flat().filter((p) => p?.color === w).length < 2; this.stop(); g.clk[col] = 0; g.at = null; board.closePromo(); board.cancel(); this.end(lone ? 'draw' : col === g.color ? 'loss' : 'win', lone ? 'Time ran out, but there is nothing left to win with' : col === g.color ? 'Your time ran out' : `${live(g) ? g.name : 'The bot'} ran out of time`); if (live(g)) { g.over = { w: lone ? null : w, c: 'time' }; duel.push(); } this.keep(); this.render(); if (tab === 'play') { sfx.cut(); sfx.play('end'); } },
  tick() { const g = this.g; if (!clock.running(g)) return; const t = this.now.turn(), l = clock.left(g, t, t); if (l <= 0 && (!live(g) || t === g.color || Date.now() - g.at - g.clk[t] > 6000)) return this.flag(t); if (tab !== 'play') return; const e = $(`[data-clk="${t}"]`); if (!e) return; const s = $('span', e), f = clock.face(l); if (s.textContent !== f) s.textContent = f; e.classList.toggle('low', l < 20000); },
  clk(col) { const g = this.g; if (!g?.tc) return ''; const t = this.now.turn(), l = clock.left(g, col, t), run = !g.result && t === col; return `<span class="clk ${col} ${run ? '' : 'idle'} ${l < 20000 ? 'low' : ''}" data-clk="${col}">${run ? I.clock : ''}<span>${clock.face(l)}</span></span>`; },
  finish(c) { if (!c.isGameOver()) return; const g = this.g;
    if (c.isCheckmate()) this.end(c.turn() === g.color ? 'loss' : 'win', 'Checkmate');
    else this.end('draw', c.isStalemate() ? 'Stalemate' : c.isThreefoldRepetition() ? 'Threefold repetition' : c.isInsufficientMaterial() ? 'Insufficient material' : '50-move rule'); },
  end(r, why) { const g = this.g, o = opp(g); if (g.tc) { const t = this.now.turn(); clock.freeze(g, t); } g.result = r; g.why = why; if (g.rung != null) { const p = store.get('ladder', lad.fresh()); if (lad.record(p, g.rung, r, Math.ceil(g.moves.length / 2)) && lad.RUNGS[g.rung + 1]) this.unlocked = g.rung + 1; store.set('ladder', p); } this.fresh = true; setTimeout(() => { this.fresh = false; }, 2500); if (g.moves.length < 2) return;
    past.add({ id: String(g.date), pgn: this.pgn(), name: o.name, elo: o.elo, av: o.av, engine: g.engine, time: g.time, color: g.color, r, why, date: Date.now(), n: Math.ceil(g.moves.length / 2) }); },
  pgn() { const g = this.g, c = g.clks?.length === g.moves.length && g.tc ? new Chess(g.startFen) : this.chess(), you = g.color === 'w', o = opp(g); if (!c.history().length) g.moves.forEach((u, i) => { c.move(mv(u)); c.setComment(clock.pgnClock(g.clks[i])); }); if (g.tc) c.setHeader('TimeControl', g.tc.replace('+0', '')); c.setHeader('Event', live(g) ? 'Game with a friend' : 'Game vs bot'); c.setHeader('White', you ? 'You' : o.name); c.setHeader('Black', you ? o.name : 'You'); if (o.elo) c.setHeader(you ? 'BlackElo' : 'WhiteElo', String(o.elo));
    c.setHeader('Date', new Date(g.date).toISOString().slice(0, 10).replaceAll('-', '.')); c.setHeader('Result', g.result === 'draw' ? '1/2-1/2' : !g.result ? '*' : (g.result === 'win') === you ? '1-0' : '0-1'); return c.pgn(); },
  async think() {
    const g = this.g; if (live(g)) return duel.push(); if (!g || g.result || this.lack || this.thinking || this.now.turn() === g.color) return;
    const ctl = this.ctl = new AbortController(); this.thinking = true; this.broken = false; this.render();
    try {
      const r = await getJson(await post('/api/move', { engine: g.engine, style: g.style, elo: g.elo, startFen: g.startFen, moves: g.moves, movetime: g.time, ...(g.tc && { clock: { left: clock.left(g, this.now.turn(), this.now.turn()), inc: clock.inc(g) } }) }, ctl.signal));
      if (this.ctl !== ctl) return; this.thinking = false; this.ctl = null; g.eval = r.eval; g.info = r.depth ? `Depth ${r.depth}, ${(r.nps / 1e6).toFixed(1)}M positions per second` : ''; this.apply(r.move, false); this.firePre();
    } catch (e) { if (this.ctl !== ctl) return; this.thinking = false; this.ctl = null; this.pre = []; this.broken = true; this.render(); if (e.name !== 'AbortError') toast('The bot could not move: ' + e.message + '. Reload the page to try again.'); }
  },
  // На часах и на лестнице всё по-честному: без отмены и подсказок.
  get fair() { return !!this.g && (!!this.g.tc || this.g.rung != null); },
  undo() { const g = this.g; if (!g?.moves.length || this.fair) return; this.stop(); sfx.cut(); sfx.play('move'); g.result = null; do g.moves.pop(); while (g.moves.length && this.chess().turn() !== g.color); this.hint = this.view = null; this.keep(); this.render(); this.think(); },
  async getHint() { if (this.fair) return; const g = this.g, n = g.moves.length; try { let p; await stream('/api/eval', { startFen: g.startFen, moves: g.moves, movetime: 1500 }, new AbortController().signal, (o) => p = o); if (this.g === g && g.moves.length === n && p?.lines[0]) { this.hint = p.lines[0].uci; this.render(); } } catch (e) { toast(e.message); } },
  go(n) { const L = this.g?.moves.length ?? 0; n = Math.max(0, Math.min(L, n)); const by = n - this.ply, step = by === 1; if (by && !step) by === -1 ? sfx.back() : sfx.cut(); this.view = n === L ? null : n; this.render(); if (step) { const m = new Chess(this.fens[n - 1]).move(mv(this.g.moves[n - 1])); board.fx(m); knock(m, { flip: true, end: n === L && !!this.g.result }); } },
  get ply() { return this.view ?? this.g?.moves.length ?? 0; },
  render() {
    if (tab !== 'play') return; const g = this.g, n = this.ply, c = g ? (this.now, this.live ? this.now : new Chess(this.fens[n])) : new Chess(), pre = this.live ? this.pre : [], last = g?.moves[n - 1], start = g?.startFen ?? START;
    const o = !g && this.page === 'friend' ? { name: 'Opponent', av: 'you', friend: true } : opp(g ?? { engine: settings.engine, style: settings.engine === 'human' ? settings.human : settings.sf, elo: rate(settings), time: settings.time });
    if (!g) board.flipped !== (settings.color === 'b') && board.flip(settings.color === 'b');
    const bc = (g ? g.color : settings.color === 'b' ? 'b' : 'w') === 'w' ? 'b' : 'w', uc = bc === 'w' ? 'b' : 'w', winner = g?.result && g.result !== 'draw' ? (g.result === 'win' ? uc : bc) : null;
    board.set(pre.length ? writeFen(this.ahead) : c.fen(), { last: last && [last.slice(0, 2), last.slice(2, 4)], check: checkSq(c), pre: [...new Set(pre.flatMap((u) => [u.slice(0, 2), u.slice(2, 4)]))], badges: g?.result && this.live ? endBadges(c, winner, this.fresh) : [], arrows: this.hint && this.live ? [[this.hint.slice(0, 2), this.hint.slice(2, 4), '#96bc4b']] : [] });
    evalbar(winner && this.live ? { win: winner === 'w' ? 100 : 0, over: true, winner } : g?.eval, settings.evalbar && !live(g));
    const botS = `<img class="av" src="./avatars/${o.av}.svg" alt=""><div><b>${esc(o.name)} <small>${o.elo ? `(${o.elo})` : o.friend && duel.away ? 'offline' : ''}</small>${o.friend ? '' : '<span class="tag">BOT</span>'}</b>${captured(c.fen(), start, bc)}</div>` + (this.thinking ? '<span class="say dots" data-exit><i></i><i></i><i></i></span>' : '') + this.clk(bc);
    const you = `<img class="av" src="./avatars/you.svg" alt=""><div><b>${esc(live(g) || (!g && this.page === 'friend') ? settings.nick || 'You' : settings.user || 'You')}</b>${captured(c.fen(), start, uc)}</div>` + this.clk(uc), top = board.flipped === (bc === 'w');
    patch($('#top'), top ? botS : you); patch($('#bottom'), top ? you : botS);
    const mover = g && !g.result && this.live ? c.turn() : null; $('#top').classList.toggle('turn', mover === (top ? bc : uc)); $('#bottom').classList.toggle('turn', mover === (top ? uc : bc));
    if (g && this.lack) return view('setup', tabs({ engine: 'human' }, '', 'new') + maia.card('This game is against Maia. Download it to continue.') + '<div class="foot"><button class="btn" style="width:100%" data-act="new">New Game</button></div>');
    g ? this.gamePanel(g) : this.setup();
  },
  setup() {
    if (this.page === 'games') return view('games', tabs(settings, '', 'games') + `<div class="scroll">${past.list(this.all ? 1e9 : 8)}</div><div class="foot"><button class="go" data-act="newgame">New Game</button></div>`);
    if (this.page === 'ladder') return this.ladder(); if (this.page === 'friend') return duel.lobby();
    const hu = settings.engine === 'human'; if (hu && maia.off) return view('setup', tabs(settings, '', 'new') + maia.card());
    view('setup', tabs(settings, '', 'new') + `<div class="scroll setup">${strength(settings, '')}
    <button class="go" data-act="start">Start Game</button>
    ${styles(settings, '')}
    <div class="seg cols">${[['w', 'wK', 'White'], ['r', 'wP', 'Random'], ['b', 'bK', 'Black']].map(([v, p, t]) => `<button data-set="color" data-v="${v}" class="${settings.color === v ? 'on' : ''}"><img src="./pieces/${p.replace('b', 'o')}.svg" alt="">${t}</button>`).join('')}</div></div>
    <p class="note low">${hu ? 'Rating on the Lichess blitz scale, which usually runs higher than chess.com.' + (info.maia ? '<br><button class="lnk" data-act="maiadrop">Remove Maia from this device</button>' : '') : esc(info.elo?.note ?? '')}</p>`);
  },
  ladder() { const p = store.get('ladder', lad.fresh()), n = lad.next(p), R = lad.RUNGS; view('ladder', tabs(settings, '', 'ladder') + `<div class="scroll lad"><p class="about">${n === R.length ? 'You beat the whole tank. Incredible!' : `Beat ${R[n].name} to open the next opponent. No undo, no hints.`}</p>${R.map((r, i) => { const o = opp({ ...r, rung: i }), won = p.won[i], shut = i > n; return `<button class="big sty rung ${i === n ? 'on' : ''} ${won ? 'won' : ''}" data-rung="${i}" ${shut ? 'disabled' : ''}><img src="./avatars/${o.av}.svg" alt=""><span>${r.name}<small>${r.engine === 'human' ? `Maia, ${STY[sk(r.style, true)][0].toLowerCase()}` : 'Engine at full strength'}</small></span><em>${o.elo ?? ''}</em><i class="st">${won ? I.ok : shut ? I.lock : I.go}</i></button>`; }).join('')}</div><p class="note low">${Object.keys(p.won).length} of ${R.length} beaten</p>`); },
  gamePanel(g) {
    const R = { win: 'You won!', loss: live(g) ? `${esc(g.name)} won` : 'Bot won', draw: g.over?.c === 'cancel' ? 'Game cancelled' : 'Draw' };
    view('game' + g.date, `<div class="ph">${g.result ? 'Game over' : 'Game'}${FLIP}</div>${g.result ? `<div class="result"><b>${R[g.result]}</b><span>${esc(g.why)}${g.rung != null && g.result === 'win' && this.unlocked ? `. ${lad.RUNGS[this.unlocked].name} is now open!` : ''}</span></div>` : ''}
    <div class="scroll">${live(g) && !g.result && duel.note(g) ? `<p class="status">${duel.note(g)}</p>` : ''}${g.moves.length ? pairs((this.now, this.nowSans), this.ply, g.startFen) : `<p class="status">${g.color === 'w' ? 'Your move.' : `${live(g) ? esc(g.name) : 'The bot'} starts.`}</p>`}</div>
    ${settings.evalbar && g.info ? `<div class="status">${g.info}</div>` : ''}
    <div class="foot">${NAV()}<div class="row" style="margin-top:12px">${g.result ? `<button class="go s" data-act="review">${icon('best')}Game Review</button>` : live(g) ? duel.buttons(g) : this.fair ? '' : `<button class="btn" data-act="undo" ${g.moves.length ? '' : 'disabled'}>${I.back}Undo</button><button class="btn" data-act="hint" ${this.thinking ? 'disabled' : ''}>${I.bulb}Hint</button>`}</div>
    <div class="row">${g.result ? live(g) ? duel.again(g) : g.rung != null ? (g.result === 'win' && lad.RUNGS[g.rung + 1] ? '<button class="btn" data-act="climb"><i class="pho">' + I.go + '</i>Next opponent</button>' : '<button class="btn" data-act="rematch"><i class="pho">' + I.flip + '</i>Try again</button>') : '<button class="btn" data-act="rematch"><i class="pho">' + I.flip + '</i>Rematch</button>' : '<button class="btn" data-act="resign"><i class="pho">' + I.flag + '</i>Resign</button>'}${live(g) && !g.result ? '' : `<button class="btn" data-act="new"><i class="pho">${I.plus}</i>${g.rung != null ? 'Ladder' : 'New Game'}</button>`}</div></div>`);
    reveal();
  },
};

// ───────── АНАЛИЗ ─────────
const NAMES = { brilliant: 'Brilliant', great: 'Great', best: 'Best', excellent: 'Excellent', good: 'Good', book: 'Book', forced: 'Forced', inaccuracy: 'Inaccuracy', miss: 'Miss', mistake: 'Mistake', blunder: 'Blunder' };
const DEPTH = { 250: 'Fast', 700: 'Normal', 2000: 'Deep', 5000: 'Maximum' }, SUGGEST = ['#48c1f9', '#3a8fc4', '#4a6f93'];
const judged = (k, u) => k && k.bestUci && k.bestUci !== u && ['inaccuracy', 'miss', 'mistake', 'blunder', 'good', 'excellent'].includes(k.cls);
// Что рассказать, пока считается разбор
const FACTS = ['White has exactly 20 possible first moves.', 'The fastest checkmate takes only two moves. It is called the fool\'s mate.', 'Castling is the only move where two of your own pieces move at once.', 'The word checkmate comes from the Persian “shah mat”.', 'A knight can visit all 64 squares without repeating one. It is called a knight\'s tour.', 'In 1997 the computer Deep Blue won a match against world champion Garry Kasparov.', 'There are more possible chess games than atoms in the observable universe.', 'The longest tournament game on record lasted 269 moves: Nikolić against Arsović, 1989.', 'Until the 15th century the queen moved just one square at a time.', 'A pawn that reaches the last rank can also become a knight. Sometimes that is the only winning move.'];
const old = (e) => /^(Not found|Не найдено)$/.test(e.message) ? 'The site was updated. Close its black window and open it again from the desktop.' : e.message;
const an = {
  g: null, pos: [], ply: 0, ctl: null, ectl: null, months: null, list: null, stage: 'report', auto: null, cache: new Map(), sugs: new Map(),
  // Отклонение от партии: at — после какого хода партии, u — ходы, n — их оценки. vi — сколько его ходов сейчас на доске, 0 = мы в партии.
  line: null, vi: 0,
  get vari() { return this.vi ? this.line.u.slice(0, this.vi) : []; },
  get fens() { return this.g.fens ??= fensOf(this.g.startFen, this.g.moves.map((m) => m.uci)); },
  get here() { return this.vi ? this.line.n[this.vi - 1].p : this.pos[this.ply]; },
  base() { const c = new Chess(this.fens[this.ply]); for (const u of this.vari) c.move(mv(u)); return c; },
  legal(s) { if (!this.g || (this.wait && this.stage === 'report')) return []; const k = [this.g.startFen, this.ply, ...this.vari].join(); if (this.lkG !== this.g || this.lk !== k) { this.lkG = this.g; this.lk = k; this.lc = this.base(); } return this.lc.moves({ square: s, verbose: true }); },
  userMove(u) {
    this.pause(); this.stage = 'review'; const m = this.base().move(mv(u)), L = this.line; if (!this.vi && this.g.moves[this.ply]?.uci === m.lan) return this.go(this.ply + 1);
    if (this.vi) { if (L.u[this.vi] !== m.lan) L.u.length = L.n.length = this.vi; } else if (L?.at !== this.ply || L.u[0] !== m.lan) this.line = { at: this.ply, u: [], n: [] };
    if (this.line.u.length === this.vi) { this.line.u.push(m.lan); this.line.n.push({ san: m.san }); }
    this.vi++; this.explore(); board.fx(m); knock(m);
  },
  // Движок судит ход в стороне от партии точно так же, как ходы самой партии. Готовые оценки остаются при ходе.
  async explore() {
    this.ectl?.abort(); this.render(); if (!this.vi) return; const nd = this.line.n[this.vi - 1]; if (nd.done) return;
    const ctl = this.ectl = new AbortController(), prev = this.vi > 1 ? this.line.n[this.vi - 2].p : this.pos[this.line.at], ready = prev && (this.vi === 1 || prev.mark);
    try { await stream('/api/judge', { startFen: this.g.startFen, moves: [...this.g.moves.slice(0, this.line.at).map((m) => m.uci), ...this.vari], movetime: 3000, before: ready ? { eval: prev.eval, lines: prev.lines } : null, prevLoss: ready ? prev.mark?.loss : 0, prevBook: prev?.mark ? prev.mark.cls === 'book' : undefined }, ctl.signal, (o) => { nd.p = { ...o, mark: o.mark ?? nd.p?.mark }; this.render(); });
      if (!ctl.signal.aborted) { nd.done = true; this.render(); } } catch (e) { if (!ctl.signal.aborted) toast(old(e)); }
  },
  // Экран загрузки: доска проигрывает уже посчитанные ходы, снизу проценты. Отчёт открывается, когда всё посчитано и показано.
  wait: false, at: 0, lt: 0, fact: '', draft: '',
  get ready() { let n = 0; while (this.pos[n]) n++; return n; },
  waiting(on) { clearInterval(this.lt); this.wait = on; if (!on) return; this.at = 0; this.fact = FACTS[Math.random() * FACTS.length | 0]; this.lt = setInterval(() => { if (!this.g) return; const lag = this.ready - 1 - this.at; if (lag > 0) { this.at += Math.ceil(lag / 6); return this.render(); } if (this.acc) { clearInterval(this.lt); this.lt = setTimeout(() => { this.wait = false; this.render(); }, 450); } }, 160); },
  loading() {
    const g = this.g, u = g?.moves[this.at - 1]?.uci, pc = !g ? 0 : this.acc ? 100 : Math.min(99, Math.round(this.pos.filter(Boolean).length / (g.moves.length + 1) * 100));
    board.set(g ? this.fens[this.at] : START, { last: u && [u.slice(0, 2), u.slice(2, 4)] }); evalbar(null, false); for (const id of ['#top', '#bottom']) { patch($(id), ''); $(id).classList.remove('turn'); }
    view('load', this.head('Game Report') + `<div class="coach"><img src="./avatars/max.svg" alt=""><div class="bub">${esc(this.fact)}</div></div><div class="scroll"></div><div class="foot"><div class="ldg" role="progressbar" aria-label="Analyzing the game" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pc}"><b>${pc}%</b><span><i style="transform:scaleX(${pc / 100})"></i></span></div>${g && this.speed >= 2000 ? '<button class="btn" style="width:100%;margin-top:10px" data-act="toreview">Start Review now</button>' : ''}</div>`);
  },
  close() { this.waiting(false); this.pause(); this.ctl?.abort(); this.ectl?.abort(); this.hush(); this.g = this.line = null; this.vi = 0; this.stage = 'report'; this.render(); },
  async run(pgn, id = null, low = null) { // low — чья сторона внизу, если это известно
    this.pause(); this.ctl?.abort(); this.ectl?.abort(); this.hush(); const ctl = this.ctl = new AbortController(), speed = settings.speed, ck = speed + pgn, ready = this.cache.get(ck);
    Object.assign(this, { g: null, pos: [], line: null, vi: 0, acc: null, stats: null, err: null, ply: 0, stage: 'report', pgn, id, speed });
    const side = (o) => { if (low) return board.flip(low === 'b'); const me = settings.user.toLowerCase(), bl = (o.headers.Black || '').toLowerCase(); board.flip(bl === 'you' || bl === 'ты' || (!!me && bl === me)); };
    this.waiting(!ready); this.draft = ''; if (ready) { Object.assign(this, ready); side(this.g); return this.render(); } this.render();
    try { await stream('/api/analyze', { pgn, movetime: speed }, ctl.signal, (o) => {
      if (o.type === 'game') { this.g = o; for (const k of ['White', 'Black']) { if (o.headers[k] === '?') o.headers[k] = ''; if (o.headers[k] === 'Ты') o.headers[k] = 'You'; } side(o); }
      else if (o.type === 'pos') this.pos[o.i] = o;
      else if (o.type === 'done') { this.acc = o.accuracy; this.stats = gameStats(this.g.moves, this.pos.slice(1).map((x) => x?.mark)); if (id) past.scored(id, o.accuracy); this.cache.set(ck, { g: this.g, pos: this.pos, acc: this.acc, stats: this.stats }); if (this.cache.size > 20) this.cache.delete(this.cache.keys().next().value); }
      this.render(); });
    } catch (e) { if (!ctl.signal.aborted) { this.waiting(false); if (!this.g) this.draft = pgn; this.err = this.g ? 'The analysis was interrupted' : null; toast(e.message); this.render(); } }
  },
  go(n, quiet) {
    if (!this.g) return;
    if (this.vi) { const L = this.line; if (n < this.ply) { this.vi--; sfx.back(); return void this.explore(); } if (n === this.ply || this.vi >= L.u.length) return; const m = this.base().move(mv(L.u[this.vi])); this.vi++; this.explore(); board.fx(m); return void knock(m, { flip: true }); }
    n = Math.max(0, Math.min(this.g.moves.length, n));
    if (n === this.ply + 1 && !quiet) { const m = this.base().move(mv(this.g.moves[n - 1].uci)); this.ply = n; this.render(); board.fx(m); return void knock(m, { flip: true, end: n === this.g.moves.length && !!this.winner() }); } if (n === this.ply - 1 && !quiet) sfx.back(); this.ply = n; this.render();
  },
  jump(n) { sfx.cut(); this.ectl?.abort(); this.vi = 0; this.go(n, true); },
  toLine(i) { this.pause(); this.ectl?.abort(); this.ply = this.line.at; this.vi = i; this.explore(); },
  pause() { clearInterval(this.auto); this.auto = null; },
  toggle() { if (this.auto) this.pause(); else { if (this.vi) this.jump(this.ply); if (this.ply >= this.g.moves.length) this.jump(0); this.auto = setInterval(() => { if (!this.g || this.ply >= this.g.moves.length) { this.pause(); return this.render(); } this.go(this.ply + 1); }, 1300); this.go(this.ply + 1); } this.render(); },
  best() { const k = this.here?.mark; if (!k?.bestUci) return; this.ectl?.abort(); this.vi ? this.vi-- : this.ply--; this.userMove(k.bestUci); },
  follow() { const s = this.suggest(this.here, this.base()); if (s?.uci[0]) this.userMove(s.uci[0]); },
  winner() { const r = this.g.headers.Result; return r === '1-0' ? 'w' : r === '0-1' ? 'b' : r === '1/2-1/2' ? 'd' : null; },
  hush() { clearTimeout(this.st); this.sctl?.abort(); this.sk = null; },
  // Подсказка от выбранного движка. Обычный Stockfish уже всё посчитал, остальные думают отдельно и запоминают ответ.
  suggest(p, c) {
    const s = settings.an, md = modeOf(s), who = opp(md); if (!s.arrows || c.isGameOver() || (md.engine === 'human' && maia.off)) { this.hush(); return null; }
    if (md.engine === 'stockfish' && md.style === 'max') { this.hush(); const l = p?.lines ?? []; return { who, uci: l.slice(0, s.arrows).map((x) => x.uci), san: l[0]?.san[0] }; }
    const key = [c.fen(), md.engine, md.style, md.elo].join('|'), got = this.sugs.get(key); if (got) { if (this.sk !== key) this.hush(); return { who, uci: [got.uci], san: got.san }; }
    if (this.sk !== key) { this.hush(); this.sk = key; const fen = c.fen(), ctl = this.sctl = new AbortController();
      this.st = setTimeout(async () => { try { const r = await getJson(await post('/api/move', { ...md, startFen: fen, moves: [], movetime: 1500, instant: true }, ctl.signal)); if (this.sugs.size > 400) this.sugs.clear(); this.sugs.set(key, { uci: r.move, san: new Chess(fen).move(mv(r.move)).san }); if (this.sk === key) { this.sk = null; this.render(); } } catch (e) { if (!ctl.signal.aborted) toast(e.message); } }, 250); }
    return { who, uci: [], san: null };
  },
  render() {
    if (tab !== 'analysis') return; if (this.wait && this.stage === 'report') return this.loading();
    if (!this.g) { board.set(START); evalbar(null, false); for (const id of ['#top', '#bottom']) { patch($(id), ''); $(id).classList.remove('turn'); } return this.stage === 'options' ? this.options() : this.input(); }
    const g = this.g, o = settings.an, c = this.base(), v = this.vari.at(-1), m = g.moves[this.ply - 1], p = this.here, mark = p?.mark, u = v ?? m?.uci, last = u && [u.slice(0, 2), u.slice(2, 4)];
    const review = this.stage === 'review', sug = review ? this.suggest(p, c) : null, arrows = (sug?.uci ?? []).map((x, i) => [x.slice(0, 2), x.slice(2, 4), SUGGEST[i]]).reverse();
    if (review && mark && !['good', 'excellent'].includes(mark.cls) && judged(mark, u)) arrows.push([mark.bestUci.slice(0, 2), mark.bestUci.slice(2, 4), '#96bc4b']);
    const badges = mark && o.badges ? [{ cls: mark.cls, sq: last[1], label: ['brilliant', 'great'].includes(mark.cls) ? NAMES[mark.cls] + '!' : null }] : [], w = this.winner();
    if (!v && this.ply === g.moves.length && w) badges.push(...endBadges(c, w === 'd' ? null : w, true).filter((x) => x.sq !== m?.to));
    board.set(c.fen(), { off: this.vi > 0, last, check: checkSq(c), badges, tint: v || !o.badges ? null : mark?.cls, arrows });
    if (p) this.lastEval = p.eval; evalbar(this.lastEval);
    const strip = (col) => { const h = g.headers, n = col === 'w' ? h.White : h.Black, e = col === 'w' ? h.WhiteElo : h.BlackElo; let clk = null; for (let i = this.ply - 1; i >= 0 && !clk; i--) if (g.moves[i].color === col) clk = g.moves[i].clk; clk ||= g.moves.find((x) => x.color === col && x.clk)?.clk;
      return `<img class="av" src="${this.av(col)}" alt=""><div><b>${esc(n || (col === 'w' ? 'White' : 'Black'))} <small>${e ? `(${esc(e)})` : ''}</small></b>${captured(c.fen(), g.startFen, col)}</div>${clk ? `<span class="clk ${col} ${c.turn() === col ? '' : 'idle'}">${c.turn() === col ? I.clock : ''}${esc(clk.replace(/^0?0:/, '').replace(/^0(\d:)/, '$1').replace(/\.\d+$/, ''))}</span>` : ''}`; };
    for (const [id, col] of [['#top', board.flipped ? 'w' : 'b'], ['#bottom', board.flipped ? 'b' : 'w']]) { patch($(id), strip(col)); $(id).classList.toggle('turn', !c.isGameOver() && c.turn() === col); }
    this.stage === 'report' ? this.report() : review ? this.review(p, mark, u, sug) : this.options();
  },
  av(col) { const n = this.g.headers[col === 'w' ? 'White' : 'Black'] || ''; const k = Object.keys(STY).find((s) => n === STY[s][0]) ?? oldAv(n) ?? lad.RUNGS.filter((x) => x.name === n).map((x) => sk(x.style, x.engine === 'human'))[0]; return `./avatars/${k ?? 'you'}.svg`; },
  graph() {
    const g = this.g, N = g.moves.length, P = this.pos.filter(Boolean), y = (x) => (100 - x.eval.win) * .8;
    return `<svg class="graph" viewBox="0 0 400 80" preserveAspectRatio="none">${P.length > 1 ? `<path fill="#fffdf8" d="M0 80${P.map((x) => `L${x.i / N * 400} ${y(x)}`).join('')}L${P.at(-1).i / N * 400} 80Z"/>` : ''}<path d="M0 40H400" stroke="#9d92ad" stroke-width=".8"/>${this.stage === 'review' ? `<path d="M${this.ply / N * 400} 0V80" stroke="var(--${this.pos[this.ply]?.mark?.cls ?? 'best'})" stroke-width="2.500"/>` : ''}${P.filter((x) => x.mark && ['brilliant', 'great', 'miss', 'mistake', 'blunder'].includes(x.mark.cls)).map((x) => `<circle cx="${x.i / N * 400}" cy="${Math.max(4, Math.min(76, y(x)))}" r="3.800" fill="var(--${x.mark.cls})"/>`).join('')}</svg>`;
  },
  head(t) { return `<div class="ph"><button class="l" data-act="${{ review: 'toreport', options: 'optback' }[this.stage] ?? 'close'}" aria-label="Back">${I.back}</button>${icon('best')}${t}${this.stage === 'options' ? '' : `<button class="r2" data-act="options" aria-label="Analysis settings" title="Analysis settings">${I.gear}</button>`}${FLIP}</div>`; },
  report() {
    const g = this.g, N = g.moves.length, done = this.pos.filter(Boolean).length, pc = Math.round(done / (N + 1) * 100), cnt = { w: {}, b: {} }, w = this.winner();
    this.pos.forEach((x) => { if (x?.mark) { const o = cnt[g.moves[x.i - 1].color]; o[x.mark.cls] = (o[x.mark.cls] || 0) + 1; } });
    const a = this.acc, S = this.stats, h = g.headers, full = settings.an.full;
    const talk = !a ? (this.err ?? `Looking through the game… ${pc}%`) : cnt.w.brilliant || cnt.b.brilliant ? 'There are brilliant moves here! Let\'s take a look.' : (cnt.w.blunder || 0) + (cnt.b.blunder || 0) > 3 ? 'A wild game with plenty of blunders. Let\'s go over them.' : 'Good game! Let\'s look at the key moments.';
    const kinds = Object.keys(NAMES).filter((k) => k !== 'forced' && (full || !['excellent', 'good', 'book'].includes(k)));
    const gr = (k) => ['w', 'b'].map((c) => { const v = S?.[c][k], q = grade(v); return `<span class="gr" ${v != null ? `title="${NAMES[q]}: ${v.toFixed(1)}% accuracy"` : ''}>${!S ? '…' : q ? icon(q) : '<i class="none" title="No such moves in this game">–</i>'}</span>`; }).join('<span></span>');
    const num = (k, f = (x) => x) => ['w', 'b'].map((c) => `<span class="v">${S?.[c][k] == null ? '–' : f(S[c][k])}</span>`).join('<span></span>'), pct = (x) => x.toFixed(1);
    view('report', this.head('Game Report') + `<div class="bar ${a ? 'done' : ''}"><i style="transform:scaleX(${pc / 100})"></i></div><div class="coach"><img src="./avatars/max.svg" alt=""><div class="bub">${talk}${g.opening ? `<br><b>${esc(g.opening)}</b>` : ''}</div></div><div class="scroll"><div class="pad">${this.graph()}</div><div style="height:12px"></div>
    <div class="sum" data-key="who"><span>Players</span><span class="nm">${esc(h.White || 'White')}</span><span></span><span class="nm">${esc(h.Black || 'Black')}</span><span></span><span><img class="${w === 'w' ? '' : 'l'}" src="${this.av('w')}" alt=""></span><span></span><span><img class="${w === 'b' ? '' : 'l'}" src="${this.av('b')}" alt=""></span>
    <span>Accuracy</span><span class="ac">${a?.w ?? '…'}</span><span></span><span class="ac b">${a?.b ?? '…'}</span></div><hr>
    <div class="sum" data-key="kinds">${kinds.map((k) => `<span>${NAMES[k]}</span><span class="k" style="color:var(--${k})">${cnt.w[k] || 0}</span>${icon(k)}<span class="k" style="color:var(--${k})">${cnt.b[k] || 0}</span>`).join('')}</div>
    <button class="fold ${full ? 'up' : ''}" data-toggle="full" aria-label="${full ? 'Show fewer move types' : 'Show all move types'}">${I.down}</button><hr>
    <div class="sum" data-key="rating" title="An estimate from this one game, on the Lichess scale. Chess.com ratings are usually lower"><span>Game Rating</span><span class="ac">${S ? S.w.rating ?? '–' : '…'}</span><span></span><span class="ac b">${S ? S.b.rating ?? '–' : '…'}</span></div>
    <h2>Advanced Statistics</h2><div class="sum adv" data-key="adv"><span>Opening</span>${gr('opening')}<span>Tactics</span>${gr('tactics')}<span>Strategy</span>${gr('strategy')}</div>
    <button class="allst" data-act="allstats" ${S ? '' : 'disabled'}>${I.bars}${this.more ? 'Hide statistics' : 'View all statistics'}</button>
    ${this.more && S ? `<div class="sum adv" data-key="more"><span>Opening accuracy</span>${num('opening', pct)}<span>Middlegame accuracy</span>${num('middlegame', pct)}<span>Endgame accuracy</span>${num('endgame', pct)}<span>Tactics found</span>${num('found')}<span>Top moves</span>${num('top')}<span>Average loss per move</span>${num('lost')}<span>Longest clean streak</span>${num('streak')}</div>` : ''}<div style="height:14px"></div></div>
    <div class="foot"><div class="row" style="margin-bottom:10px"><button class="btn" data-act="share">${I.share}Share</button><button class="btn" data-act="newgame">${I.plus}New Game</button></div><button class="go" data-act="toreview">Start Review</button></div>`);
  },
  // Отклонение в списке ходов: отдельной строкой под тем ходом, вместо которого оно сыграно.
  side() {
    const L = this.line; if (!L?.u.length) return; const f = this.fens[L.at].split(' '); let n = +f[5], w = f[1] === 'w';
    return { at: L.at, html: `<div class="var">${L.n.map((x, i) => { const k = x.p?.mark?.cls, s = `<button data-vi="${i + 1}" class="${this.vi === i + 1 ? 'on' : ''}" ${SHOW.includes(k) ? `style="color:var(--${k})"` : ''}>${w || !i ? `<span>${n}${w ? '.' : '…'}</span>` : ''}${SHOW.includes(k) ? icon(k) : ''}${fig(x.san, w)}</button>`; if (!w) n++; w = !w; return s; }).join('')}</div>` };
  },
  review(p, mark, u, sug) {
    const g = this.g, o = settings.an, N = g.moves.length, done = this.pos.filter(Boolean).length, key = this.ply + '/' + this.vi + (this.vi ? this.line.u[this.vi - 1] : ''), ev = p ? `<span class="ev ${p.eval.win < 50 ? 'n' : ''}">${evTxt(p.eval)}</span>` : '', bad = judged(mark, u);
    let t, x;
    if (mark) { t = `${icon(mark.cls)}${NAMES[mark.cls]}`; x = esc(mark.why) + (bad ? ` <b>${esc(mark.bestSan)}</b> was better${mark.bestWhy ? `: it ${esc(mark.bestWhy)}` : ''}.` : ''); }
    else { t = this.vi ? 'Checking your move…' : this.ply ? 'Checking this move…' : esc(g.opening || 'Start of the game'); x = this.ply || this.vi ? '' : 'Press Next or move any piece to try your own idea.'; }
    if (this.vi) x += `<small class="offn">Off the game. Press ← to go back.</small>`;
    const sg = sug && `<button class="sug" data-act="follow" ${sug.san ? '' : 'disabled'} title="Play this move on the board"><img src="./avatars/${sug.who.av}.svg" alt=""><span>${esc(sug.who.name)}${sug.who.human ? ` (${sug.who.elo})` : ''} suggests</span><b>${sug.san ? esc(sug.san) : '…'}</b></button>`;
    view('review', this.head('Game Review') + `<div class="bar ${this.acc || this.err ? 'done' : ''}"><i style="transform:scaleX(${done / (N + 1)})"></i></div><div class="coach"><img src="./avatars/max.svg" alt=""><div class="bub"><div data-key="${key + (mark ? mark.cls : '')}" class="swap"><div class="t">${t}${ev}</div>${x}</div></div></div>
    <div class="pad row rvb" style="padding-bottom:10px"><button class="btn pho" data-nav="prev" aria-label="Previous move">${I.prev}</button><button class="btn pho" data-act="auto" aria-label="Play through">${this.auto ? I.pause : I.play}</button>${bad ? `<button class="btn" data-act="best">${I.star}Best</button>` : ''}${this.vi ? `<button class="btn" data-act="leave">${I.back}Back to game</button>` : `<button class="go s" style="flex:1.300;width:auto" ${this.ply >= N ? 'data-act="toreport"' : 'data-nav="next"'}>${I.go}Next</button>`}</div>
    <div class="xtra">${sg || ''}${o.lines ? `<div class="lines">${(p?.lines ?? []).map((l) => `<div><b>${evTxt(l)}</b> ${esc(l.san.join(' '))}</div>`).join('')}</div>` : ''}</div>
    <div class="scroll">${pairs(g.moves.map((q) => q.san), this.vi ? -1 : this.ply, g.startFen, (i) => { const k = this.pos[i + 1]?.mark?.cls; return SHOW.includes(k) ? k : null; }, this.side())}</div>
    <div class="pad rvg" style="padding-top:8px;padding-bottom:12px">${this.graph()}</div><div class="foot">${NAV(`<button class="btn" data-act="auto" aria-label="Play through">${this.auto ? I.pause : I.play}</button>`)}</div>`); if (this.key !== key) reveal(); this.key = key;
  },
  options() {
    this.key = null; const s = settings.an, seg = (key, at, map, now) => `<div class="pad seg">${Object.entries(map).map(([v, t]) => `<button data-set="${key}" data-in="${at}" data-v="${v}" class="${+v === now ? 'on' : ''}">${t}</button>`).join('')}</div>`, sw = (k, t) => `<button class="sw ${s[k] ? 'on' : ''}" data-toggle="${k}" role="switch" aria-checked="${!!s[k]}">${t}<i></i></button>`;
    view('options', this.head('Analysis Settings') + tabs(s, 'an') + `<div class="scroll"><h3>Who suggests moves</h3><div class="pad">${s.engine === 'human' && maia.off ? maia.card() : strength(s, 'an', false) + styles(s, 'an', true)}</div>
    <h3>Suggested moves on the board</h3>${seg('arrows', 'an', ['Off', '1 arrow', '2 arrows', '3 arrows'], s.arrows)}${s.arrows > 1 && !(s.engine === 'stockfish' && s.sf === 'max') ? '<p class="note" style="padding-bottom:0">This mode always picks one move. Several arrows work with Stockfish.</p>' : ''}
    <h3>Show</h3>${sw('lines', 'Engine lines')}${sw('badges', 'Move ratings on the board')}
    <h3>Game analysis depth</h3>${seg('speed', '', DEPTH, settings.speed)}<p class="note">Move ratings always come from Stockfish.</p></div>
    <div class="foot">${this.g && this.speed !== settings.speed ? `<button class="btn" style="width:100%;margin-bottom:10px" data-act="again">Analyze again: ${DEPTH[settings.speed]}</button>` : ''}<button class="go" data-act="optback">Done</button></div>`);
  },
  input() {
    const me = settings.user.toLowerCase(), col = { win: ['+', 'var(--best)'], loss: ['−', 'var(--blunder)'], draw: ['=', 'var(--draw)'] };
    const row = (i, r, title, sub) => `<button class="g" data-cc="${i}"><i style="background:${col[r][1]}">${col[r][0]}</i><span>${title}<br><small>${sub}</small></span></button>`;
    const keep = $('#pgn')?.value ?? this.draft;
    view('input', `<div class="ph">${icon('best')}Game Analysis<button class="r" data-act="options" aria-label="Analysis settings" title="Analysis settings">${I.gear}</button></div><div class="scroll"><h3>Games from chess.com</h3><div class="pad"><form class="row" id="cc"><input id="user" style="flex:1" placeholder="Your chess.com username" value="${esc(settings.user)}" autocomplete="off"><button class="btn" style="flex:none">Load</button></form>
    ${this.months ? `<select data-month style="width:100%;margin-top:8px" aria-label="Month">${this.months.map((m) => `<option ${m === this.month ? 'selected' : ''}>${m}</option>`).join('')}</select>` : ''}</div>
    ${this.busy ? '<p class="status">Loading games…</p>' : '<div style="height:10px"></div>'}${(this.list ?? []).map((g, i) => { const bl = g.black.name.toLowerCase() === me, s = bl ? g.black : g.white, o = bl ? g.white : g.black, r = s.result === 'win' ? 'win' : o.result === 'win' ? 'loss' : 'draw'; return row(i, r, `${esc(o.name)} <em>(${o.rating})</em>`, `${esc(g.cls)}, ${new Date(g.time * 1000).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' })}`); }).join('')}${this.list && !this.list.length ? '<p class="status">No games this month.</p>' : ''}
    <h3>Or paste a PGN</h3><div class="pad"><textarea id="pgn" placeholder="On chess.com: Share → PGN → copy it and paste here">${esc(keep)}</textarea></div>
    <h3>Analysis depth</h3><div class="pad seg">${Object.entries(DEPTH).map(([v, t]) => `<button data-set="speed" data-v="${v}" class="${+v === settings.speed ? 'on' : ''}">${t}</button>`).join('')}</div>
    <div style="height:10px"></div>${past.list(this.all ? 1e9 : 5)}</div><div class="foot"><button class="go" data-act="analyze">Analyze</button></div>`);
  },
  async load(month) { const u = settings.user; if (!u) return toast('Enter a username'); this.busy = true; this.list = null; if (!month) this.months = null; this.render();
    try { const r = await getJson(await call('/api/chesscom?' + new URLSearchParams({ user: u, ...(month && { month }) }))); if (settings.user !== u) return; this.months = r.months; this.month = r.month; this.list = r.games; } catch (e) { toast(e.message); } finally { this.busy = false; this.render(); } },
};

// ───────── BEST MOVE: своя позиция и лучший ход в ней ─────────
const MEN = ['K', 'Q', 'R', 'B', 'N', 'P'], FILES = 'abcdefgh', ALL = [...FILES].flatMap((f) => [1, 2, 3, 4, 5, 6, 7, 8].map((r) => f + r));
const SIDE = { w: 'White', b: 'Black' };
const bm = {
  // side — за кого ходит движок, on — идёт игра: движок ходит сам, за соперника ходит человек.
  // s0 и mv — позиция, с которой начали, и ходы после неё: по ним движок видит повторения.
  m: null, side: 'w', turn: 'w', rights: 'KQkq', ep: '-', last: null, brush: null, on: false, s0: null, mv: [], res: null, ctl: null, back: [],
  get fen() { return normalize(`${writeFen(this.m)} ${this.turn} ${this.rights || '-'} ${this.ep} 0 1`); },
  // Оценки ходов: позиция → { p: оценка, линии и отметка хода, done, got }. Ключ — сами ходы, поэтому отмена их не теряет.
  notes: new Map(), job: null, gt: 0,
  key(i) { return [this.s0 ?? this.fen, ...this.mv.slice(0, i)].join(); },
  note(i) { const k = this.key(i); let x = this.notes.get(k); if (!x) { x = {}; x.got = new Promise((ok) => x.ok = ok); this.notes.set(k, x); } return x; },
  // Позиция сменилась: ненужный счёт бросаем, нужный дочитываем до первой отметки.
  nudge(ms = 0) { const j = this.job; if (j) { const now = this.key(this.mv.length); if (now !== j.key && (j.x.p?.mark || !(now + ',').startsWith(j.key + ','))) j.ctl.abort(); } clearTimeout(this.gt); this.gt = setTimeout(() => this.grade(), ms); },
  halt() { clearTimeout(this.gt); this.job?.ctl.abort(); },
  async grade() {
    if (this.job || tab !== 'best') return; const n = this.mv.length; let i = 0; while (i <= n && this.note(i).done) i++; if (i > n) return;
    const x = this.note(i), ctl = new AbortController(), key = this.key(i), startFen = this.s0 ?? this.fen, moves = this.mv.slice(0, i), a = i ? this.note(i - 1).p : null, calm = i === n && this.turn !== this.side; this.job = { x, ctl, key };
    const got = (o) => { x.p = { ...o, mark: o.mark ?? x.p?.mark }; if (o.mark) { x.ok(); if (this.key(this.mv.length) !== key) ctl.abort(); } this.render(); };
    try {
      if (i) await stream('/api/judge', { startFen, moves, movetime: calm ? 2000 : 400, quick: 400, before: a?.lines?.length ? { eval: a.eval, lines: a.lines } : null, prevLoss: a?.mark?.loss ?? 0, prevBook: a?.mark ? a.mark.cls === 'book' : undefined }, ctl.signal, got);
      else if (!problem(startFen, Chess) && !new Chess(startFen).isGameOver()) await stream('/api/eval', { startFen, moves, movetime: 500 }, ctl.signal, got);
      if (!ctl.signal.aborted) x.done = true;
    } catch (e) { if (!ctl.signal.aborted) { x.done = true; toast(e.message); } }
    this.job = null; if (x.p?.mark) x.done = true; if (x.done) x.ok(); this.render(); this.grade();
  },
  chess() { const c = new Chess(this.s0 ?? this.fen); for (const u of this.s0 ? this.mv : []) c.move(mv(u)); return c; },
  init() { if (this.m) return; if (!this.put(store.get('position', START))) this.put(START); this.side = store.get('side', this.turn); },
  put(fen) { const m = parse(fen); if (!m) return false; const [, t, c, e] = normalize(fen).split(' '); Object.assign(this, { m, turn: t, rights: c === '-' ? '' : c, ep: e }); return true; },
  // Чей ход в расставленной позиции: первым ходит движок, но с начальной всегда белые, а из-под шаха — тот, кому шах.
  settle() { this.ep = '-'; if (writeFen(this.m) === START.split(' ')[0]) { this.turn = 'w'; return; } this.turn = this.side; if (problem(this.fen, Chess)) { this.turn = this.side === 'w' ? 'b' : 'w'; if (problem(this.fen, Chess)) this.turn = this.side; } },
  keep() { store.set('position', this.fen); store.set('side', this.side); },
  snap() { return { m: new Map(this.m), side: this.side, turn: this.turn, rights: this.rights, ep: this.ep, last: this.last, s0: this.s0, mv: this.mv }; },
  push(o) { this.back.push(o); if (this.back.length > 400) this.back.shift(); },
  stop() { this.ctl?.abort(); this.ctl = null; if (this.res && !this.res.move) this.res = null; },
  // Любая правка доски: игра останавливается, прошлый ответ забыт.
  edit(f, settle = true) { const was = this.snap(), a = this.fen + this.side; this.stop(); this.on = false; f(); if (settle) this.settle(); if (this.fen + this.side !== a) this.push(was); Object.assign(this, { last: null, s0: null, mv: [], res: null }); if (this.notes.size > 500) this.notes.clear(); this.keep(); this.render(); this.nudge(300); },
  // Во время игры отменяется ход человека вместе с ответом движка.
  undo() { if (!this.back.length) return; this.stop(); sfx.cut(); sfx.play('move'); do Object.assign(this, this.back.pop()); while (this.on && this.turn === this.side && this.back.at(-1)?.s0); if (this.turn === this.side) this.on = false; this.res = null; this.keep(); this.render(); this.nudge(); },
  legal(s) {
    if (!this.on) return !this.brush && this.m.has(s) ? ALL.filter((t) => t !== s).map((to) => ({ to, own: true })) : [];
    if (this.turn === this.side) return []; if (this.lcOf !== this.mv) { this.lcOf = this.mv; this.lc = this.chess(); } return this.lc.isGameOver() ? [] : this.lc.moves({ square: s, verbose: true });
  },
  set(s, p) { if (p?.[1] === 'K') for (const [q, x] of this.m) if (x === p) this.m.delete(q); p ? this.m.set(s, p) : this.m.delete(s); },
  tap(s) { if (!this.brush) return false; const p = this.brush === 'x' ? undefined : this.brush; if (this.m.get(s) !== p) { this.edit(() => this.set(s, p)); if (p) sfx.play('premove'); } return true; },
  out(s) { if (this.on) return false; this.edit(() => this.set(s)); return true; },
  pick(p) { this.on = false; this.stop(); this.brush = this.brush === p ? null : p; this.render(); },
  choose(k) { this.edit(() => { this.side = k; }); },
  userMove(u) {
    if (this.on) { if (this.turn === this.side) return this.render(); this.stop(); this.play(u); return this.wake(); } // stop: быстрый ответ обрывает досчёт линий к прошлому ходу
    const a = u.slice(0, 2), b = u.slice(2, 4), p = this.m.get(a); this.edit(() => { this.set(a); this.set(b, p); }); sfx.play('premove');
  },
  play(u) { const c = this.chess(), m = c.move(mv(u)); this.push(this.snap()); this.mv = [...this.mv, m.lan]; this.put(c.fen()); this.last = [m.from, m.to]; this.keep(); if (tab !== 'best') return; this.render(); this.nudge(); board.fx(m); knock(m, { end: c.isGameOver() }); },
  start() { if (problem(this.fen, Chess)) return; this.brush = null; board.sel = null; if (!this.s0) { this.s0 = this.fen; this.mv = []; } this.on = true; this.res = null; this.render(); this.wake(); },
  quit() { this.stop(); this.on = false; this.render(); },
  wake() { if (tab === 'best' && this.on && this.turn === this.side && !this.ctl && !this.chess().isGameOver()) this.find(); },
  // Партия закончена матом, ничьей или сдачей движка: обычный разбор, как у игр с ботом.
  review(quit) {
    const c = this.chess(), w = quit ? (this.side === 'w' ? 'b' : 'w') : c.isCheckmate() ? (c.turn() === 'w' ? 'b' : 'w') : null, o = opp(modeOf(settings.best)), me = SIDE[this.side], foe = SIDE[this.side === 'w' ? 'b' : 'w']; if (!this.mv.length) return;
    c.setHeader('Event', 'Best Move Analyzer'); c.setHeader(me, o.name); c.setHeader(foe, 'Opponent'); if (o.elo) c.setHeader(me + 'Elo', String(o.elo)); c.setHeader('Date', new Date().toLocaleDateString('sv').replace(/-/g, '.')); c.setHeader('Result', w === 'w' ? '1-0' : w === 'b' ? '0-1' : '1/2-1/2');
    this.quit(); setTab('analysis'); an.run(c.pgn(), null, this.side);
  },
  // Ход движка: нашёл и сразу сыграл. Stockfish сначала оценивает ход человека (доли секунды), Maia думает параллельно с этим.
  async find() {
    this.stop(); const c = this.chess(), at = { startFen: this.s0, moves: this.mv }, md = modeOf(settings.best), pure = md.engine === 'stockfish' && md.style === 'max', ctl = this.ctl = new AbortController(), at0 = this.mv.length, x = this.note(at0), r = this.res = { white: c.turn() === 'w', who: opp(md), at: at0 };
    const san = (u) => new Chess(c.fen()).move(mv(u)).san, look = (ms, on) => stream('/api/eval', { ...at, movetime: ms }, ctl.signal, on), done = (u) => { r.move = u; r.san = san(u); this.play(u); }; this.render();
    try {
      if (md.engine === 'stockfish') { this.nudge(); await x.got; if (this.ctl !== ctl) return; }
      if (pure) { let q; await look(c.moves().length === 1 ? 300 : md.time, (o) => { q = o; if (o.eval.depth >= (x.p?.eval.depth ?? 0)) x.p = { ...o, mark: x.p?.mark }; const u = o.lines[0]?.uci; if (u) r.idea = san(u); this.render(); }); if (this.ctl !== ctl) return; this.ctl = null; x.p = { ...q, mark: x.p?.mark }; done(q.lines[0].uci); }
      else { const y = await getJson(await post('/api/move', { ...md, ...at, movetime: md.time, instant: true }, ctl.signal)); if (this.ctl !== ctl) return; this.ctl = null; done(y.move); }
    } catch (e) { if (this.ctl === ctl && !ctl.signal.aborted) { toast(e.message); if (!r.move) { this.on = false; this.res = null; } } }
    if (this.ctl === ctl) { this.ctl = null; this.render(); }
  },
  render() {
    if (tab !== 'best') return; this.init(); board.flip(this.side === 'b'); // сторона движка всегда внизу
    const s = settings.best, fen = this.fen, bad = problem(fen, Chess), r = this.res, n = this.mv.length, x = this.note(n).p, was = n ? this.note(n - 1).p : null, p = r && this.note(r.at).p, on = this.on, foe = SIDE[this.side === 'w' ? 'b' : 'w'];
    if (this.seen !== this.key(n)) { this.seen = this.key(n); this.seenC = bad ? null : this.chess(); this.sans = n ? this.seenC.history() : []; } const c = this.seenC, sans = this.sans, mark = x?.mark, ev = bad ? null : x?.eval ?? was?.eval;
    const over = c?.isGameOver() ? c.isCheckmate() ? `Checkmate. ${c.turn() === 'w' ? 'Black' : 'White'} won.` : c.isStalemate() ? 'Stalemate, it is a draw.' : c.isInsufficientMaterial() ? 'Draw: not enough material to win.' : c.isThreefoldRepetition() ? 'Draw by threefold repetition.' : 'Draw by the 50-move rule.' : null;
    const wait = on && !over && this.turn !== this.side, thinking = on && !over && !wait;
    const ends = on && over ? endBadges(c, c.isCheckmate() ? (c.turn() === 'w' ? 'b' : 'w') : null, true).filter((q) => q.sq !== this.last?.[1]) : [];
    board.set(fen, { last: this.last, check: c && checkSq(c), badges: [...(mark && this.last ? [{ cls: mark.cls, sq: this.last[1], label: ['brilliant', 'great'].includes(mark.cls) ? NAMES[mark.cls] + '!' : null }] : []), ...ends], tint: mark?.cls }); evalbar(ev ?? null);
    const row = (k) => `<div class="pal${on ? ' off' : ''}">${MEN.map((t) => `<button data-brush="${k + t}" class="${this.brush === k + t ? 'on' : ''}" ${on ? 'disabled' : ''} aria-label="${SIDE[k]} ${{ K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn' }[t]}"><img src="./pieces/${k}${t}.svg" alt="" draggable="false"></button>`).join('')}</div>`;
    const top = board.flipped ? 'w' : 'b'; for (const [id, k] of [['#top', top], ['#bottom', top === 'w' ? 'b' : 'w']]) { patch($(id), row(k)); $(id).classList.remove('turn'); }
    const castle = [['K', 'White O-O'], ['Q', 'White O-O-O'], ['k', 'Black O-O'], ['q', 'Black O-O-O']], can = normalize(`${writeFen(this.m)} w KQkq - 0 1`).split(' ')[2], has = fen.split(' ')[2];
    const say = bad ?? over ?? (wait ? `Your turn: make ${foe}'s move on the board.` : thinking ? `${SIDE[this.side]} is thinking…` : this.turn !== this.side ? `${foe} moves first. Press the button, then make ${foe}'s move on the board.` : 'Set up the position: place pieces from above and below the board, or drag them around. Drag a piece off the board to remove it.');
    const card = r ? `<div class="ans" data-key="ans"><img src="./avatars/${r.who.av}.svg" alt=""><div><small>${esc(r.who.name)}${r.who.human ? ` (${r.who.elo})` : ''} ${r.move ? 'played' : 'is thinking'}</small><b>${r.san ?? r.idea ? fig(r.san ?? r.idea, r.white) : '…'}</b></div>${ev ? `<span class="ev ${ev.win < 50 ? 'n' : ''}">${evTxt(ev)}</span>` : ''}</div>
      <div class="lines">${(p?.lines ?? []).map((l) => `<div><b>${evTxt(l)}</b> ${esc(l.san.join(' '))}</div>`).join('')}</div>` : '';
    // Два последних хода с отметками и вся партия со значками
    const word = (i) => { const k = this.note(i).p?.mark, u = this.mv[i - 1]; return `<div class="vd" data-key="v${i}">${k ? icon(k.cls) : '<i class="none"></i>'}<div><b>${esc(sans[i - 1])}</b> ${k ? `<em style="color:var(--${k.cls})">${NAMES[k.cls]}</em><small>${esc(k.why)}${judged(k, u) ? ` <b>${esc(k.bestSan)}</b> was better${k.bestWhy ? `: it ${esc(k.bestWhy)}` : ''}.` : ''}</small>` : '<small>Checking this move…</small>'}</div></div>`; };
    const game = n ? `<div class="vds">${n > 1 ? word(n - 1) : ''}${word(n)}</div><div class="scroll bmm">${pairs(sans, n, this.s0, (i) => this.note(i + 1).p?.mark?.cls)}</div>` : '';
    const setup = `<h3>Engine plays</h3><div class="pad"><div class="seg two sides">${['w', 'b'].map((k) => `<button data-side="${k}" class="${this.side === k ? 'on' : ''}"><img src="./pieces/${k === 'b' ? 'o' : k}K.svg" alt="">${SIDE[k]}</button>`).join('')}</div>
    <div class="tools"><button class="btn ${this.brush === 'x' ? 'on' : ''}" data-act="eraser">${I.erase}Eraser</button><button class="btn" data-act="clear">${I.x}Clear</button><button class="btn" data-act="initial">Start position</button><button class="btn" data-act="unedit" aria-label="Undo" title="Undo" ${this.back.length ? '' : 'disabled'}>${I.back}</button></div></div>`;
    view('best', `<div class="ph">${icon('best')}Best Move Analyzer</div>${tabs(s, 'best')}<div class="scroll">${card}<p class="hint ${bad ? 'bad' : wait ? 'you' : ''}" data-key="hint">${say}</p>${game}${on ? '' : setup}
    <div class="pad"><div class="row fen"><input id="fen" aria-label="FEN" spellcheck="false" autocomplete="off" value="${esc(fen)}"><button class="btn" data-act="copyfen" aria-label="Copy FEN" title="Copy FEN">${I.copy}</button></div>
    ${on ? '' : `<div class="cast"><span>Castling</span>${castle.map(([k, t]) => `<button data-castle="${k}" class="${has.includes(k) ? 'on' : ''}" ${can.includes(k) ? '' : 'disabled'} title="${t}">${t.replace('White ', '♔ ').replace('Black ', '♚ ')}</button>`).join('')}</div>`}</div>
    <h3>Engine</h3><div class="pad">${s.engine === 'human' && maia.off ? maia.card() : `${strength(s, 'best')}<div style="height:8px"></div>${styles(s, 'best', true)}`}</div></div>
    ${thinking && (!r?.who.human || s.pace) ? `<div class="bar run"><i style="animation-duration:${r?.who.human ? s.pace : s.time}ms"></i></div>` : ''}<div class="foot">${on ? `${over ? `<button class="go" style="margin-bottom:10px" data-act="bmreview">${icon('best')}Game Review</button>` : ''}<div class="row"><button class="btn" style="height:56px" data-act="unedit" ${this.back.at(-1)?.s0 ? '' : 'disabled'}>${I.back}Undo</button><button class="btn" style="height:56px" data-act="quit">${I.x}${over ? 'Finish' : 'Stop'}</button></div>${over ? '' : `<button class="btn" style="width:100%;margin-top:10px" data-act="yield" ${n ? '' : 'disabled'}>${SIDE[this.side]} resigns</button>`}` : `<button class="go" data-act="find" ${bad || over || (s.engine === 'human' && maia.off) ? 'disabled' : ''}>${I.bolt}Find Best Move</button>`}</div>`);
    const f = $('#fen'); if (f && document.activeElement !== f) f.value = fen; if (this.rn !== n) { this.rn = n; if (n) reveal(); }
  },
};
// Фигуру из набора можно выбрать кликом и ставить много раз или один раз перетащить на доску.
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('[data-brush]'); if (!b || b.disabled || e.button) return; e.preventDefault(); const p = b.dataset.brush, x0 = e.clientX, y0 = e.clientY; let g = null;
  const move = (q) => { if (!g && Math.hypot(q.clientX - x0, q.clientY - y0) < 5) return; if (!g) { g = document.createElement('img'); g.src = b.querySelector('img').src; g.className = 'carry'; document.body.append(g); } g.style.translate = `${q.clientX}px ${q.clientY}px`; };
  const end = (q) => { for (const [t, f] of ev) removeEventListener(t, f); if (!g) { if (q.type === 'pointerup') bm.pick(p); return; } g.remove(); const s = q.type === 'pointerup' && board.at(q); if (s && tab === 'best') { bm.brush = null; bm.edit(() => bm.set(s, p)); sfx.play('premove'); } };
  const ev = [['pointermove', move], ['pointerup', end], ['pointercancel', end]]; for (const [t, f] of ev) addEventListener(t, f);
});

// ───────── ИГРА С ДРУГОМ ─────────
const duel = {
  seen: 0, away: false, peer: -1,
  lobby() { net.open(); const w = net.wait, l = [...net.seen].sort((a, b) => a[1].name.localeCompare(b[1].name));
    view('friend', tabs(settings, '', 'friend') + `<div class="scroll setup"><label class="big nick"><span>Your name</span><input id="nick" maxlength="18" placeholder="Player" value="${esc(settings.nick ?? '')}" autocomplete="off" ${w ? 'disabled' : ''}></label>
    ${w ? `<div class="waitc" data-key="wait"><div class="say dots"><i></i><i></i><i></i></div><b>Waiting for an opponent</b><span>${FAST[w][1]}. Keep this page open.</span></div><button class="btn" data-act="fcancel">Cancel</button>` : `<div class="seg two">${Object.entries(FAST).map(([k, [t, d]]) => `<button data-queue="${k}"><b>${t}</b><small>${d}</small></button>`).join('')}</div><p class="about">Pick a time to wait for an opponent.</p>`}
    <h3>Waiting now<span class="rt">${net.up ? l.length : ''}</span></h3>${!net.up ? `<p class="status">${net.links.some((x) => x.fails > 2) ? 'No connection. Check your internet, trying again.' : 'Connecting…'}</p>` : l.length ? l.map(([id, v]) => `<div class="wt" data-key="${id}"><img src="./avatars/you.svg" alt=""><span><b>${esc(v.name)}</b><small>${FAST[v.tc][0]}</small></span><button class="btn" data-join="${id}" ${net.join ? 'disabled' : ''}>${net.join?.id === id ? 'Joining…' : 'Play'}</button></div>`).join('') : '<p class="status">Nobody else is waiting right now.</p>'}</div>
    <p class="note low">No account, no ratings. Your name and moves go through free public servers.</p>`); },
  start({ gid, tc, color, name }) { play.stop(); const g = play.g = { engine: 'friend', style: 'you', gid, no: 1, name, color, time: 0, startFen: START, moves: [], eval: null, result: null, date: Date.now() }; this.open(g, tc); },
  open(g, tc) { clock.setup(g, tc); play.view = play.hint = play.unlocked = null; play.page = 'friend'; this.seen = Date.now(); this.away = false; this.peer = -1; play.keep(); if (tab !== 'play') setTab('play'); board.flip(g.color === 'b'); play.render(); sfx.cut(); sfx.play('start'); this.push(); },
  /** Отправить всё состояние: ходы, часы, ничья, итог. Повтор безвреден. */
  push() { const g = play.g; if (!live(g)) return; this.sent = Date.now(); net.game({ k: 'g', c: g.color, no: g.no, m: g.moves.join(' '), t: g.clks, d: g.offer ?? -1, o: g.over ?? null, r: !!g.again }); },
  got(m) { const g = play.g; if (!live(g) || m.c === g.color || (m.c !== 'w' && m.c !== 'b') || typeof m.m !== 'string' || m.m.length > 4000 || !Array.isArray(m.t)) return;
    if (m.no === g.no + 1 && g.again) return this.next(); // соперник уже начал реванш
    if (m.no !== g.no) { if (m.no < g.no && Date.now() - this.sent > 1500) this.push(); return; } this.seen = Date.now(); const back = this.away; this.away = false; const l = m.m ? m.m.split(' ') : []; let news = back;
    if (!g.result && l.length > g.moves.length && g.moves.every((u, i) => u === l[i])) { while (g.moves.length < l.length && !g.result) { const n = g.moves.length, u = l[n], col = play.now.turn(), v = m.t[n], max = g.clk[col] + clock.inc(g); if (!Number.isFinite(v) || !play.now.moves({ verbose: true }).some((x) => x.lan === u)) break; g.offer = -1; play.apply(u, false, 0, Math.max(0, Math.min(v, max))); } news = false; if (!g.result) play.firePre(); this.push(); }
    const o = m.o; if (o && !g.result && (o.w === null || o.w === 'w' || o.w === 'b')) this.done(o.w, { resign: `${g.name} resigned`, time: o.w === null ? 'Time ran out, but there is nothing left to win with' : o.w === g.color ? `${g.name} ran out of time` : 'Your time ran out', draw: 'Draw by agreement', cancel: `${g.name} left before the game started`, gone: 'You were disconnected' }[o.c] ?? 'Game over', o.c);
    const d = Number.isInteger(m.d) ? m.d : -1; if (d !== this.peer) { this.peer = d; news = true; if (!g.result && this.offered(g)) { toast(`${g.name} offers a draw`, true); if (tab === 'play') sfx.play('premove'); } }
    if (!!m.r !== !!g.theirs) { g.theirs = !!m.r; news = true; if (g.theirs && g.result && !g.again) toast(`${g.name} wants a rematch`, true); } if (g.result && g.again && g.theirs) return this.next();
    const quiet = Date.now() - this.sent; if (quiet > 3500 || (l.length < g.moves.length && quiet > 700)) this.push(); if (news) { play.keep(); play.render(); } },
  done(w, why, c) { const g = play.g; play.stop(); board.closePromo(); board.cancel(); g.over = { w, c }; play.end(w === null ? 'draw' : w === g.color ? 'win' : 'loss', why); play.view = null; play.keep(); play.render(); if (tab === 'play') { sfx.cut(); sfx.play('end'); } },
  /** Предложение ничьей действует, пока соперник не ответит ходом: помним, после какого полухода оно сделано. */
  offered(g) { return this.peer >= 0 && g.moves.length - this.peer <= 1; }, mine(g) { return (g.offer ?? -1) >= 0 && g.moves.length - g.offer <= 1; },
  note(g) { return this.away ? `${esc(g.name)} is offline, waiting for them to come back.` : this.offered(g) ? `${esc(g.name)} offers a draw.` : ''; },
  get gone() { return this.away && Date.now() - this.seen > 60000; },
  buttons(g) { return this.gone ? `<button class="btn" data-act="fclaim">${I.cup}Claim win</button>` : g.moves.length < 2 ? '' : `<button class="btn" data-act="fdraw" ${this.mine(g) && !this.offered(g) ? 'disabled' : ''}>${I.hand}${this.offered(g) ? 'Accept draw' : this.mine(g) ? 'Draw offered' : 'Offer draw'}</button>`; },
  again(g) { return g.over?.c === 'cancel' ? '' : `<button class="btn" data-act="frematch" ${g.again || this.away ? 'disabled' : ''}>${I.flip}${this.away ? 'Opponent left' : g.again ? 'Waiting…' : g.theirs ? 'Accept rematch' : 'Rematch'}</button>`; },
  draw() { const g = play.g; if (!live(g) || g.result) return; if (this.offered(g)) this.done(null, 'Draw by agreement', 'draw'); else g.offer = g.moves.length; this.push(); play.keep(); play.render(); },
  claim() { if (live(play.g) && !play.g.result && this.gone) { this.done(play.g.color, `${play.g.name} left the game`, 'gone'); this.push(); } },
  resign() { const g = play.g, early = g.moves.length < 2; if (!early && !confirm('Resign this game?')) return; if (g !== play.g || g.result) return; this.done(early ? null : g.color === 'w' ? 'b' : 'w', early ? 'You left before the game started' : 'You resigned', early ? 'cancel' : 'resign'); this.push(); },
  rematch() { const g = play.g; g.again = true; this.push(); play.keep(); if (g.theirs) return this.next(); play.render(); },
  next() { const o = play.g; this.push(); play.stop(); const g = play.g = { engine: 'friend', style: 'you', gid: o.gid, no: o.no + 1, name: o.name, color: o.color === 'w' ? 'b' : 'w', time: 0, startFen: START, moves: [], eval: null, result: null, date: Date.now() }; this.open(g, o.tc); },
  leave() { net.leave(); this.away = false; },
  /** Раз в секунду: нужна ли связь, жив ли соперник, пора ли напомнить о себе. */
  beat() { const g = play.g, on = live(g); if (on && (!g.result || (tab === 'play' && Date.now() - (this.shut ??= Date.now()) < 6e5))) { if (!g.result) this.shut = null; net.open(); net.enter(g.gid); if (Date.now() - (this.sent ?? 0) > 4000) this.push(); const a = Date.now() - this.seen > 14000, k = `${a}${this.gone}`; if (this.was !== k) { this.was = k; this.away = a; play.render(); } }
    else if (!net.wait && !net.join && !(tab === 'play' && !g && play.page === 'friend')) { if (on) this.away = true; net.close(); } },
};
const net = new Online({ changed: () => { if (tab === 'play' && !play.g && play.page === 'friend') play.render(); }, start: (g) => duel.start(g), game: (m) => duel.got(m), linked: () => duel.push(), fail: (t) => toast(t) });
if (live(play.g)) { duel.seen = Date.now(); if (play.g.result) play.g.again = play.g.theirs = false; }
setInterval(() => duel.beat(), 1000); for (const e of ['online', 'pageshow']) addEventListener(e, () => net.wake()); document.addEventListener('visibilitychange', () => { if (!document.hidden) net.wake(); }); addEventListener('pagehide', () => net.cancel());

const space = sky($('#sky canvas')), TABS = ['play', 'analysis', 'best', 'train'];
const tr = trainer({ board, evalbar, view, patch, esc, I, icon, store, sfx, still, on: () => tab === 'train' && pl.lib, pairs, reveal, START }); tr.knock = (m) => { board.fx(m); knock(m); };
const pl = planner({ board, evalbar, view, patch, esc, I, icon, store, sfx, on: () => tab === 'train' && !pl.lib, pairs, reveal, START, lib: { load: () => tr.load(), done: () => tr.known() } }); pl.knock = tr.knock;
setInterval(() => play.tick(), 100); addEventListener('pagehide', () => { if (play.g?.tc && !play.g.result && !live(play.g)) { clock.freeze(play.g, play.now.turn()); play.keep(); } });
if (play.g?.tc && play.g.at != null && !live(play.g)) play.g.at = Date.now(); // пока страница была закрыта, часы стояли
function toggles() { const on = settings.sound, sw = (e, v) => { e.classList.toggle('on', v); e.ariaChecked = v; }; $('#snd').innerHTML = I.snd(on && settings.vol) + (on ? 'Sound on' : 'Sound off'); $('#mix').innerHTML = `<i>${I.gear}</i><i>${I.snd(on && settings.vol)}</i>`;
  sw($('#mixer [data-act=sound]'), on); document.querySelectorAll('#mixer [data-sfx]').forEach((b) => { sw(b, settings.cats[b.dataset.sfx]); b.disabled = !on; }); $('#vol').value = settings.vol; $('#mixer output').textContent = settings.vol + '%'; $('#mixer').classList.toggle('off', !on);
  sw($('#evs'), settings.evalbar); sw($('#mos'), settings.motion); $('#evb').innerHTML = I.bars + (settings.evalbar ? 'Eval in game' : 'No eval'); $('#mot').innerHTML = I.wave + (settings.motion ? 'Animations' : 'No animations'); calm(!settings.motion); space.run(settings.motion); }
function setTab(t) { sfx.cut(); space.push((TABS.indexOf(t) - TABS.indexOf(tab)) * 7); an.pause(); an.hush(); if (t !== 'best') { bm.stop(); bm.halt(); } tr.sleep(); pl.sleep(); board.closePromo(); board.cancel(); board.sel = null; for (const o of [play, an]) o.all = false; tab = t; document.querySelectorAll('nav [data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === t)); if (t === 'play') { board.flip(play.g?.color === 'b'); play.render(); } else { if (t === 'train') { board.flip(false); pl.load(); if (pl.lib) tr.load(); } cur().render(); if (t === 'best') bm.nudge(300); bm.wake(); if (t === 'train') cur().wake(); } }
function nav(k) { const o = cur(); if (o === tr || o === pl) return; if (o === bm) return k === 'prev' && bm.undo(); if (!o.g) return; if (o === an) { an.pause(); an.stage = 'review'; } if (k === 'first') return o.jump ? o.jump(0) : o.go(0); if (k === 'last') return o.jump ? o.jump(1e4) : o.go(1e4); o.go(o.ply + (k === 'next' ? 1 : -1)); }
const copy = (t, ok) => navigator.clipboard.writeText(t).then(() => toast(ok, true), () => toast('The browser did not allow copying'));
const packed = (v) => { $('#packx').hidden = !v; }; pack.read().then((p) => packed(!!p));
const act = {
  packdrop: () => pack.drop().then(() => { sfx.reload(); packed(false); toast('Default sounds are back', true); }),
  start: () => play.start(), undo: () => play.undo(), hint: () => play.getHint(), flip: () => { if (tab === 'best' || tab === 'train') return; board.flip(); cur().render(); },
  evalbar: () => { settings.evalbar = !settings.evalbar; save(); toggles(); cur().render(); }, motion: () => { settings.motion = !settings.motion; save(); toggles(); },
  sound: () => { settings.sound = !settings.sound; save(); toggles(); mix(); if (settings.sound) sfx.load().then(() => sfx.play('move')); },
  friend: () => { play.page = 'friend'; play.render(); }, fcancel: () => { net.cancel(); play.render(); }, fdraw: () => duel.draw(), fclaim: () => duel.claim(), frematch: () => duel.rematch(),
  resign: () => { if (live(play.g)) return duel.resign(); play.stop(); play.view = null; play.end('loss', 'You resigned'); play.keep(); play.render(); sfx.cut(); sfx.play('end'); }, new: () => { sfx.cut(); play.stop(); { const l = play.g?.rung != null, f = live(play.g); if (f) duel.leave(); play.g = null; play.page = f ? 'friend' : l ? 'ladder' : 'new'; } play.view = null; play.keep(); play.render(); },
  ladder: () => { play.page = 'ladder'; play.render(); }, bmreview: () => bm.review(), yield: () => bm.review(true), climb: () => play.start(play.g.rung + 1, play.g.color === 'w' ? 'b' : 'w'), openings: () => tr.back(), tnext: () => tr.next(), tagain: () => tr.again(), tshow: () => tr.show(), tskip: () => tr.skip(), tplan: () => tr.plan(), tstart: () => tr.go(tr.after()), tmix: () => tr.mix(), rare: () => { tr.rare = true; tr.render(); }, allopen: () => { tr.all = true; tr.render(); },
  ptests: () => pl.tests(), plib: () => { pl.sleep(); pl.lib = true; tr.load(); tr.render(); }, plan0: () => { tr.sleep(); pl.lib = false; pl.home(); }, phome: () => pl.home(), pset: () => pl.setup(), papply: () => pl.apply(), plearn: () => pl.learn(), previse: () => pl.revise(), psim: () => pl.sim(), pnext: () => pl.next(), pagain: () => pl.again(), pshow: () => pl.show(), topenings: () => pl.back(), pmore: () => { pl.cut += 40; pl.render(); },
  newgame: () => { if (play.g?.result) { if (live(play.g)) duel.leave(); play.g = null; play.view = null; play.keep(); } play.page = 'new'; setTab('play'); }, games: () => { play.page = 'games'; play.render(); }, allgames: () => { cur().all = true; cur().render(); },
  rematch: () => { const g = play.g; if (g.rung != null) return play.start(g.rung, g.color === 'w' ? 'b' : 'w'); settings.tc = g.tc ?? (g.engine === 'human' ? '' : settings.tc); Object.assign(settings, { engine: g.engine, [g.engine === 'human' ? 'human' : 'sf']: g.style, elo: g.elo ?? settings.elo, time: g.time, color: g.color === 'w' ? 'b' : 'w' }); play.start(); },
  review: () => { const p = play.pgn(), id = String(play.g.date); setTab('analysis'); an.run(p, id); }, close: () => an.close(), toreport: () => { an.pause(); an.stage = 'report'; an.render(); }, toreview: () => { an.stage = 'review'; an.jump(0); },
  auto: () => an.toggle(), best: () => an.best(), leave: () => an.jump(an.ply), follow: () => an.follow(), share: () => copy(an.pgn, 'Game copied as PGN'), allstats: () => { an.more = !an.more; an.render(); if (an.more) setTimeout(() => $('[data-key=more]')?.scrollIntoView({ block: 'end', behavior: still() ? 'auto' : 'smooth' }), 30); },
  options: () => { an.pause(); an.from = an.g ? an.stage : 'report'; an.stage = 'options'; an.render(); }, optback: () => { an.stage = an.from ?? 'report'; an.render(); }, again: () => an.run(an.pgn, an.id),
  analyze: () => { const v = $('#pgn').value.trim(); if (!v) return toast('Paste a PGN first or pick a game from the list'); if (/^https?:\S+$/.test(v)) return toast('A link alone is not enough. Enter your username above or copy the PGN through Share.'); an.run(v); },
  maiaget: () => maia.get(), maiastop: () => maia.ctl?.abort(), maiadrop: () => maia.drop(),
  find: () => bm.start(), quit: () => bm.quit(), unedit: () => bm.undo(), copyfen: () => copy(bm.fen, 'FEN copied'),
  eraser: () => bm.pick('x'), clear: () => bm.edit(() => bm.put('8/8/8/8/8/8/8/8 w - - 0 1')), initial: () => bm.edit(() => bm.put(START)),
};
const box = (at) => at ? settings[at] : settings, NUM = ['time', 'speed', 'arrows'];
document.addEventListener('click', (e) => {
  const gr = e.target.closest('.graph'); if (gr) { const r = gr.getBoundingClientRect(); an.pause(); an.stage = 'review'; return an.jump(Math.round((e.clientX - r.left) / r.width * an.g.moves.length)); }
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.tab) setTab(d.tab);
  else if (d.queue) { save(); net.queue(d.queue, settings.nick); } else if (d.join) net.to(d.join, settings.nick ?? '');
  else if (d.rung) { const p = store.get('ladder', lad.fresh()); play.start(+d.rung, (p.tries[d.rung] ?? 0) % 2 ? 'b' : 'w'); }
  else if (d.plan) pl.choose(...d.plan.split(':')); else if (d.prep) pl.open(d.prep); else if (d.study) pl.study(d.study); else if (d.exam) { const [id, all] = d.exam.split(':'); pl.exam(id, +all); } else if (d.forget) pl.forget(d.forget); else if (d.libtest) { pl.sleep(); pl.lib = true; tr.pick(...d.libtest.split('|')); tr.mix(); } else if (d.libforget) { const [n, s] = d.libforget.split('|'); if (confirm(`Learn the ${n} again from the start? Your progress in it will be cleared.`)) { tr.wipe(n, s); pl.sleep(); pl.lib = true; tr.pick(n, s); } } else if (d.pline) pl.line(d.pline); else if (d.open) tr.pick(d.open, tr.got(d.open, 'w').size && !tr.got(d.open, 'b').size ? 'w' : tr.got(d.open, 'b').size && !tr.got(d.open, 'w').size ? 'b' : undefined); else if (d.line) tr.go(tr.L[d.line]); else if (d.train) { if (tr.side !== d.train) tr.pick(tr.o.name, d.train); }
  else if (d.sfx) { const v = settings.cats[d.sfx] = !settings.cats[d.sfx]; save(); toggles(); mix(); if (v) sfx.play({ moves: 'move', events: 'start' }[d.sfx]); } // включили — сразу слышно, о чём речь
  else if (d.set) { box(d.in)[d.set] = NUM.includes(d.set) ? +d.v : d.v; if (d.set === 'engine') play.page = 'new'; save(); if (tab === 'best') { bm.stop(); bm.res = null; } cur().render(); bm.wake(); }
  else if (d.toggle) { settings.an[d.toggle] = !settings.an[d.toggle]; save(); an.render(); }
  else if (d.nav) nav(d.nav); else if (d.vi) an.toLine(+d.vi); else if (d.ply) { if (tab === 'play') play.go(+d.ply); else if (tab === 'analysis') { an.pause(); an.jump(+d.ply); } } else if (d.cc) an.run(an.list[d.cc].pgn); else if (d.hist) past.open(d.hist);
  else if (d.side) { bm.choose(d.side); }
  else if (d.castle) { bm.edit(() => { bm.rights = bm.fen.split(' ')[2].includes(d.castle) ? bm.rights.replace(d.castle, '') : bm.rights + d.castle; }, false); }
  else if (d.brush) { if (!e.detail) bm.pick(d.brush); } // с клавиатуры; мышь и палец ловит pointerdown
  else if (d.act) act[d.act]();
});
document.addEventListener('input', (e) => { if (e.target.id === 'elo') { box(e.target.dataset.in).elo = +e.target.value; $('.eloRow output').textContent = e.target.value; } else if (e.target.id === 'nick') { settings.nick = clean(e.target.value); save(); } else if (e.target.id === 'opq') { tr.q = e.target.value; $('#oplist').innerHTML = tr.rows(); } else if (e.target.id === 'vol') { settings.vol = +e.target.value; settings.sound = true; toggles(); mix(); } });
document.addEventListener('change', (e) => { const t = e.target;
  if (t.id === 'packf') { const f = t.files[0]; t.value = ''; if (f) pack.save(f, sfx.NAMES).then((p) => { sfx.reload(); packed(true); toast('Your sounds are on', true); }).catch((e) => toast(e.message)); return; }
  if (t.id === 'vol') { save(); return sfx.play('move', { wait: 90 }); } // отпустили ползунок — слышно новую громкость
  if (['elo', 'time', 'pace', 'tc'].includes(t.id)) { box(t.dataset.in)[t.id] = t.id === 'tc' ? t.value : +t.value; save(); if (tab === 'best') { bm.stop(); bm.res = null; } cur().render(); bm.wake(); }
  else if (t.id === 'fen') { const v = t.value; if (parse(v)) { bm.edit(() => { bm.put(v); bm.side = bm.turn; }, false); } else toast('This is not a valid FEN'); t.value = bm.fen; }
  else if ('month' in t.dataset) an.load(t.value); });
document.addEventListener('submit', (e) => { e.preventDefault(); settings.user = $('#user').value.trim(); save(); an.load(); });
document.addEventListener('keydown', (e) => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (e.key === 'Escape') { board.closePromo(); board.cancel(); play.dropPre(); if (bm.brush) { bm.brush = null; bm.render(); } return; } const k = { ArrowLeft: 'prev', ArrowRight: 'next', ArrowUp: 'first', ArrowDown: 'last' }[e.key]; if (k) { e.preventDefault(); nav(k); } else if (e.key === 'f' || e.key === 'а') act.flip(); else if ((e.key === 'm' || e.key === 'ь') && !e.repeat) act.sound(); });
toggles();
try { info = await getJson(await call('/api/info')); label(); } catch (e) { toast('The engine did not start: ' + e.message); $('#engine').textContent = 'The engine is not running'; }
// Сайт обновился, а страница или чёрное окно ещё старые: говорим, что сделать, а не показываем смесь старого с новым.
const OLD = 'The site was updated. Close its black window and open the site again from the desktop.';
async function fresh() { if (document.hidden || !info.page) return; const v = await getJson(await call('/api/version')).catch(() => null); if (v && (v.page !== info.page || v.build !== info.build)) toast('The site was updated. Reload the page to get the new version.', true, 12000); }
if (info.engine && !info.build) toast(OLD, false, 30000); document.addEventListener('visibilitychange', fresh);
// Законченная партия из расширения для Chrome (папка extension): ходы лежат после # и никуда с устройства не уходят.
function arrive() {
  const m = /^#review=([\w-]{8,60000})$/.exec(location.hash); if (!m) return; history.replaceState(null, '', location.pathname + location.search);
  try {
    const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), (x) => x.charCodeAt(0)))), h = o.h ?? {}, fen = typeof h.FEN === 'string' ? h.FEN : START, c = new Chess(fen);
    if (!Array.isArray(o.m) || !o.m.length || o.m.length > 1200) throw 0;
    for (const k of ['Event', 'Site', 'Date', 'White', 'Black', 'Result', 'WhiteElo', 'BlackElo', 'TimeControl', 'Termination']) if (h[k] != null) c.setHeader(k, String(h[k]).replace(/["\\\[\]\r\n]/g, '').slice(0, 120));
    o.m.forEach((u, i) => { c.move(mv(String(u))); if (Number.isFinite(o.t?.[i])) c.setComment(clock.pgnClock(o.t[i] * 100)); });
    setTab('analysis'); an.run(c.pgn(), null, o.low === 'b' ? 'b' : 'w');
  } catch { toast('Could not read this game'); }
}
addEventListener('hashchange', arrive);
if (info.engine) { setTab('play'); play.think(); arrive(); }
