# v68 — Cut Vercel Hobby usage (Fluid Active CPU / Fast Origin Transfer / Invocations)

Branch `arena/4464f834-mizanora` · base `52681c475e5ba73d66df890dfada257388a85f47` · version `68.0.0`

## The bug behind the red limits in the Vercel Usage screenshot

Vercel Usage showed:
`Fluid Active CPU 7h 49m / 4h`, `Fast Origin Transfer 11.89 GB / 10 GB`,
`Function Invocations 593K / 1M`, `ISR Writes 76K / 200K`, `CDN Requests 324K / 1M`.

The real cause was **not** traffic volume — it was that ordinary, cached page views were being
routed through Node.js Functions:

1. **Middleware ran before the CDN cache on almost every request.** On Vercel, any URL matching
   `middleware.config.matcher` becomes a Function invocation (loading `firebase-admin` + checking
   the private blocklist) and its HTML/API response is billed as *Fast Origin Transfer*, even when
   the page was a 100% static ISR hit. With ~324K CDN requests this alone accounts for most of the
   593K invocations, ~11.9 GB origin transfer and hours of Fluid Active CPU.
2. **Every page view triggered two analytics Functions and ~18 RTDB writes**:
   `/api/telemetry` (page + presence), `/api/analytics/collect` (12 separate `set()` writes),
   plus a 60-second presence heartbeat per open tab.
3. **`/api/stats` performed 57 RTDB reads** (14 days × 4 buckets + presence) per cache miss while
   `PublicStats` re-fetched every 5 minutes and on every tab focus.
4. **`outputFileTracingIncludes: {'/api/{:path*}': ['./data/snap/**/*', './data/*.json']}`** copied
   676 KB of unused snapshot data into every one of ~60 API function bundles, inflating cold starts
   (Active CPU) and deployment storage.

## What changed (no feature removed)

| Change | Effect |
| --- | --- |
| `middleware.js` now uses a **positive allowlist** (17 patterns): `/admin/*`, `/api/admin/*`, `/api/orders/*`, `/api/track/*`, `/api/coupon/*`, `/api/account/*`, `/api/worker/*`, `/api/upload/*`, `/api/import-image/*`, `/api/revalidate/*`, and sensitive-path probes. Public pages, product/blog pages, sitemaps, static assets and high-frequency read-only/beacon APIs **never invoke middleware**. | Public HTML is served straight from Vercel's CDN cache → the single biggest cut in Function Invocations, Fast Origin Transfer and Fluid Active CPU. Blocked IPs still cannot order, check out, sign in to admin, upload, revalidate or affect payouts. |
| `lib/analyticsServer.js`: one multi-path RTDB `update()` with `{'.sv':{increment}}` instead of 12 `set()` calls; supports batched `views` (capped 20). | 12× fewer RTDB round trips and much lower Active CPU per beacon; view counts stay exact. |
| `components/AnalyticsBeacon.js`: one beacon per **5 minutes** per browser session, carrying the number of page views seen in that window. | Beacon invocations drop ~5–10× during normal browsing while admin traffic counters remain accurate. |
| `components/Tracker.js`: presence heartbeat **60s → 3 min**; `/api/stats` online window **2 → 6 min**. | 3× fewer telemetry invocations and RTDB presence writes. |
| `app/api/stats/route.js`: **5 bounded RTDB reads** (`orderByKey().startAt(firstDay)` on 4 buckets + presence) instead of 57; CDN cache `s-maxage` 300 → 900. | ~11× fewer database reads per refresh. |
| `components/PublicStats.js`: refresh **5 min → 15 min**, removed focus-triggered extra fetches. | Idle stats tabs stop poking the origin. |
| `next.config.js`: removed unused `/api/{:path*}` data/snap tracing and stale `/sitemaps/{:path*}` entry. | ~60 API bundles lose 676 KB each → faster cold starts, smaller deploy. |
| `lib/securityControl.js`: blocklist cache 60s → 120s (manual unblock still updates the cache immediately). | Half the blocklist reads on protected APIs. |
| `app/api/quran/state/route.js`: `GET` cache `no-store` → `public, s-maxage=10, stale-while-revalidate=30`. | Many visitors sharing a region hit one Function instead of one per page load; live position stays within 10 s. |

## What to expect in the Vercel dashboard

Vercel Usage counters are a **rolling 30-day** window — the old 7h49m / 11.89 GB numbers will
come down gradually as the old days roll off, not instantly on deploy. The **new daily rate** is what
matters: watch Fluid Active CPU, Fast Origin Transfer and Function Invocations flatten out over the
next few days. ISR Writes stay well within 200K (all live-data pages remain on `revalidate = 86400`).

If you want to confirm nothing broke: `/`, `/products`, `/product/<slug>`, `/stats`, `/robots.txt`,
`/sitemap.xml`, `/api/stats`, `/api/telemetry`, `/api/analytics/collect`, `/api/orders` all still work;
Admin > Traffic and Admin > Security keep their real counts and blocklist protection.

> Note: the screenshot's "Upgrade — Save 60%" is Vercel's Pro plan upsell. This release lowers
> actual consumption instead of changing plan; if the shop's real traffic keeps growing beyond the
> Hobby 4h Active CPU allowance, upgrading is the next lever — not a code bug.

## Verification

`scripts/test-v68.mjs` (`npm run test:v68`, wired into `npm test`) asserts the positive matcher,
5-minute batched beacon, single-update analytics, 5-read stats, 3-minute heartbeat, and lean
function bundles. All existing security, sitemap, cache and build suites pass.
