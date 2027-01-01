// Run: MIZANORA_TIMEOUT_SCALE=0.02 node --experimental-loader ./scripts/test-v63-loader.mjs ./scripts/test-v63.mjs
// v63 — verifies that 504-prone admin paths always return clear JSON before their deadline.
process.env.MIZANORA_TIMEOUT_SCALE = '0.02';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withTimeout, deadline, boundedAll, OpTimeout, tuned } from '../lib/withTimeout.js';
import { POST as connections } from '../app/api/admin/connections/route.js';
import { POST as analytics } from '../app/api/admin/analytics/route.js';
import { POST as traffic } from '../app/api/admin/traffic/route.js';
import { readTraffic } from '../lib/analyticsServer.js';
import { adminFetch } from '../lib/adminFetch.js';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const state = { hangFetch: false, hangDb: false, hangGithub: false, hangRest: false, rtdb: new Map(), db: {} };
globalThis.__v63 = state;

const hangForever = (signal) => new Promise((_, reject) => {
  if (signal?.aborted) return reject(new Error('Aborted'));
  signal?.addEventListener('abort', () => reject(new Error('Aborted')), { once: true });
});

// Fetch stub: respects AbortSignal so client and REST timeouts are genuinely exercised.
globalThis.fetch = async (url, init = {}) => {
  const s = String(url);
  const hang = state.hangFetch
    || (state.hangGithub && s.includes('api.github.com'))
    || (state.hangRest && s.includes('firestore.googleapis.com'))
    || (s.includes('db.example') && state.hangFetch);
  if (hang) return hangForever(init.signal);
  if (s.includes('api.github.com')) {
    if (s.includes('/git/ref/heads/')) return new Response(JSON.stringify({ object: { sha: 'abcdef123456' } }), { status: 200 });
    return new Response(JSON.stringify({ full_name: 'org/repo', default_branch: 'main', private: true, permissions: { push: true } }), { status: 200 });
  }
  if (s.includes('firestore.googleapis.com')) return new Response(JSON.stringify({ documents: [{ name: 'projects/p/databases/(default)/documents/products/1', fields: {} }] }), { status: 200 });
  return new Response(JSON.stringify({ mode: 'normal' }), { status: 200 });
};

// In-memory RTDB + Firestore stubs with optional hangs.
state.db = {
  ref(path = '') {
    const obj = {
      path,
      orderByChild() { return this; }, orderByKey() { return this; },
      startAt() { this._ranged = true; return this; }, endBefore() { return this; }, endAt() { return this; }, limitToFirst() { return this; }, limitToLast() { return this; },
      async get() {
        if (state.hangDb) return hangForever();
        const v = state.rtdb.get(path) ?? (path.startsWith('stats/') && this._ranged ? { '2026-12-31': { views: 2, uv: 1, new: 1, '00': 2 }, '2026-12-31T12': { v: 2 } } : path.startsWith('stats/') || path.startsWith('an/') ? { views: 2, uv: 1, new: 1 } : null);
        return { val: () => v, forEach: (fn) => Object.entries(v && typeof v === 'object' ? v : {}).forEach(([key, val]) => fn({ key, val: () => val })) };
      },
      async set(v) { if (state.hangDb) return hangForever(); state.rtdb.set(path, v); },
      async update(v) { if (state.hangDb) return hangForever(); },
      async remove() { if (state.hangDb) return hangForever(); state.rtdb.delete(path); },
    };
    return obj;
  },
};
state.dbFirestore = {
  collection(name) {
    return {
      doc(id) {
        return {
          async set() { if (state.hangDb) return hangForever(); },
          async get() { if (state.hangDb) return hangForever(); return { exists: true, data: () => ({}) }; },
          async delete() { if (state.hangDb) return hangForever(); },
        };
      },
      async count() { return { get: async () => (state.hangDb ? hangForever() : { data: () => ({ count: 3 }) }) }; },
    };
  },
};

const req = (body, auth = 'Bearer owner') => new Request('https://example.com/api/admin/test', {
  method: 'POST',
  headers: { 'content-type': 'application/json', authorization: auth },
  body: JSON.stringify(body),
});

// 1. Core deadline primitives.
{
  assert.equal(await withTimeout(Promise.resolve('ok'), 1000, 'fast'), 'ok');
  await assert.rejects(withTimeout(new Promise(() => {}), tuned(120), 'slow'), (e) => e instanceof OpTimeout && /slow/.test(e.message));
  // A late rejection from the losing promise must not become unhandled.
  let rejectLate;
  const late = new Promise((_, rej) => { rejectLate = rej; });
  await assert.rejects(withTimeout(late, tuned(80), 'late'), OpTimeout);
  rejectLate(new Error('late boom'));
  await new Promise((r) => setTimeout(r, 10));
}
{
  const d = deadline(tuned(400));
  let active = 0, maxActive = 0;
  const tasks = Array.from({ length: 30 }, (_, i) => async () => {
    active++; maxActive = Math.max(maxActive, active);
    try {
      if (i % 5 === 0) throw new Error('read failed');
      await d.wrap(new Promise((r) => setTimeout(() => r(i), tuned(45))), `task ${i}`, tuned(120));
      return i;
    } finally { active--; }
  });
  const res = await boundedAll(tasks, 4, d, tuned(120));
  assert.equal(res.length, 30);
  assert.ok(maxActive <= 4, `concurrency exceeded: ${maxActive}`);
  assert.equal(res[0].ok, false);
  assert.equal(res[1].ok, true);
  assert.equal(res[1].value, 1);
  assert.ok(res.some((r) => !r.ok && r.error instanceof OpTimeout), 'deadline must stop remaining tasks');
}

// 2. Browser-side adminFetch: slow / 504 HTML / normal JSON.
{
  state.hangFetch = true;
  const t = Date.now();
  const r = await adminFetch('https://example.com/api/admin/connections', { timeoutMs: tuned(150) });
  assert.equal(r.ok, false);
  assert.equal(r.status, 504);
  const j = await r.json();
  assert.equal(j.ok, false);
  assert.match(j.error, /timed out/i);
  assert.ok(Date.now() - t < 1500, 'adminFetch must abort quickly');
  state.hangFetch = false;
}
{
  const prev = globalThis.fetch;
  globalThis.fetch = async () => new Response('<html>504 Gateway Time-out</html>', { status: 504 });
  const r = await adminFetch('https://example.com/api/admin/analytics');
  const j = await r.json();
  assert.equal(r.ok, false);
  assert.match(j.error, /504|too long/i);
  globalThis.fetch = async () => new Response(JSON.stringify({ ok: true, answer: 42 }), { status: 200 });
  const ok = await adminFetch('https://example.com/api/admin/analytics');
  assert.equal(ok.ok, true);
  assert.deepEqual(await ok.json(), { ok: true, answer: 42 });
  globalThis.fetch = prev;
}

// 3. Connections: every backend hangs -> one bounded JSON response with five explained failures.
{
  state.hangFetch = true; state.hangDb = true; state.hangGithub = true; state.hangRest = true;
  const t = Date.now();
  const res = await connections(req({}));
  const j = await res.json();
  const elapsed = Date.now() - t;
  assert.equal(res.status, 200);
  assert.equal(j.ok, true);
  assert.equal(j.verdict, 'broken');
  for (const name of ['firestoreSdk', 'firestoreRest', 'rtdbSdk', 'rtdbRest', 'github']) {
    assert.equal(j[name].ok, false, `${name} should fail`);
    assert.match(j[name].error, /did not respond|timed out/i, `${name} needs a timeout message`);
  }
  assert.ok(elapsed < 2500, `connections took too long: ${elapsed}ms`);
  state.hangFetch = false; state.hangDb = false; state.hangGithub = false; state.hangRest = false;
}

// 4. Connections: healthy services give a healthy verdict (parallel probes work).
{
  const res = await connections(req({}));
  const j = await res.json();
  assert.equal(j.verdict, 'healthy');
  assert.equal(j.firestoreSdk.ok, true);
  assert.equal(j.rtdbSdk.ok, true);
  assert.equal(j.github.ok, true);
}

// 5. Analytics: all RTDB reads hang -> renderable zero-filled dashboard (200) with warning, never 504.
{
  state.hangDb = true;
  const t = Date.now();
  const res = await analytics(req({ days: 14 }));
  const j = await res.json();
  assert.equal(res.status, 200);
  assert.equal(j.ok, true);
  assert.equal(j.partial, true);
  assert.equal(j.series.length, 14);
  assert.equal(j.hours.length, 24);
  assert.ok(j.totals && typeof j.totals.views === 'number');
  assert.match(j.note, /Connections/);
  assert.ok(Date.now() - t < 2500);
  state.hangDb = false;
}
{
  const res = await analytics(req({ days: 14 }));
  const j = await res.json();
  assert.equal(j.ok, true);
  assert.equal(j.partial, undefined);
  assert.equal(j.series.length, 14);
  assert.equal(j.hours.length, 24);
}

// 6. Traffic: hanging reads still render the page with a note; healthy reads keep the full report.
{
  state.hangDb = true;
  const res = await traffic(req({ days: 14 }));
  const j = await res.json();
  assert.equal(j.ok, true);
  assert.equal(j.partial, true);
  assert.match(j.note, /Connections/);
  state.hangDb = false;
}
{
  const partial = await readTraffic(7, 100000);
  assert.equal(partial.ok, true);
  assert.equal(partial.series.length, 7);
  assert.equal(partial.hours.length, 24);
}

// 7. Static invariants: no unbounded admin API or raw admin fetch is left behind.
{
  const routes = fs.readdirSync(path.join(root, 'app/api/admin'), { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => path.join(root, 'app/api/admin', e.name, 'route.js'))
    .filter((p) => fs.existsSync(p));
  for (const file of routes) {
    const src = fs.readFileSync(file, 'utf8');
    assert.match(src, /export const maxDuration = \d+;/, `${path.relative(root, file)} needs maxDuration`);
  }
  const rest = fs.readFileSync(path.join(root, 'lib/firestore-rest.js'), 'utf8');
  assert.match(rest, /AbortSignal\.timeout/, 'Firestore REST needs a timeout');
  const conn = fs.readFileSync(path.join(root, 'app/api/admin/connections/route.js'), 'utf8');
  assert.match(conn, /Promise\.all\(\[/, 'connection probes must run in parallel');
  assert.match(conn, /deadline\(/, 'connection probes need a shared deadline');
  const dashboard = fs.readFileSync(path.join(root, 'app/admin/dashboard/page.js'), 'utf8');
  assert.match(dashboard, /adminFetch/, 'dashboard needs bounded fetches');
  const health = fs.readFileSync(path.join(root, 'app/api/health/route.js'), 'utf8');
  assert.match(health, /maxDuration = 20/, 'health needs maxDuration');
  assert.match(health, /deadline\(/, 'health needs bounded reads');
  const fbAdmin = fs.readFileSync(path.join(root, 'lib/firebase-admin.js'), 'utf8');
  assert.match(fbAdmin, /ensureRtdbUrl/, 'regional RTDB host discovery needed');
  assert.match(fbAdmin, /firebasedatabase\.app/, 'regional RTDB hosts needed');
  const connPage = fs.readFileSync(path.join(root, 'app/admin/connections/page.js'), 'utf8');
  assert.match(connPage, /Optional features/, 'optional keys must be explained');
  assert.match(connPage, /rtdbDiagnostics/, 'regional URL switch must be surfaced');
  const clientFiles = [
    'app/admin/ads/page.js', 'app/admin/ai/page.js', 'app/admin/archive/page.js', 'app/admin/assistant/page.js',
    'app/admin/connections/page.js', 'app/admin/control/page.js', 'app/admin/data/page.js', 'app/admin/deals/page.js',
    'app/admin/dashboard/page.js', 'app/admin/errors/page.js', 'app/admin/images/page.js', 'app/admin/products/page.js',
    'app/admin/reels/page.js', 'app/admin/security/page.js', 'app/admin/traffic/page.js',
    'components/AdminGate.js', 'components/ArchiveRangeManager.js',
  ];
  for (const rel of clientFiles) {
    const src = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.match(src, /adminFetch/, `${rel} must use adminFetch`);
    assert.doesNotMatch(src, /(?:^|[^a-zA-Z])fetch\(\s*['"`]\/api\/admin\//, `${rel} has an unbounded /api/admin fetch`);
  }
}


// 8. Real regional RTDB host discovery (the exact misconfiguration in the user's deployment).
{
  const { ensureRtdbUrl, rtdbUrl, rtdbUrlDiagnostics } = await import('../lib/firebase-admin.js');
  const prev = {
    url: process.env.FIREBASE_DATABASE_URL,
    pub: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
    pid: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    fetch: globalThis.fetch,
  };
  process.env.FIREBASE_DATABASE_URL = 'https://mizanora-market-default-rtdb.firebaseio.com';
  delete process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL;
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = 'mizanora-market';
  globalThis.fetch = async (url, init) => {
    const s = String(url);
    if (s.includes('firebaseio.com')) return new Response('not found', { status: 404 });
    if (s.includes('asia-southeast1.firebasedatabase.app')) return new Response('null', { status: 200 });
    return hangForever(init?.signal);
  };
  const found = await ensureRtdbUrl();
  assert.equal(found, 'https://mizanora-market-default-rtdb.asia-southeast1.firebasedatabase.app');
  assert.equal(rtdbUrl(), found);
  assert.equal(rtdbUrlDiagnostics().switched, true);
  globalThis.fetch = prev.fetch;
  for (const [k, v] of [['FIREBASE_DATABASE_URL', prev.url], ['NEXT_PUBLIC_FIREBASE_DATABASE_URL', prev.pub], ['NEXT_PUBLIC_FIREBASE_PROJECT_ID', prev.pid]]) {
    if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
}

console.log('v63: deadlines, parallel connection tests, analytics/traffic bounds and adminFetch all pass');
