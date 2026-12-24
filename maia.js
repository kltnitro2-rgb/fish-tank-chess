// Maia на сайте: по желанию скачивается на устройство и работает без интернета. Сеть выполняется прямо в потоке brain.js.
// Телефону и слабому компьютеру — модель поменьше: она отвечает в несколько раз быстрее, а рейтинг настраивается так же.
import { net } from './human.js';
const BOX = 'maia-1'; // имя не начинается с fish-: обновление сайта эту копию не удаляет
const small = /Mobi|Android|iPhone|iPad/.test(navigator.userAgent) || (navigator.hardwareConcurrency || 4) <= 4 || (navigator.deviceMemory || 8) <= 4 || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const WASM = ['ort-wasm-simd-threaded.wasm', '4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d', 14848852], NET = small ? ['maia3-5m.fp16.onnx', 'ca22fc3031975932e693f9758149302efc177749165443ed52de828add8864fa', 10755531] : ['maia3-23m.fp16.onnx', 'c093e4c54ead1ca51a4a52135c0f21f64b8639a0469d128fea0d0cdeb6fac1c7', 45790054], ALL = [WASM, NET], url = (f) => new URL('./maia/' + f, location.href).href;
export const size = ALL.reduce((n, f) => n + f[2], 0);
export const have = async () => { try { const c = await caches.open(BOX); for (const f of ALL) if (!await c.match(url(f[0]))) return false; return true; } catch { return false; } };
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
export async function get(signal, tell) {
  const c = await caches.open(BOX); let done = 0, last = 0; navigator.storage?.persist?.().catch(() => {});
  for (const [f, sum, n] of ALL) {
    if (await c.match(url(f))) { tell({ got: done += n }); continue; }
    let r; try { r = await fetch(url(f), { signal }); } catch (e) { if (signal.aborted) throw e; throw new Error('The download stopped. Check your internet connection.'); }
    if (!r.ok) throw new Error('The download failed, error ' + r.status); const buf = new Uint8Array(n); let k = 0;
    try { for (const rd = r.body.getReader(); ;) { const { done: end, value } = await rd.read(); if (end) break; if (k + value.length > n) throw new Error('size'); buf.set(value, k); k += value.length; if (Date.now() - last > 120) { last = Date.now(); tell({ got: done + k }); } } } catch (e) { if (signal.aborted) throw e; throw new Error('The download stopped. Try again.'); }
    if (k !== n || hex(await crypto.subtle.digest('SHA-256', buf)) !== sum) throw new Error('The file was damaged on the way. Try again.');
    try { await c.put(url(f), new Response(buf, { headers: { 'content-type': 'application/octet-stream' } })); } catch { throw new Error('Not enough free space on this device'); }
    tell({ got: done += n });
  }
}
let ses = null;
export async function drop() { const s = await ses?.catch(() => null); ses = null; s?.s.release?.(); await caches.delete(BOX); }
const open = () => ses ??= (async () => {
  if (!await have()) throw new Error('Download Maia first'); const c = await caches.open(BOX), rd = async (f) => new Uint8Array(await (await c.match(url(f[0]))).arrayBuffer()), ort = await import('./maia/ort.js');
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = await rd(WASM); return { ort, s: await ort.InferenceSession.create(await rd(NET), { graphOptimizationLevel: 'basic', logSeverityLevel: 3, executionProviders: ['wasm'] }) };
})().catch((e) => { ses = null; throw e; });
net(async (T, H, n, self, oppo) => {
  const { ort, s } = await open(), t = (d, ...dims) => new ort.Tensor('float32', d, dims), all = { tokens: t(T, n, 64, 12), history: t(H, n, 64, 96), elo_self: t(new Float32Array(n).fill(self), n), elo_oppo: t(new Float32Array(n).fill(oppo), n) };
  const r = await s.run(Object.fromEntries(s.inputNames.map((k) => [k, all[k]]))); return { L: r.logits_move.data, V: r.logits_value.data };
});
