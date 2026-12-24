// Дебютная база: names.json — дебюты с названиями, popular.bin — отпечатки популярных позиций по 4 байта (на ноутбуке по 8). Грузится в фоне; без неё сайт работает, просто не узнаёт дебюты.
export const key = (fen) => fen.split(' ', 3).join(' ');
export function low(s) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } return (Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909)) >>> 0; }
let names = [], NAMED = new Map(), POP = new Uint32Array(0), PPL = {};
export const loaded = Promise.all([fetch('./names.json').then((r) => r.json()).then((j) => { names = j.names; NAMED = new Map(Object.entries(j.pos)); }).catch(() => {}), fetch('./popular.bin').then((r) => r.ok ? r.arrayBuffer() : new ArrayBuffer(0)).then((b) => { POP = new Uint32Array(b); }).catch(() => {}), fetch('./people.json').then((r) => r.json()).then((j) => { PPL = j; }).catch(() => {})]);
export const people = (fen) => PPL[low(key(fen)).toString(36)] ?? null;
function known(k) { const h = low(k); let a = 0, b = POP.length - 1; while (a <= b) { const m = a + b >> 1; if (POP[m] === h) return true; if (POP[m] < h) a = m + 1; else b = m - 1; } return false; }
export const popular = (fen) => known(key(fen));
export const bookName = (fen) => names[NAMED.get(key(fen))] ?? null;
export function bookTrail(moves) { let run = true, name = null; return moves.map((m) => { const k = key(m.after), line = NAMED.has(k); run &&= line || known(k); name = names[NAMED.get(k)] ?? name; return { line, run, name }; }); }
