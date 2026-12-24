// Единый язык движения. Числа и кривые живут в style.css (:root), здесь только доступ к ним из JS.
const css = getComputedStyle(document.documentElement), ms = (n) => parseFloat(css.getPropertyValue(n)), str = (n) => css.getPropertyValue(n).trim();
export const T = { fast: ms('--t-fast'), base: ms('--t-base'), drop: ms('--t-drop'), back: ms('--t-back'), turn: ms('--t-turn') };
export const EASE = { out: str('--out'), glide: str('--glide'), spring: str('--spring') };
// Спокойный режим включается кнопкой на сайте. Системную просьбу «меньше движения» сайт сам не применяет:
// в Windows она у владельца включена для всего сразу, а здесь анимации он попросил отдельно.
const root = document.documentElement;
export const calm = (v) => root.classList.toggle('calm', v);
export const still = () => root.classList.contains('calm');
// Дальше путь: чуть дольше, но не дольше 280 мс, чтобы игра не казалась вязкой.
export const glideTime = (squares) => still() ? 0 : Math.min(280, 175 + squares * 18);
export const anim = (el, frames, o) => still() ? null : el.animate(frames, { easing: EASE.out, ...o });
// Убирает элемент плавно. Таймер, а не событие конца анимации: он срабатывает и в фоновой вкладке, призраков не остаётся.
export function leave(el, { delay = 0, duration = T.fast, to = {} } = {}) {
  if (still()) { el.remove(); return 0; }
  el.animate([{ opacity: 0, ...to }], { delay, duration, easing: EASE.out, fill: 'forwards' });
  return setTimeout(() => el.remove(), delay + duration + 20);
}

// Точечное обновление разметки: старые узлы остаются на месте, поэтому живут hover, нажатия, фокус, прокрутка и переходы,
// а анимация появления играет только у того, что действительно появилось.
const keyOf = (n) => { if (n.nodeType !== 1) return n.nodeName; const d = n.dataset; return n.nodeName + ':' + (d.key ?? (d.set && d.set + d.v) ?? d.act ?? d.ply ?? d.nav ?? (n.id || (n.getAttribute('class') || '').split(' ').find((c) => c && c !== 'on') || '')); };
const next = (n) => { while (n?._out) n = n.nextSibling; return n; };
function drop(n) { if (n.dataset?.exit != null && !still()) { n._out = true; leave(n, { to: { scale: 0.92 } }); } else n.remove(); }
function morph(a, b) {
  let cur = next(a.firstChild);
  for (const n of [...b.childNodes]) {
    const k = keyOf(n); let m = cur; while (m && (m._out || keyOf(m) !== k)) m = m.nextSibling;
    if (!m) { a.insertBefore(n, cur); continue; }
    while (cur !== m) { const x = next(cur.nextSibling); drop(cur); cur = x; }
    if (m.nodeType !== 1) { if (m.nodeValue !== n.nodeValue) m.nodeValue = n.nodeValue; }
    else {
      for (const { name, value } of n.attributes) if (m.getAttribute(name) !== value) m.setAttribute(name, value);
      for (const { name } of [...m.attributes]) if (!n.hasAttribute(name)) m.removeAttribute(name);
      if (!n.dataset.memo) morph(m, n);
    }
    cur = next(m.nextSibling);
  }
  while (cur) { const x = next(cur.nextSibling); drop(cur); cur = x; }
}
const parse = (html) => { const t = document.createElement('template'); t.innerHTML = html; return document.importNode(t.content, true); };
// Длинный список ходов при перелистывании тот же самый, меняется только выделенный ход. Поэтому список лежит отдельно:
// совпал с прошлым — не трогаем, а выделение (data-now) переставляем сами.
const memos = new Map(); let mid = 0;
export function memo(html) { let id = memos.get(html); if (!id) { if (memos.size > 40) memos.delete(memos.keys().next().value); memos.set(html, id = String(++mid)); } return id; }
export function patch(el, html) {
  if (el._html === html) return; el._html = html; morph(el, parse(html));
  for (const e of el.querySelectorAll('[data-memo]')) {
    const { memo: id, now } = e.dataset, fresh = e._memo !== id; if (fresh) { for (const [h, i] of memos) if (i === id) { morph(e, parse(h)); break; } e._memo = id; }
    if (fresh || e._now !== now) { e.querySelector('[data-ply].on')?.classList.remove('on'); e.querySelector(`[data-ply="${now}"]`)?.classList.add('on'); e._now = now; }
  }
}
