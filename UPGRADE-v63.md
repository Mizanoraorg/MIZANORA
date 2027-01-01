# v63 — 504-free Admin, Connections, Dashboard & Analytics

**Problem:** Admin > Connections "Test connections", Dashboard, Traffic and several admin screens
could hang until Vercel killed the request with **504 Gateway Timeout**. Firebase Admin SDK (gRPC),
Firestore REST and a large fan-out of Realtime Database reads had no request-level deadlines;
connections ran sequentially; and admin client `fetch()` calls had no abort timeout, so a failed
request left pages spinning forever.

## What changed

### 1. One deadline layer for the whole app (`lib/withTimeout.js`)
- `withTimeout(promise, ms, label)` — hard cap with `OpTimeout` (status 504) and a no-op catch on
  the losing promise so late rejections never crash a serverless function.
- `deadline(ms)` — one shared budget across many small reads (`wrap(fn, label, capMs)`).
- `boundedAll(tasks, limit, deadline, taskCapMs)` — concurrency-capped, allSettled-style fan-out
  that never throws; individual failures become partial data or a clear JSON error.
- `timeoutMessage()` + `isTimeout()` — plain-English diagnostics users can act on.

### 2. Connections test: 5 checks in parallel, always JSON (`app/api/admin/connections/route.js`)
- `firestoreSdk`, `firestoreRest`, `rtdbSdk`, `rtdbRest` and `github` now run **concurrently**
  under a single 16 s deadline, each with its own hard cap (5–9 s), instead of one long queue.
- Every failed check reports `did not respond in …s` plus a specific fix (key, rules, env var).
- The whole endpoint returns JSON within ~16 s even when Firebase and GitHub are completely down.

### 3. Admin authentication can never 504 (`lib/adminAuth.js`)
- `verifyAdmin()` has an 8 s ceiling on the whole chain (Admin SDK token verification, Identity
  Toolkit fallback, security audit). Every one of the 28 admin-authenticated endpoints inherits it.
- All `/api/admin/*` routes now declare `maxDuration`; `/api/health` declares 20 s.

### 4. Bounded external calls everywhere
- Admin SDK helpers: `adminTimed()` in `lib/firebase-admin.js`; `adminCheck()`, catalog reads
  (`lib/products.js`), site status (`lib/siteGate.js`), RTDB `bump()` (`lib/rtdb.js`), telemetry
  presence writes and backup orders are all time-bounded.
- `lib/firestore-rest.js`: `AbortSignal.timeout()` on every fetch plus a shared budget for paged
  catalog reads (`FIRESTORE_REST_TIMEOUT_MS`, default 6000 ms).
- `app/api/health/route.js`: shared 9 s budget for catalog + admin check + count, 3 s write probe.

### 5. Dashboard & Traffic degrade gracefully instead of hanging
- `app/api/admin/analytics/route.js` and `lib/analyticsServer.js` (`readTraffic`, `recordHit`,
  cleanup): shared 15 s read deadline, capped concurrency (24), 3.5 s per read.
- A few slow counters now return usable numbers with `partial: true`, `readsFailed` and a visible
  note in Admin > Dashboard and Admin > Traffic; if **all** reads fail, the API returns a clear
  `{ ok: false, error: '…Check Admin > Connections…' }` JSON (503), never a 504.
- Live dashboard polling uses a 6 s deadline and 12 s client timeout; full analytics uses 24 s.

### 6. Admin screens never spin forever (`lib/adminFetch.js`)
- Drop-in Response-compatible `adminFetch()` used by all 17 admin client fetchers (Dashboard,
  Connections, Traffic, Products, Control, AdminGate, ArchiveRangeManager, …).
- 22 s default `AbortController` timeout, safe JSON parsing of Vercel 504 HTML pages, and clear
  messages on 502/503/504 or dropped connections — always resolves to `{ ok, status, json() }`.

## Verification
- `npm run check` — 439 files, 0 problems; typecheck clean.
- `npm test` — full suite including the new `test:v63` offline integration tests (hanging
  Firebase/GitHub/RTDB stubs prove connections, analytics and traffic always answer quickly with
  actionable JSON, and that all admin client fetchers use `adminFetch`).
- `npm run build:offline` — production build passes.
- Live `next start` smoke check: `/` 200, `/api/health` 200 in ~66 ms, `/admin/dashboard`,
  `/admin/connections` and `/admin/traffic` all 200 in ~10–20 ms; unauthenticated admin API calls
  return 503 JSON in <10 ms.

## Optional tuning
- `FIRESTORE_REST_TIMEOUT_MS` (default 6000) — per-call Firestore REST timeout.
- `MIZANORA_TIMEOUT_SCALE` — test-only speed-up (0 < value <= 1); leave unset in production.
