// Вместо сервера: те же запросы /api/…, но отвечает поток прямо на этом устройстве.
let w = null, n = 0; const jobs = new Map(), enc = new TextEncoder();
const stopErr = () => new DOMException('aborted', 'AbortError');
function boot() {
  w = new Worker('./brain.js', { type: 'module' });
  w.onmessage = ({ data: m }) => { const j = jobs.get(m.id); if (j) j[m.t](m.v); };
  w.onerror = (e) => { e.preventDefault?.(); w.terminate(); w = null; for (const j of [...jobs.values()]) j.fail('The engine stopped. Try again.'); };
}
/** Как fetch: Response с готовым JSON или потоком строк; при отмене — AbortError. */
export function call(url, { body, signal } = {}) {
  return new Promise((ok, no) => {
    if (signal?.aborted) return no(stopErr()); if (!w) boot();
    const id = ++n; let c = null, over = false;
    const end = () => { over = true; jobs.delete(id); signal?.removeEventListener('abort', stop); };
    const stop = () => { if (over) return; w?.postMessage({ id, abort: true }); end(); c ? c.error(stopErr()) : no(stopErr()); };
    jobs.set(id, {
      line: (v) => { if (!c) { const s = new ReadableStream({ start(k) { c = k; }, cancel: () => { if (!over) { w?.postMessage({ id, abort: true }); end(); } } }); ok(new Response(s)); } c.enqueue(enc.encode(JSON.stringify(v) + '\n')); },
      json: (v) => { end(); ok(Response.json ? Response.json(v) : new Response(JSON.stringify(v))); },
      done: () => { end(); c ? c.close() : ok(new Response('')); },
      fail: (v) => { end(); if (c) { c.enqueue(enc.encode(JSON.stringify({ type: 'error', error: v }) + '\n')); c.close(); } else ok(new Response(JSON.stringify({ error: v }), { status: 400 })); },
    });
    signal?.addEventListener('abort', stop, { once: true });
    const u = new URL(url, 'http://x'); w.postMessage({ id, path: u.pathname, q: Object.fromEntries(u.searchParams), b: body ? JSON.parse(body) : {} });
  });
}
// Телефон или слабый компьютер: небо рисуется один раз и стоит, батарея и процессор остаются движку.
export const weak = matchMedia('(pointer:coarse)').matches || (navigator.hardwareConcurrency || 4) <= 4 || (navigator.deviceMemory || 8) <= 4;
if ('serviceWorker' in navigator && isSecureContext) addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
