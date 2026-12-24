const aborted = () => Object.assign(new Error('aborted'), { name: 'AbortError' });

export const win = (l) => { // 0..100, формула lichess
  const cp = l.mate != null ? (l.mate > 0 ? 1000 : -1000) : Math.max(-1000, Math.min(1000, l.cp));
  return 100 / (1 + Math.exp(-0.00368208 * cp));
};
export const toWhite = (l, turn) => turn === 'w' ? l : { ...l,
  cp: l.cp == null ? null : -l.cp, mate: l.mate == null ? null : -l.mate };

export class Engine {
  constructor() { this.queue = []; this.cur = null; }

  start() { return this.ready ??= this.boot().catch((e) => { this.ready = null; throw e; }); }
  boot() {
    return new Promise((res, rej) => {
      const p = this.proc = new Worker('./stockfish-19-lite-single.js'), t = setTimeout(() => died(new Error('The engine is not responding')), 60000); // на медленной сети файл движка едет долго
      const died = (e) => { clearTimeout(t); rej(e); if (this.proc !== p) return; p.terminate(); this.proc = this.ready = null; const c = this.cur; this.cur = null; c?.reject(e); this.pump(); };
      p.onerror = () => died(new Error('The engine stopped. Try again.'));
      p.onmessage = ({ data }) => { for (const l of String(data).split('\n')) { if (l === 'uciok') this.send(`setoption name Hash value ${(navigator.deviceMemory || 4) >= 4 ? 32 : 16}`, 'isready'); else if (l === 'readyok') { clearTimeout(t); res(); } else this.onLine(l); } };
      this.send('uci');
    });
  }
  send(...c) { for (const x of c) this.proc?.postMessage(x); }
  kill() { const p = this.proc; this.proc = null; p?.terminate(); }
  /** opts: fen, moves[], movetime, multipv, searchmoves[], legal (число ходов), signal, priority, onInfo */
  search(opts) {
    return new Promise((resolve, reject) => {
      if (opts.signal?.aborted) return reject(aborted());
      const job = { ...opts, resolve, reject, depths: new Map(), any: new Map() };
      job.want = Math.min(opts.multipv ?? 1, opts.searchmoves?.length ?? opts.legal ?? 500);
      job.onAbort = () => {
        if (this.cur === job) { job.dead = true; if (job.started) this.send('stop'); }
        else { const i = this.queue.indexOf(job); if (i >= 0) this.queue.splice(i, 1); reject(aborted()); }
      };
      opts.signal?.addEventListener('abort', job.onAbort, { once: true });
      const i = opts.priority ? this.queue.findIndex((j) => !j.priority) : -1;
      i < 0 ? this.queue.push(job) : this.queue.splice(i, 0, job);
      const c = this.cur; if (opts.priority && c?.started && !c.priority && !c.dead && !c.again) { c.again = true; this.send('stop'); } // срочное не ждёт фоновый анализ: тот начнёт позицию заново
      this.pump();
    });
  }

  async pump() {
    if (this.cur || !this.queue.length) return;
    const job = this.cur = this.queue.shift();
    try { await this.start(); } catch (e) { if (this.cur === job) this.cur = null; job.reject(e); return this.pump(); }
    if (this.cur !== job) return;
    if (job.dead) { this.cur = null; job.reject(aborted()); return this.pump(); }
    job.started = true;
    this.send(`setoption name MultiPV value ${job.multipv ?? 1}`,
      `position fen ${job.fen}${job.moves?.length ? ' moves ' + job.moves.join(' ') : ''}`,
      `go ${job.nodes ? 'nodes ' + job.nodes : 'movetime ' + Math.round(job.movetime)}${job.searchmoves ? ' searchmoves ' + job.searchmoves.join(' ') : ''}`);
  }

  onLine(l) {
    const job = this.cur; if (!job) return;
    if (l.startsWith('info ') && l.includes(' pv ')) {
      if (/ (lower|upper)bound /.test(l)) return;
      const n = (k) => { const m = l.match(new RegExp(` ${k} (-?\\d+)`)); return m ? +m[1] : null; };
      const line = { depth: n('depth'), cp: n('score cp'), mate: n('score mate'), nps: n('nps'),
        pv: l.slice(l.indexOf(' pv ') + 4).trim().split(' ') };
      const k = n('multipv') ?? 1;
      job.any.set(k, line);
      if (!job.depths.has(line.depth)) job.depths.set(line.depth, new Map());
      job.depths.get(line.depth).set(k, line);
      if (k === job.want) job.onInfo?.(this.collect(job));
    } else if (l.startsWith('bestmove')) {
      this.cur = null;
      if (job.again && !job.dead) { job.again = job.started = false; job.depths.clear(); job.any.clear(); const i = this.queue.findIndex((j) => !j.priority); i < 0 ? this.queue.push(job) : this.queue.splice(i, 0, job); return this.pump(); }
      job.signal?.removeEventListener('abort', job.onAbort);
      if (job.dead) job.reject(aborted());
      else job.resolve({ bestmove: l.split(' ')[1], lines: this.lines(job, l.split(' ')[1]) });
      this.pump();
    }
  }
  lines(job, move) { const l = this.collect(job); return l.length ? l : [{ depth: 0, cp: 0, mate: null, nps: 0, pv: [move] }]; } // остановлен раньше первой оценки
  collect(job) { // самая глубокая полностью завершённая итерация
    for (const d of [...job.depths.keys()].sort((a, b) => b - a)) {
      const m = job.depths.get(d);
      if (m.size >= job.want && new Set([...m.values()].map((x) => x.pv[0])).size === m.size) return order(m);
    }
    return order(job.any);
  }
}
const order = (m) => [...m.entries()].sort((a, b) => a[0] - b[0]).map((x) => x[1]);
