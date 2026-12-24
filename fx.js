// Частицы: один холст поверх доски, живёт только пока есть что рисовать. Единица длины — клетка, время — секунды.
// Повод даёт ход партии (см. Board.fx), а не картинка, поэтому лишних вспышек при отмене и перемотке назад нет.
import { still } from './motion.js';
const R = (a, b) => a + Math.random() * (b - a), PAD = 1, MAX = 240, sprites = new Map();
const MEN = { w: ['#fffdf8', '#dbd2dd', '#4a4056'], b: ['#5d536b', '#393340', '#1b1820'] };

function sprite(kind, color) { // четырёхлучевой блик рисуется один раз
  const key = kind + color; if (sprites.has(key)) return sprites.get(key);
  const c = document.createElement('canvas'), n = c.width = c.height = 96, g = c.getContext('2d'), m = n / 2; g.translate(m, m);
  const glow = (r, stops) => { const f = g.createRadialGradient(0, 0, 0, 0, 0, r); stops.forEach(([o, a]) => { g.globalAlpha = 1; f.addColorStop(o, `color-mix(in srgb,${color} ${a * 100}%,transparent)`); }); g.fillStyle = f; g.fillRect(-m, -m, n, n); };
  {
    glow(m * .62, [[0, .75], [.4, .25], [1, 0]]);
    const star = (r, w, fill) => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? w : r; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); g.fillStyle = fill; g.fill(); };
    star(m * .96, m * .13, color); star(m * .6, m * .1, '#fff');
  }
  sprites.set(key, c); return c;
}

export class Fx {
  constructor(board) {
    this.cv = document.createElement('canvas'); this.cv.className = 'fx'; this.cv.setAttribute('aria-hidden', 'true'); board.append(this.cv);
    this.board = board; this.g = this.cv.getContext('2d'); this.ps = [];
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.clear(); });
  }
  // Первый рисунок на холсте стоит ~150 мс (видеокарта готовит шейдеры): платим сразу после загрузки, почти прозрачными частицами
  warm() {
    if (this.ps.length || document.hidden) return; const add = this.add; this.add = (p) => add.call(this, { ...p, wait: 0, alpha: .006, life: .12 });
    this.shards(4, 4, 'w', 2, 0, 0); this.embers(4, 4, ['#ff8a2e'], 2, 0); this.ring(4, 4, '#ffcf3f', 1, 0);
    for (const c of ['#ffcf3f', '#ffe58a', '#ffb01f', '#fff4c2']) this.glints(4, 4, [c], 1, 0);
    delete this.add;
  }
  clear() { this.ps.length = 0; this.g.clearRect(0, 0, this.cv.width, this.cv.height); }
  add(p) { if (this.ps.length < MAX) this.ps.push({ vx: 0, vy: 0, g: 0, drag: 1.5, rot: R(0, 6.3), vr: 0, alpha: 1, grow: 0, ...p, age: -(p.wait ?? 0) }); }
  many(n, f) { for (let i = 0; i < n; i++) this.add(f(i / n)); this.run(); }
  run() {
    if (this.raf || !this.ps.length) return;
    const q = this.q = this.board.clientWidth / 8, d = this.d = Math.min(2, devicePixelRatio || 1), n = Math.round(q * (8 + 2 * PAD) * d); if (this.cv.width !== n) this.cv.width = this.cv.height = n;
    let t = performance.now(); const step = (now) => { const dt = Math.min(.034, Math.max(0, now - t) / 1000); t = now; this.tick(dt); this.raf = this.ps.length ? requestAnimationFrame(step) : 0; };
    this.raf = requestAnimationFrame(step);
  }
  tick(dt) {
    const { g, q, d } = this; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.cv.width, this.cv.height);
    let live = 0;
    for (const p of this.ps) {
      p.age += dt; if (p.age >= p.life) continue; this.ps[live++] = p; if (p.age < 0) continue;
      const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy = p.vy * k + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      const u = p.age / p.life, s = p.size * (1 + p.grow * u) * q * d; g.setTransform(1, 0, 0, 1, (p.x + PAD) * q * d, (p.y + PAD) * q * d);
      if (p.kind === 'shard') { // осколок кувыркается: ширина и оттенок следуют за поворотом
        const c = Math.cos(p.age * p.spin + p.rot); g.globalAlpha = p.alpha * Math.min(1, (1 - u) * 2.6); g.rotate(p.rot); g.scale(1, Math.max(.16, Math.abs(c)));
        g.beginPath(); for (const [a, b] of p.shape) g.lineTo(a * s, b * s); g.closePath(); g.fillStyle = c > 0 ? p.color[0] : p.color[1]; g.fill(); g.strokeStyle = p.color[2]; g.lineWidth = Math.max(1, s * .1); g.stroke();
      } else if (p.kind === 'ring') { g.globalAlpha = p.alpha * (1 - u) ** 1.6; g.beginPath(); g.arc(0, 0, s * (1 - (1 - u) ** 3), 0, 6.2832); g.strokeStyle = p.color; g.lineWidth = q * d * .09 * (1 - u) + .5; g.stroke(); }
      else if (p.kind === 'spark') { g.globalAlpha = p.alpha * (1 - u); g.rotate(Math.atan2(p.vy, p.vx)); const l = s * (1 + Math.hypot(p.vx, p.vy) * .9), f = g.createLinearGradient(-l, 0, s, 0); f.addColorStop(0, 'transparent'); f.addColorStop(1, p.color); g.fillStyle = f; g.beginPath(); g.moveTo(-l, 0); g.lineTo(0, -s * .45); g.arc(0, 0, s * .45, -1.57, 1.57); g.closePath(); g.fill(); }
      else { const glint = p.kind === 'glint', z = glint ? s * Math.sin(Math.min(1, u * 1.15) * Math.PI) ** .7 : s; g.globalAlpha = p.alpha * (glint ? 1 : (1 - u) ** 1.4); if (glint) g.rotate(p.rot * .12); if (z > .5) g.drawImage(sprite(p.kind, p.color), -z, -z, z * 2, z * 2); }
    }
    this.ps.length = live; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
  }
  // ── Готовые эффекты: x,y — центр клетки, wait — секунды до касания ──
  shards(x, y, side, n, dir, wait, power = 1) {
    this.many(n, () => { const a = dir + R(-1.15, 1.15), v = R(1.4, 5) * power; return { kind: 'shard', wait, x: x + R(-.14, .14), y: y + R(-.12, .2), vx: Math.cos(a) * v, vy: Math.sin(a) * v - R(.6, 2.2), g: 11, drag: 1.7, vr: R(-7, 7), spin: R(6, 17), life: R(.42, .8), size: R(.055, .135), color: MEN[side], shape: [[-1, R(-.8, 0)], [R(-.3, .5), -1], [1, R(-.3, .5)], [R(-.4, .4), 1]] }; });
  }
  glints(x, y, colors, n, wait, { up = .5, speed = 2.4, size = .2 } = {}) { this.many(n, (t) => { const a = t * 6.283 + R(-.3, .3), v = R(.45, 1) * speed; return { kind: 'glint', wait: wait + R(0, .16), x: x + Math.cos(a) * .22, y: y + Math.sin(a) * .22, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, g: -.25, drag: 2.7, life: R(.5, 1.05), size: R(.45, 1) * size, color: colors[Math.random() * colors.length | 0] }; }); }
  embers(x, y, colors, n, wait) { this.many(n, () => ({ kind: 'spark', wait: wait + R(0, .3), x: x + R(-.35, .35), y: y + R(0, .4), vx: R(-.5, .5), vy: R(-2.4, -.8), g: -.9, drag: .8, life: R(.6, 1.25), size: R(.05, .1), color: colors[Math.random() * colors.length | 0] })); }
  ring(x, y, color, size, wait, alpha = .85) { this.many(1, () => ({ kind: 'ring', wait, x, y, size, life: .55, color, alpha })); }

  // Частицы есть только у превращения и мата. m — ход chess.js, at(sq) — центр клетки, at.king(цвет) — центр короля
  move(m, at, { wait = 0 } = {}) {
    const mate = m.san.includes('#'); if ((!m.promotion && !mate) || still() || document.hidden) return; wait /= 1000;
    if (m.promotion) { const [x, y] = at(m.to); this.ring(x, y, '#ffcf3f', 1, wait + .08); this.glints(x, y, ['#ffcf3f', '#ffe58a', '#ffb01f'], 16, wait + .08, { up: 1.3, speed: 2.8, size: .24 }); }
    if (mate) {
      const foe = m.color === 'w' ? 'b' : 'w', k = at.king(foe), w = at.king(m.color); if (!k || !w) return;
      this.ring(...k, '#ff4433', 1.9, wait + .05); this.shards(...k, foe, 16, -1.57, wait + .05, 1.15); this.embers(...k, ['#ff3b2a', '#ff8a2e', '#ffc04a'], 30, wait + .1); this.glints(...w, ['#ffcf3f', '#ffe58a', '#fff4c2'], 16, wait + .3, { up: 1.1, speed: 2.7, size: .24 });
    }
  }
}
