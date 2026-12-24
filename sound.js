// Звук. Единственное место на сайте, которое что-то играет. Файлы режет test/sound.mjs из записи звуков chess.com, они играются как есть.
// Один ход — один звук. Звук привязан к событиям партии, а не к перерисовке. Опоздавший не играется никогда: лучше тишина, чем стук не вовремя.
const BANK = { move: 'moves', opponent: 'moves', capture: 'moves', castle: 'moves', check: 'moves', promote: 'moves', premove: 'moves', start: 'events', end: 'events' }; // звук → какой переключатель им управляет
const LATE = 150, VOICES = 10; // мс: насколько можно опоздать; сколько звуков сразу
import { read } from './pack.js';
export const NAMES = Object.keys(BANK);
export function reload() { loading = null; load(); }
const buf = {}, live = new Set();
let ctx = null, bus = null, ready = null, opt = { on: true, vol: 90, cats: {} }, loading = null, rest = 0, epoch = 0;

const level = () => opt.on ? (opt.vol / 100) ** 2 * 1.2 : 0;
// Файлы раскладываются в память сразу, без разрешения браузера: к первому ходу всё готово.
export const load = () => loading ??= (async () => {
  const dec = new OfflineAudioContext(2, 1, 48000), own = await read();
  await Promise.all(Object.keys(BANK).map(async (k) => { try { const r = own?.[k] ? null : await fetch(`./sound/${k}.wav`); if (!r || r.ok) buf[k] = await dec.decodeAudioData(r ? await r.arrayBuffer() : own[k].slice(0)); } catch { /* без одного файла остальное играет */ } }));
})();
// Браузер разрешает звук только после нажатия, поэтому выход создаётся в первом же нажатии и оживляется в следующих, если система его усыпила.
// Сам выход создаётся заранее, пока страница свободна: это четверть секунды, и на первом ходу она была бы заметна.
let made, woke = false; // woke — уже звучали: самому первому звуку прощаем задержку, пока просыпается звуковая карта
function make() {
  if (made) return made; const ctx = new AudioContext({ latencyHint: 'interactive' }), bus = ctx.createGain(); bus.gain.value = level();
  // Страховка от перегруза: до 0.8 сигнал проходит нетронутым, выше мягко скругляется.
  const c = new Float32Array(4097), s = ctx.createWaveShaper(); for (let i = 0; i < c.length; i++) { const x = i / 2048 - 1, a = Math.abs(x) * 2; c[i] = Math.sign(x) * (a < .8 ? a : .8 + .19 * Math.tanh((a - .8) / .19)); } s.curve = c;
  const half = ctx.createGain(); half.gain.value = .5; bus.connect(half).connect(s).connect(ctx.destination); return made = { ctx, bus };
}
if (typeof document !== 'undefined') addEventListener('load', () => setTimeout(() => { if (opt.on) try { make(); } catch {} }, 400));
function wake() {
  if (!opt.on || navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  if (!ctx) { ({ ctx, bus } = make()); bus.gain.value = level(); }
  clearTimeout(rest); if (ctx.state !== 'running') ready = ctx.resume().catch(() => {});
}
if (typeof addEventListener === 'function') {
  for (const e of ['pointerdown', 'pointerup', 'keydown', 'click']) addEventListener(e, wake, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && ctx) wake(); });
  addEventListener('pagehide', () => { epoch++; for (const v of [...live]) fade(v, 12); ctx?.suspend(); });
}

function fade(v, ms) { const t = ctx.currentTime; live.delete(v); if (v.from > t) return v.s.stop(); v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, ms / 4000); v.s.stop(t + ms / 1000); }
// Снять всё, что ещё не прозвучало: позиция уже другая. То, что уже звучит, короткое и доигрывает само.
export function cut() { epoch++; if (ctx) for (const v of [...live]) if (v.from > ctx.currentTime) fade(v, 12); }

export function play(k, { wait = 0, vol = 1 } = {}) {
  if (!BANK[k] || !opt.on || !opt.vol || opt.cats[BANK[k]] === false || !ctx) return; const due = performance.now() + wait, mine = epoch;
  const go = () => {
    const late = performance.now() - due, b = buf[k]; if (!b || late > (woke ? LATE : 500) || mine !== epoch || !opt.on || ctx.state !== 'running') return;
    woke = true; if (live.size >= VOICES) fade(live.values().next().value, 30);
    const s = ctx.createBufferSource(), g = ctx.createGain(), lag = Math.min(.12, ctx.outputLatency || ctx.baseLatency || 0); // стук слышен вместе с касанием, а не после него
    s.buffer = b; g.gain.value = vol; s.connect(g).connect(bus);
    const v = { s, g, from: ctx.currentTime + Math.max(0, -late / 1000 - lag) }; live.add(v); s.onended = () => { live.delete(v); s.disconnect(); g.disconnect(); }; s.start(v.from);
  };
  ctx.state === 'running' ? go() : ready?.then(go);
}
// Листание готовой партии: зажатая стрелка звучит тише и не чаще, чем слышно. null — этот шаг пропустить.
let turned = 0;
function flick() { const now = performance.now(), d = now - turned; if (d < 75) return null; turned = now; return d < 220 ? .6 : 1; }
// mine — ход того, кто сидит снизу; end — партия этим ходом закончилась; wait — через сколько мс фигура коснётся доски; flip — листание.
export function move(m, { mine = true, end = false, wait = 0, flip = false } = {}) {
  const vol = flip ? flick() : 1; if (vol === null) return;
  play(/[+#]/.test(m.san) ? 'check' : m.promotion ? 'promote' : /^O-O/.test(m.san) ? 'castle' : m.captured ? 'capture' : mine ? 'move' : 'opponent', { wait, vol });
  if (end || m.san.includes('#')) play('end', { wait: wait + 190 });
}
// Шаг назад по партии.
export function back() { const vol = flick(); if (vol !== null) play('move', { vol }); }
export function setup({ on, vol, cats }) {
  opt = { on: !!on, vol: Math.max(0, Math.min(100, +vol || 0)), cats: { ...cats } }; load(); if (on) wake();
  if (!ctx) return; const t = ctx.currentTime; bus.gain.cancelScheduledValues(t); bus.gain.setTargetAtTime(level(), t, on ? .025 : .004); // без щелчка и скачка
  clearTimeout(rest); if (!on) { epoch++; for (const v of [...live]) fade(v, 20); rest = setTimeout(() => { if (!opt.on) ctx.suspend(); }, 80); }
}
