#!/usr/bin/env node
// v68 — Vercel Hobby usage saver (Fluid Active CPU / Fast Origin Transfer / Function Invocations).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
// Loader runs on a separate thread, so the in-memory RTDB stub lives here in the test process.
const st = globalThis.__usageTest = { updates: [], reads: [], sets: [], data: {} };
st.db = {
  ref(p = '') {
    const chain = {
      orderByKey() { return chain; }, startAt() { return chain; }, endAt() { return chain; },
      limitToFirst() { return chain; }, limitToLast() { return chain; },
      async get() { st.reads.push(p); return { val: () => st.data?.[p] || null, forEach() {} }; },
      async once() { return chain.get(); },
      async set(v) { st.sets.push([p, v]); },
      async update(v) { st.updates.push([p, v]); },
    };
    return chain;
  },
};
const { recordHit } = await import('../lib/analyticsServer.js');
const { GET: statsGet } = await import('../app/api/stats/route.js');
const { dayKey } = await import('../lib/rtdb.js');

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const { unstable_doesMiddlewareMatch } = createRequire(import.meta.url)('next/experimental/testing/server');

// 1. Middleware: positive matcher so CDN-cached pages and high-frequency public APIs cost zero Functions.
const { config } = await import('../middleware.js');
assert.ok(config.matcher.length <= 16, 'matcher is a short positive allowlist');
for (const url of ['/', '/products', '/product/anything', '/blog/guide', '/sitemap/blog.xml',
  '/api/telemetry', '/api/analytics/collect', '/api/stats', '/api/img', '/api/browse', '/api/deals', '/sw.js']) {
  assert.equal(unstable_doesMiddlewareMatch({ config, url }), false, `${url} must bypass middleware`);
}
for (const url of ['/admin/dashboard', '/api/orders', '/api/admin/security', '/api/revalidate', '/api/worker/payout', '/.env']) {
  assert.equal(unstable_doesMiddlewareMatch({ config, url }), true, `${url} must stay behind the blocklist`);
}

// 2. Analytics beacon: 5-minute session throttle carrying a view count.
const beacon = read('components/AnalyticsBeacon.js');
assert.match(beacon, /mz_beacon_at/);
assert.match(beacon, /mz_beacon_views/);
assert.match(beacon, /300000/);
assert.match(beacon, /views,/);
assert.match(read('components/Tracker.js'), /180000/, 'heartbeat every 3 minutes');
assert.match(read('components/PublicStats.js'), /900000/, 'public stats refresh every 15 minutes');
assert.match(read('app/api/stats/route.js'), /360e3/, 'presence window matches 3-minute heartbeat');

// 3. recordHit: ONE RTDB multi-path update per beacon, increments scale with batched views.
st.updates.length = 0;
const headers = new Headers({
  'user-agent': 'Mozilla/5.0 (Linux; Android 14) Chrome/120.0 Mobile',
  'x-forwarded-for': '203.0.113.7',
  'x-vercel-ip-country': 'PK',
  'x-vercel-ip-city': 'Kasur',
});
const res = await recordHit({ headers, body: { path: '/products', views: 4 } });
assert.equal(res.ok, true, JSON.stringify(res));
assert.equal(st.updates.length, 1, 'one batch update instead of 12 separate writes');
assert.equal(st.sets.length, 0, 'no per-counter set() calls');
const [root, patch] = st.updates[0];
assert.equal(root, '');
assert.deepEqual(patch['an/v/' + res.day], { '.sv': { increment: 4 } });
assert.deepEqual(patch['an/hour/' + res.day + '/' + String(new Date(Date.now() + 5 * 3600e3).getUTCHours()).padStart(2, '0')],
  { '.sv': { increment: 4 } });
assert.equal(patch['an/uv/' + res.day], undefined, 'unique visitor marker is day/visitor scoped');
assert.ok(Object.keys(patch).some((k) => k.startsWith(`an/uv/${res.day}/`)), 'unique visitor still recorded');
assert.ok(Object.keys(patch).some((k) => k.startsWith(`an/last/${res.day}/`)), 'last visitor row still recorded');
assert.equal(Object.keys(patch).length, 12, '10 counters + uv + last');
const capped = await recordHit({ headers, body: { path: '/products', views: 500 } });
assert.equal(capped.views, 20, 'batched views are capped');

// 4. /api/stats: FIVE bounded reads instead of 57, presence window 6 minutes.
st.reads.length = 0;
const days = Array.from({ length: 16 }, (_, i) => dayKey(Date.now() - (15 - i) * 864e5));
st.data = {
  'stats/d': Object.fromEntries(days.slice(2).map((d) => [d, { views: 10, uv: 3 }])),
  'stats/pg': Object.fromEntries(days.slice(2).map((d) => [d, { products: 5 }])),
  'stats/dev': Object.fromEntries(days.slice(2).map((d) => [d, { mobile: 7 }])),
  'stats/src': Object.fromEntries(days.slice(2).map((d) => [d, { direct: 9 }])),
  presence: { a: { t: Date.now() - 60e3 }, b: { t: Date.now() - 10 * 60e3 } },
};
const sr = await statsGet(new Request('https://mizanora.example/api/stats'));
const body = await sr.json();
assert.equal(sr.status, 200);
assert.equal(st.reads.length, 5, `expected 5 bounded RTDB reads, got ${st.reads.length}`);
assert.equal(body.series.length, 14);
assert.equal(body.online, 1, 'only presence touched within 6 minutes counts as online');
assert.equal(body.totals.views, 140);
assert.equal(sr.headers.get('cache-control'), 'public, s-maxage=900, stale-while-revalidate=1800');

// 5. Function bundles: no unused data copied into every API function.
const cfg = read('next.config.js');
const tracing = cfg.slice(cfg.indexOf('outputFileTracingIncludes'), cfg.indexOf('images: {'));
assert.doesNotMatch(tracing, /['"]\/api\/\{:path\*\}['"]\s*:/, 'API-wide data/snap tracing removed');
assert.doesNotMatch(tracing, /['"]\/sitemaps\/\{:path\*\}['"]\s*:/, 'stale sitemaps tracing removed');
assert.match(tracing, /['"]\/sitemap\/\{:path\*\}['"]\s*:/, 'split sitemaps still traced');
assert.match(read('lib/securityControl.js'), /120_000/, 'blocklist cached 2 minutes');
assert.match(read('app/api/quran/state/route.js'), /s-maxage=10/, 'Quran state cached at the CDN');

console.log('v68 OK: middleware allowlist, 1-write batched analytics, 5-read stats, 3-min heartbeat, lean function bundles.');
