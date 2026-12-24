// Звёздное небо за сайтом. Рисуется в отдельном потоке (этот же файл запускается как Worker), поэтому доска и движок его не ждут.
// Звёзды лежат на разной глубине: ближние крупнее, летят быстрее и сильнее отвечают на мышь — отсюда ощущение объёма.
const R = (a, b) => a + Math.random() * (b - a), TAU = Math.PI * 2, M = 90; // M — запас за краем экрана, там звёзды незаметно переходят на другую сторону
const TINT = [['#ffffff', 5], ['#e9dcff', 5], ['#cfb4f2', 3], ['#bccbff', 2], ['#ffdfc0', 1]], BAG = TINT.flatMap(([c, n]) => Array(n).fill(c));

// Все картинки лежат на одном листе, и видеокарта рисует всё небо одной командой: процессор только считает координаты.
const SHEET = { cloud: [0, 0, 256, 256], big: [272, 0, 96, 96], small: [384, 0, 32, 32], tail: [272, 128, 256, 16] }, SW = 544, SH = 256, N = 11, KIND = Object.keys(SHEET);
const VERT = `#version 300 es
in vec4 a; in vec4 b; in vec3 c; uniform vec2 s; uniform vec4 r[4]; out vec2 uv; out vec4 k;
void main(){ vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1), p = (q - .5) * a.zw; p = vec2(p.x * b.x - p.y * b.y, p.x * b.y + p.y * b.x) + a.xy; vec4 t = r[int(b.w)]; uv = t.xy + q * t.zw; k = vec4(c, 1.) * b.z; gl_Position = vec4(p / s * vec2(2., -2.) + vec2(-1., 1.), 0., 1.); }`;
const FRAG = `#version 300 es
precision mediump float; in vec2 uv; in vec4 k; uniform sampler2D t; out vec4 o; void main(){ o = texture(t, uv) * k; }`;
const rgb = new Map(), hue = (c) => { let v = rgb.get(c); if (!v) rgb.set(c, v = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255)); return v; };

class Sky {
  constructor(cv) { this.cv = cv; this.sprites = new Map(); this.stars = []; this.shots = []; this.cam = { x: 0, y: 0, vx: 0, vy: 0 }; this.aim = { x: 0, y: 0 }; this.t = 0; this.next = R(2.5, 5); this.scroll = this.sy = 0;
    // Без настоящей видеокарты рисуем по-старому, на обычном холсте
    this.gl = cv.getContext('webgl2', { antialias: false, depth: false, stencil: false, failIfMajorPerformanceCaveat: true }); if (this.gl) { this.setup(); cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; }); cv.addEventListener('webglcontextrestored', () => { this.lost = false; this.setup(); }); } else this.g = cv.getContext('2d'); }
  setup() {
    const g = this.gl, p = g.createProgram(); for (const [t, x] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, FRAG]]) { const s = g.createShader(t); g.shaderSource(s, x); g.compileShader(s); g.attachShader(p, s); } ['a', 'b', 'c'].forEach((n, i) => g.bindAttribLocation(p, i, n)); g.linkProgram(p); g.useProgram(p);
    const sh = new OffscreenCanvas(SW, SH), d = sh.getContext('2d'), w = '#ffffff'; for (const [k, img] of [['cloud', this.cloud(w)], ['big', this.sprite(w, true)], ['small', this.sprite(w, false)], ['tail', this.tail()]]) d.drawImage(img, SHEET[k][0], SHEET[k][1]);
    g.bindTexture(g.TEXTURE_2D, g.createTexture()); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, sh); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAX_LEVEL, 3); g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE);
    g.uniform4fv(g.getUniformLocation(p, 'r'), KIND.flatMap((k) => { const [x, y, a, b] = SHEET[k]; return [x / SW, y / SH, a / SW, b / SH]; })); this.us = g.getUniformLocation(p, 's');
    this.buf = new Float32Array(N * 480); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, this.buf.byteLength, g.DYNAMIC_DRAW); [[0, 4, 0], [1, 4, 16], [2, 3, 32]].forEach(([i, n, o]) => { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, n, g.FLOAT, false, N * 4, o); g.vertexAttribDivisor(i, 1); });
    g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.clearColor(0, 0, 0, 0);
  }
  // Одна картинка: середина, размер, прозрачность, поворот
  put(kind, color, x, y, w, h, al, cs = 1, sn = 0) {
    if (this.gl) { if (this.n >= 480) return; const [r, g, b] = hue(color), o = this.n++ * N, f = this.buf; f[o] = x; f[o + 1] = y; f[o + 2] = w; f[o + 3] = h; f[o + 4] = cs; f[o + 5] = sn; f[o + 6] = al; f[o + 7] = KIND.indexOf(kind); f[o + 8] = r; f[o + 9] = g; f[o + 10] = b; return; }
    const { g, d } = this; g.globalAlpha = al; g.setTransform(d * cs, d * sn, -d * sn, d * cs, x * d, y * d); g.drawImage(kind === 'cloud' ? this.cloud(color) : kind === 'tail' ? this.tail() : this.sprite(color, kind === 'big'), -w / 2, -h / 2, w, h);
  }
  // Звезда рисуется один раз: ядро, мягкий ореол, у ярких — тонкие лучи
  sprite(color, big) {
    const k = color + big; let c = this.sprites.get(k); if (c) return c;
    const n = big ? 96 : 32, m = n / 2; c = new OffscreenCanvas(n, n); const g = c.getContext('2d'); g.translate(m, m);
    const h = g.createRadialGradient(0, 0, 0, 0, 0, m); for (const [o, a] of big ? [[0, 1], [.07, .95], [.13, .4], [.34, .12], [1, 0]] : [[0, 1], [.28, .85], [.5, .26], [1, 0]]) h.addColorStop(o, color + Math.round(a * 255).toString(16).padStart(2, '0')); g.fillStyle = h; g.fillRect(-m, -m, n, n);
    if (big) for (const q of [0, 1]) { const l = g.createLinearGradient(-m, 0, m, 0); l.addColorStop(0, color + '00'); l.addColorStop(.5, color + 'c0'); l.addColorStop(1, color + '00'); g.rotate(q * Math.PI / 2); g.fillStyle = l; g.beginPath(); g.moveTo(-m * .8, 0); g.lineTo(0, -1.300); g.lineTo(m * .8, 0); g.lineTo(0, 1.300); g.fill(); }
    this.sprites.set(k, c); return c;
  }
  tail() { let c = this.sprites.get('tail'); if (c) return c; c = new OffscreenCanvas(256, 16); const g = c.getContext('2d'), f = g.createLinearGradient(256, 0, 0, 0); f.addColorStop(0, '#ffffff'); f.addColorStop(.25, '#d9c4f7b0'); f.addColorStop(1, '#b6a3cc00'); g.fillStyle = f; g.filter = 'blur(1px)'; g.beginPath(); g.moveTo(0, 8); g.lineTo(250, 4.5); g.quadraticCurveTo(256, 8, 250, 11.5); g.fill(); this.sprites.set('tail', c); return c; }
  // Туманность: два больших мягких пятна, нарисованы один раз и медленно плывут
  cloud(color) { let c = this.sprites.get(color); if (c) return c; c = new OffscreenCanvas(256, 256); const g = c.getContext('2d'), f = g.createRadialGradient(128, 128, 0, 128, 128, 128); for (let i = 0; i <= 10; i++) f.addColorStop(i / 10, color + Math.round((1 - i / 10) ** 2 * 68).toString(16).padStart(2, '0')); g.fillStyle = f; g.fillRect(0, 0, 256, 256); this.sprites.set(color, c); return c; }
  size(w, h, d) {
    const n = Math.round(Math.min(400, Math.max(90, w * h / 4700))), W = w + M * 2, H = h + M * 2; Object.assign(this, { w, h, d, W, H }); this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d);
    while (this.stars.length < n) { // z: 0 — далеко, 1 — близко; далёких намного больше
      const z = Math.random() ** 2.6, big = z > .72; this.stars.push({ x: Math.random(), y: Math.random(), z, big, r: big ? R(9, 15) * (.55 + z * .5) : 1.900 + z * 3.4, a: big ? R(.7, 1) : Math.min(1, R(.42, .8) + z * .35), c: BAG[Math.random() * BAG.length | 0], p: R(0, TAU), f: R(.35, 1.500), tw: Math.random() < .3 ? R(.35, .7) : R(.08, .25) });
    } this.stars.length = n; this.draw(0);
  }
  // Большинство падающих звёзд летит там, где небо открыто: справа от панели; остальные — где угодно
  shoot() {
    const wide = this.w > 1000 && Math.random() < .65, a = wide ? R(.95, 1.35) : R(.3, .72), dir = Math.random() < .5 ? -1 : 1, sp = R(760, 1250), life = R(.75, 1.15), vx = Math.cos(a) * sp * dir, vy = Math.sin(a) * sp;
    const tx = (wide ? R(.935, .985) : R(.15, .85)) * this.w, ty = (wide ? R(.15, .8) : R(.1, .6)) * this.h; this.shots.push({ x: tx - vx * life * .4, y: ty - vy * life * .4, vx, vy, t: 0, life, len: R(130, 250), w: R(1.3, 2.2) });
  }
  // Камера догоняет мышь пружиной; push — толчок вбок при смене вкладки
  step(dt) {
    this.t += dt; const c = this.cam; c.vx += ((this.aim.x - c.x) * 9 - c.vx * 5.2) * dt; c.vy += ((this.aim.y - c.y) * 9 - c.vy * 5.2) * dt; c.x += c.vx * dt; c.y += c.vy * dt; this.sy += (this.scroll - this.sy) * Math.min(1, dt * 9);
    if ((this.next -= dt) <= 0) { this.shoot(); if (Math.random() < .18) this.shoot(); this.next = R(5, 12); }
    for (const s of this.shots) s.t += dt; this.shots = this.shots.filter((s) => s.t < s.life);
  }
  draw() {
    if (this.lost || !this.w) return; const { g, gl, w, h, W, H, cam, t } = this; this.n = 0; if (g) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.cv.width, this.cv.height); }
    const v = Math.max(w, h); for (const [c, x, y, r, a, s, p] of [['#8a68cc', .62, .2, .56, .16, .067, 0], ['#a4659a', .16, .8, .54, .2, .053, 2]]) { const q = v * r * (1 + .1 * Math.sin(t * s * 1.7 + p)); this.put('cloud', c, x * w + Math.sin(t * s + p) * w * a - cam.x * 14, y * h + Math.cos(t * s * .8 + p) * h * a - cam.y * 11, q * 2, q * 2, 1); }
    const flow = t * 36, sway = Math.sin(t * .11) * 40, mod = (v, n) => ((v % n) + n) % n;
    for (const s of this.stars) {
      const k = .12 + s.z, x = mod(s.x * W - (flow + cam.x * 58) * k, W) - M, y = mod(s.y * H + (flow * .34 + sway - cam.y * 44 - this.sy * .35) * k, H) - M; if (x < -20 || y < -20 || x > w + 20 || y > h + 20) continue;
      const pulse = 1 - s.tw * (.5 + .5 * Math.sin(t * s.f * 2 + s.p)); 
      // быстрый пролёт камеры чуть вытягивает звезду в штрих
      const v = Math.min(3.5, Math.abs(cam.vx) * k * .5), q = s.r * (s.big ? .86 + pulse * .2 : 1); this.put(s.big ? 'big' : 'small', s.c, x, y, q * 2 * (1 + v), q * 2, s.a * pulse);
    }
    // Хвост — готовая картинка: новый вид рисования на ходу заставил бы видеокарту запнуться. Первый раз рисуем его невидимым при загрузке.
    const line = (x, y, an, l, th, a) => { const c = Math.cos(an), n = Math.sin(an); this.put('tail', '#ffffff', x - c * l / 2, y - n * l / 2, l, th, a, c, n); this.put('big', '#ffffff', x, y, 22, 22, a, c, n); };
    if (!this.warm) { this.warm = true; line(w / 2, h / 2, .5, 200, 5, .004); }
    for (const s of this.shots) { const e = s.t / s.life; line(s.x + s.vx * s.t, s.y + s.vy * s.t, Math.atan2(s.vy, s.vx), s.len * Math.min(1, s.t * 5), s.w * 2.4, Math.min(1, s.t * 9) * (1 - e) ** 1.3); }
    if (gl) { gl.viewport(0, 0, this.cv.width, this.cv.height); gl.uniform2f(this.us, w, h); gl.clear(gl.COLOR_BUFFER_BIT); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.buf, 0, this.n * N); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.n); }
  }
  run(on) { this.on = on; if (!on || this.raf) return; let last = 0; // Каждый кадр монитора: 60, 144, 240 Гц — сколько есть. Скорость полёта от частоты не зависит
    const f = (n) => { this.raf = 0; if (!this.on) return this.draw(); const dt = last ? Math.min(.05, (n - last) / 1000) : 0; last = n; this.step(dt); this.draw(); this.frames = (this.frames ?? 0) + 1; this.raf = requestAnimationFrame(f); }; this.raf = requestAnimationFrame(f); }
  on_({ size, aim, scroll, run, push }) { if (size) this.size(...size); if (aim) this.aim = { x: aim[0], y: aim[1] }; if (scroll != null) this.scroll = scroll; if (push && this.on) this.cam.vx += push; if (run != null) this.run(run); }
}

if (typeof document === 'undefined') { let sky; onmessage = ({ data }) => { if (data.cv) sky = new Sky(data.cv); if (data.ask) return postMessage({ frames: sky.frames ?? 0, x: sky.cam.x, stars: sky.stars.length, shots: sky.shots.length, gl: !!sky.gl, err: sky.gl?.getError() }); sky.on_(data); }; }

// Со страницы: sky(canvas) возвращает { run, push }
export function sky(cv) {
  let send; try { const off = cv.transferControlToOffscreen(), w = new Worker('./sky.js', { type: 'module' }); w.postMessage({ cv: off }, [off]); send = (o) => w.postMessage(o); send.worker = w; } catch { if (!cv.getContext || typeof OffscreenCanvas === 'undefined') return { run() {}, push() {} }; const s = new Sky(cv); send = (o) => s.on_(o); }
  let want = false; const size = () => send({ size: [innerWidth, innerHeight, Math.min(1.500, devicePixelRatio || 1)] }), go = () => send({ run: want && !document.hidden });
  size(); let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(size, 60); }); document.addEventListener('visibilitychange', go);
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') send({ aim: [e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1] }); }, { passive: true }); document.documentElement.addEventListener('mouseleave', () => send({ aim: [0, 0] }));
  addEventListener('scroll', () => send({ scroll: scrollY }), { passive: true });
  return { run(v) { want = v; go(); }, push(d) { send({ push: d }); }, worker: send.worker };
}
