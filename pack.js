// Свои звуки: файл-набор лежит только в этом браузере, в интернет он не попадает.
const db = (mode, f) => new Promise((ok, no) => { const o = indexedDB.open('sounds', 1); o.onupgradeneeded = () => o.result.createObjectStore('s'); o.onerror = () => no(o.error); o.onsuccess = () => { const t = o.result.transaction('s', mode), r = f(t.objectStore('s')); t.oncomplete = () => { o.result.close(); ok(r.result); }; t.onabort = t.onerror = () => no(t.error); }; });
export const read = () => db('readonly', (s) => s.get('pack')).catch(() => null);
export const drop = () => db('readwrite', (s) => s.delete('pack'));
/** Разбирает файл и проверяет, что в нём действительно звуки. */
export async function save(file, names) {
  if (file.size > 5e6) throw new Error('This file is too large for a sound pack'); let j; try { j = JSON.parse(await file.text()); } catch { throw new Error('This is not a sound pack file'); }
  const out = {}, dec = new OfflineAudioContext(2, 1, 48000); for (const k of names) if (typeof j.sounds?.[k] === 'string') { const b = Uint8Array.from(atob(j.sounds[k]), (c) => c.charCodeAt(0)).buffer; await dec.decodeAudioData(b.slice(0)); out[k] = b; }
  if (!Object.keys(out).length) throw new Error('This is not a sound pack file'); await db('readwrite', (s) => s.put(out, 'pack')); return out;
}
