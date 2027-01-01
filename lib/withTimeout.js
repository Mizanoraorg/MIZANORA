// v63 — Deadlines and bounded concurrency for every external call.
// A hung Firebase / GitHub / REST socket must NEVER turn into a 504 Gateway Timeout:
// every network operation gets a hard timeout, and fan-out reads get a shared budget so a
// slow bucket degrades to partial data instead of taking down the whole admin screen.
// Pure code (no React, no network) so the tests can exercise all of it offline.

export class OpTimeout extends Error {
  constructor(label = 'operation', ms = 0) {
    super(`${label} timed out after ${Math.round(ms)} ms`);
    this.name = 'OpTimeout';
    this.label = label;
    this.ms = ms;
    this.status = 504;
  }
}

// Optional test-only speed-up (0 < scale <= 1); production always uses full deadlines.
export const tuned = (ms) => {
  const v = Number(process.env.MIZANORA_TIMEOUT_SCALE);
  return Math.max(30, Math.round(Number(ms) * (v > 0 && v <= 1 ? v : 1)));
};

export const isTimeout = (e) => Boolean(e && (e instanceof OpTimeout || e.name === 'TimeoutError' || e.status === 504 || /timeout|timed out|aborted/i.test(String(e.message || ''))));

export function timeoutMessage(label, ms) {
  return `${label} did not respond in ${Math.round(ms / 1000)}s. Check Admin > Connections and your Firebase / GitHub settings, then retry.`;
}

// Race one promise against a timer. The losing promise gets a no-op catch so a late rejection
// can never become an unhandled rejection in a serverless function.
export async function withTimeout(promise, ms, label = 'operation') {
  const budget = tuned(Math.max(50, Number(ms) || 5000));
  let timer;
  try {
    const p = Promise.resolve(promise);
    p.catch(() => {});
    return await Promise.race([
      p,
      new Promise((_, reject) => { timer = setTimeout(() => reject(new OpTimeout(label, budget)), budget); }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// A shared budget for many small reads: `d.wrap(fn(), label)` refuses to start work once the
// deadline passed, and never waits longer than the time remaining.
export function deadline(ms) {
  const budget = tuned(Math.max(100, Number(ms) || 15000));
  const end = Date.now() + budget;
  return {
    budget,
    end,
    left: () => Math.max(0, end - Date.now()),
    expired: () => Date.now() >= end,
    async wrap(promise, label = 'read', capMs = Infinity) {
      const left = this.left();
      if (left <= 0) throw new OpTimeout(label, budget);
      return withTimeout(promise, Math.min(left, capMs), label);
    },
  };
}

// Run tasks with a concurrency cap and a shared deadline. Returns allSettled-style results
// ({ ok, value, error }) in the original order; NEVER throws, so partial data can be served.
export async function boundedAll(tasks, limit = 16, d = null, taskCapMs = Infinity) {
  const list = typeof tasks === 'function' ? tasks() : tasks;
  const size = Math.max(1, Math.min(64, Number(limit) || 16));
  const out = new Array(list.length);
  let next = 0;
  const worker = async () => {
    while (next < list.length) {
      const i = next++;
      const left = d ? d.left() : Infinity;
      if (left <= 0) { out[i] = { ok: false, error: new OpTimeout('batch', d ? d.budget : 0) }; continue; }
      const task = list[i];
      try {
        const value = typeof task === 'function' ? task() : task;
        out[i] = { ok: true, value: d ? await d.wrap(value, `read #${i}`, taskCapMs) : await value };
      } catch (error) {
        out[i] = { ok: false, error };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(size, list.length) }, worker));
  return out;
}

export const valuesOf = (results, fallback = null) => results.map((r) => (r.ok ? r.value : fallback));
export const countFailed = (results) => results.reduce((n, r) => n + (r.ok ? 0 : 1), 0);
