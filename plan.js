// Умный план дебютов: что учить, когда повторять, сколько партий уже закрыто. Здесь только логика, без страницы, поэтому её проверяет test/plan.test.mjs.
export const DAY = 864e5, WAIT = [0, 1, 2, 4, 8, 16, 35, 80, 180], RATE = [400, 800, 1200, 1600, 2000, 2400], TOP = 5, ROUNDS = 3, SLOTS = [['w', ['scotch', 'london']], ['e', ['caro', 'e5']], ['d', ['slav', 'kid']]];
export const INFO = { scotch: ['Scotch Game', '1.e4 with fast attacks', 'w'], london: ['London System', '1.d4, calm, the same setup every game', 'w'], caro: ['Caro-Kann', 'Solid answer to 1.e4', 'b'], e5: ['Classical 1...e5', 'Open games against 1.e4', 'b'], slav: ['Slav Defense', 'Solid answer to 1.d4 and the rest', 'b'], kid: ["King's Indian", 'The same setup against 1.d4 and the rest', 'b'] };
export const FRESH = { to: 3, w: 'scotch', e: 'caro', d: 'slav', cur: null, c: {}, day: ['', 0], last: [], mix: [], test: {} };
export class Plan {
  constructor(data, state, save = () => {}, now = Date.now) { this.S = { ...FRESH, ...state, c: { ...state?.c }, day: [...(state?.day ?? FRESH.day)], last: [...(state?.last ?? [])], mix: [...(state?.mix ?? [])], test: { ...state?.test } }; delete this.S.from; delete this.S.no; delete this.S.pace; this.save = () => save(this.S); this.now = now; this.R = {};
    for (const [id, r] of Object.entries(data)) { const N = r.cards.map(([h, u, lv, note, alts, bad, trap, name, next, plan], i) => ({ i, h, u, lv, note, alts, bad, trap, name, plan, rep: id, side: r.side, par: [], next: next.map(([m, to, ...e]) => ({ u: m, to, e })) })), roots = r.roots.map(([m, to, ...e]) => ({ u: m, to, e }));
      if (r.side === 'w') { N[0].p = Array(TOP).fill(1); N[0].line = []; N[0].path = []; } for (const x of roots) N[x.to].par.push({ from: null, u: x.u, e: x.e }); for (const n of N) for (const x of n.next) N[x.to].par.push({ from: n, u: x.u, e: x.e });
      for (const n of N) { if (n.path) continue; n.p = [...Array(TOP).keys()].map((b) => n.par.reduce((a, q) => a + (q.from ? q.from.p[b] : 1) * q.e[b], 0)); const q = n.par.filter((x) => !x.from || x.from.lv <= n.lv).sort((a, c) => (c.from ? c.from.p[n.lv] : 1) * c.e[n.lv] - (a.from ? a.from.p[n.lv] : 1) * a.e[n.lv])[0]; n.via = q; n.path = q.from ? [...q.from.path, q.from] : []; n.line = q.from ? [...q.from.line, q.from.u, q.u] : [q.u]; }
      this.R[id] = { id, side: r.side, N, roots }; } }
  get reps() { return SLOTS.map(([k]) => this.R[this.S[k]]); }
  get nodes() { return this.reps.flatMap((r) => r.N.filter((n) => n.lv < this.S.to)); }
  /** Уровень соперников, на который готовимся: верхний до цели. */
  get b() { return this.S.to - 1; }
  box(n) { return this.S.c[n.h]?.[0] ?? 0; } knows(n) { return this.box(n) > 0; }
  weight(n) { let s = 0; for (let b = 0; b < this.S.to; b++) s += n.p[b]; return s / this.S.to; } // в среднем по всем уровням до цели
  /** Новый ход выучен (box 1) или уже был известен (box 2). */
  learn(n, box = 1) { if (this.knows(n)) return; this.S.c[n.h] = [box, this.now() + WAIT[box] * DAY]; const d = this.today; this.S.day = [d, (this.S.day[0] === d ? this.S.day[1] : 0) + (box === 1 ? 1 : 0)]; this.save(); }
  /** Повторение: верно — срок растёт, ошибка — срок короче и вопрос вернётся сегодня. Раньше срока верный ответ ничего не меняет. */
  grade(n, ok) { const c = this.S.c[n.h], t = this.now(); if (!c?.[0]) return; if (!ok) this.S.c[n.h] = [Math.max(1, c[0] >> 1), t, 1]; else if (c[1] <= t) { const b = c[2] ? c[0] : Math.min(WAIT.length - 1, c[0] + 1); this.S.c[n.h] = [b, t + WAIT[b] * DAY]; } this.save(); }
  get today() { const d = new Date(this.now()); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }
  get done() { return this.S.day[0] === this.today ? this.S.day[1] : 0; }
  due() { const t = this.now(); return this.nodes.filter((n) => this.knows(n) && this.S.c[n.h][1] <= t).sort((a, b) => this.S.c[a.h][1] - this.S.c[b.h][1]); }
  // ── Один дебют целиком, потом следующий: белые, чёрные против 1.e4, чёрные против остального ──
  list(id) { return this.R[id].N.filter((n) => n.lv < this.S.to); }
  full(id) { return this.list(id).every((n) => this.knows(n)); }
  get cur() { const ids = SLOTS.map(([k]) => this.S[k]), c = this.S.cur; return this.R[c] && !this.full(c) ? c : ids.find((id) => !this.full(id)) ?? null; }
  study(id) { this.S.cur = id; this.S.mix = []; this.S.last = []; this.save(); }
  /** Забыть дебют и учить заново. */
  reset(id) { for (const n of this.R[id].N) delete this.S.c[n.h]; delete this.S.test[id]; this.study(id); }
  /** Вариант — первый ответ соперника. Варианты учатся по очереди, от частых к редким. */
  root(n) { return n.path[this.solo(n.rep) ? 1 : 0] ?? n; }
  /** Дебют всегда начинается с одной и той же позиции: белые или ответ на 1.e4. */
  solo(id) { const r = this.R[id]; return r.side === 'w' || r.roots.length === 1; }
  parts(id) { const by = new Map(); for (const n of this.list(id)) { const k = this.root(n); if (!by.has(k)) by.set(k, []); by.get(k).push(n); } return [...by].map(([k, l]) => ({ root: k, reply: this.solo(id) && !k.path.length ? null : k.line.at(-1), l, w: this.weight(k), n: l.filter((n) => this.knows(n)).length })).sort((a, b) => (b.reply === null) - (a.reply === null) || b.w - a.w); }
  /** Следующий урок: сначала смешанное повторение недавнего, потом новые ходы того же варианта. */
  lesson(only) {
    const id = only?.[0]?.rep ?? this.cur; if (!id) return null; const N = this.R[id].N; if (!only) while (this.S.mix.length) { const n = N.find((q) => q.h === this.S.mix[0]); if (n && this.knows(n)) return { kind: 'mix', rep: id, side: n.side, line: [...n.line, n.u], ask: [...n.path, n], seen: [...n.path, n] }; this.S.mix.shift(); }
    const can = (n) => !this.knows(n) && n.path.every((q) => this.knows(q)), open = only ? only.filter(can).sort((a, b) => this.weight(b) - this.weight(a))[0] : this.parts(id).map((p) => p.l.filter(can).sort((a, b) => this.weight(b) - this.weight(a))[0]).find(Boolean); if (!open) return null;
    const ask = [open], line = [...open.line, open.u]; for (let n = open; ask.length < 3;) { const x = n.next.filter((x) => { const q = N[x.to]; return q.via.from === n && q.lv < this.S.to && !this.knows(q); }).sort((a, c) => this.weight(N[c.to]) - this.weight(N[a.to]))[0]; if (!x) break; n = N[x.to]; line.push(x.u, n.u); ask.push(n); }
    return { kind: 'learn', rep: id, side: open.side, line, ask, seen: [...open.path, ...ask] };
  }
  /** Кусок выучен. После каждых четырёх они приходят ещё раз вперемешку, с первого хода и без стрелок. */
  learned(L, r = Math.random) { for (const n of L.ask) this.learn(n); const S = this.S; S.last.push(L.ask.at(-1).h); if (this.full(L.rep)) { S.last = []; S.mix = []; } else if (S.last.length >= 4) { S.mix = S.last.map((h) => [r(), h]).sort((a, b) => a[0] - b[0]).map((x) => x[1]); S.last = []; } this.save(); }
  /** Смешанное повторение: без ошибок — дальше, с ошибкой — вернётся в конце. */
  mixed(ok) { const h = this.S.mix.shift(); if (!ok && h) this.S.mix.push(h); this.save(); }
  /** Проверь себя: линии дебюта вперемешку. Каждый ход спрашивается один раз, известное начало доска проходит сама. */
  exam(id, max = Infinity, r = Math.random) { const l = this.lines(id).map((n) => [r(), n]).sort((a, b) => a[0] - b[0]).slice(0, max), was = new Set(), Q = []; for (const [, n] of l) { const all = [...n.path, n], ask = all.filter((q) => !was.has(q)); for (const q of ask) was.add(q); Q.push({ kind: 'test', rep: id, side: n.side, line: [...n.line, n.u], ask, seen: all }); } return Q; }
  score(id, pct) { this.S.test[id] = [Math.round(pct), this.now()]; this.save(); }
  /** Линия до хода n целиком: учим незнакомое или повторяем всё. */
  through(n) { const all = [...n.path, n], ask = all.filter((q) => !this.knows(q)); return { kind: ask.length ? 'learn' : 'review', rep: n.rep, side: n.side, line: [...n.line, n.u], ask: ask.length ? ask : all, seen: all }; }
  /** Одна проверка по памяти: самый старый срок и все просроченные ходы рядом. */
  review() { const due = this.due(); if (!due.length) return null; const D = new Set(due), n0 = due[0], N = this.R[n0.rep].N, seen = [...n0.path, n0], line = [...n0.line, n0.u]; for (let n = n0; ;) { const x = n.next.filter((x) => D.has(N[x.to])).sort((a, c) => c.e[this.b] - a.e[this.b])[0]; if (!x) break; n = N[x.to]; line.push(x.u, n.u); seen.push(n); } return { kind: 'review', rep: n0.rep, side: n0.side, line, ask: seen.filter((q) => D.has(q)), seen }; }
  /** Соперник как в жизни: ответ выбирается так часто, как его играют люди этого уровня, только среди выученного. */
  roll(list, N, r = Math.random) { const b = this.b, l = list.filter((x) => this.knows(N[x.to])), s = l.reduce((a, x) => a + x.e[b], 0); let v = r() * s; for (const x of l) if ((v -= x.e[b]) <= 0) return x; return l.at(-1) ?? null; }
  sim(r = Math.random) { const [w, e, d] = this.reps, b = this.b, can = (q) => q.side === 'w' ? this.knows(q.N[0]) : q.roots.some((x) => this.knows(q.N[x.to])), o = [[w, 1], [e, .67], [d, .33]].filter(([q]) => can(q)); if (!o.length) return null; let v = r() * o.reduce((a, x) => a + x[1], 0); const q = (o.find((x) => (v -= x[1]) <= 0) ?? o[0])[0]; if (q.side === 'w') return { kind: 'sim', rep: q.id, side: 'w', line: [q.N[0].u], ask: [q.N[0]], seen: [q.N[0]] }; const x = this.roll(q.roots, q.N, r), n = q.N[x.to]; return { kind: 'sim', rep: q.id, side: 'b', line: [x.u, n.u], ask: [n], seen: [n] }; }
  /** Продолжить партию с «живым» соперником: false — дальше ничего не выучено. */
  more(L, r = Math.random) { const N = this.R[L.rep].N, n = L.seen.at(-1), x = this.roll(n.next, N, r); if (!x) return false; const q = N[x.to]; L.line.push(x.u, q.u); L.seen.push(q); L.ask.push(q); return true; }
  /** Доля партий, где известны первые k своих ходов: белые и чёрные поровну. */
  cover(K = 5, known = (n) => this.knows(n), b = this.b) { const out = Array(K).fill(0); for (const r of this.reps) { const at = new Map(), go = (i, p) => { if (known(r.N[i])) at.set(i, (at.get(i) ?? 0) + p); }; if (r.side === 'w') go(0, 1); else for (const x of r.roots) go(x.to, x.e[b]); for (const n of r.N) { const p = at.get(n.i); if (!p) continue; const k = n.line.length >> 1; if (k < K) out[k] += p / 2; for (const x of n.next) go(x.to, p * x.e[b]); } } return out; }
  progress(id) { const l = this.R[id].N.filter((n) => n.lv < this.S.to); return [l.filter((n) => this.knows(n)).length, l.length]; }
  get left() { return this.nodes.filter((n) => !this.knows(n)).length; }
  /** Линии дебюта от частых к редким: каждая кончается ходом, после которого в плане ничего нет. */
  lines(id) { const N = this.R[id].N, to = this.S.to, end = N.filter((n) => n.lv < to && !n.next.some((x) => N[x.to].lv < to && N[x.to].via.from === n)); return end.sort((a, b) => this.weight(b) - this.weight(a)); }
}
