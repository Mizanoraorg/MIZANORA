# v65 — Sitemaps fixed (blog first) + all blog pages fetchable

Branch: `arena/4b845bac-mizanora` · base `899e523694b3a4ef763510a8401ffef8ad1ce349` · version `65.0.0`

## What was broken

1. **`/sitemap.xml` was a single 12,000-URL file.** All 11,297 product/archive URLs came first and the 139 blog guides were appended at the very end. Google fetched the head, never reached the guides, and reported blog pages as "Not found / not fetched".
2. **Every sitemap request waited on Firebase** (`getProducts()`, `allCards()`, `getMuaazImages()`). One slow or failing Firestore/RTDB read could make the whole `/sitemap.xml` cold fetch fail.
3. **`/sitemap.xml` was missing from `next.config.js` `outputFileTracingIncludes`**, while `/sitemaps/{:path*}` pointed at a directory that does not exist. On Vercel the archive `data/catalog/*.json` shards could be absent from the serverless bundle, producing a missing-data sitemap.
4. **Middleware ran a Node function for `.xml` URLs** before the `staticPath` skip; sitemaps and feeds could time out or be blocked by a cold middleware invocation.
5. **`/blog/feed.xml` emitted only the newest 50 of 139 guides**, and `/blog/author/[name]` had a "v61 STATIC" comment but no `generateStaticParams` / `dynamicParams = false`.
6. **`robots.txt` advertised only one sitemap URL** and gave no direct hint to the blog sitemap.

## What changed

| File | Change |
|---|---|
| `app/sitemap.js` | `generateSitemaps()` splits into 4 children in discovery order: **blog**, `core`, `products`, `archive`. Blog is 100% local markdown with zero network calls (150 URLs: `/blog`, 9 categories, author hubs, all 139 guides with valid `lastmod`, changefreq, priority and absolute images). Each Firebase/archive child is independently time-bounded (`withTimeout`) and degrades to a valid empty sitemap instead of breaking the whole file. |
| `app/sitemap.xml/route.js` | **New static sitemap index** listing all four `/sitemap/*.xml` children first (blog first) so Google/Bing/GSC can discover every child from `/sitemap.xml`. |
| `app/robots.js` | Advertises `/sitemap/blog.xml` first, plus the `/sitemap.xml` index. |
| `app/blog/feed.xml/route.js` | Emits **all 139 guides** instead of 50. |
| `middleware.js` | Excludes `/sitemap.xml`, `/sitemap/`, `/blog/feed.xml` from the matcher entirely; no Node middleware invocation on any sitemap or blog feed request. |
| `next.config.js` | Added `/sitemap/{:path*}` to `outputFileTracingIncludes` with `./data/catalog/**/*` so the archive child always has its 23 shards on Vercel. |
| `scripts/test-v65.mjs`, `scripts/test-v65-loader.mjs`, `scripts/test-security.mjs`, `scripts/test-v62.mjs` | New offline tests proving the blog sitemap resolves with mocked offline/hanging Firebase, absolute URLs and valid `lastmod`, the index and RSS completeness, and middleware bypass for sitemaps/feeds. Wired into `npm test` as `test:v65`. |

## Verification

- `npm run check`: 440 files, 0 problems; typecheck clean.
- `npm test`: all suites pass (incl. `test:v65`, `test:security-integration`).
- `npm run build:offline`: `/sitemap.xml` static, `/sitemap/blog.xml`, `/sitemap/core.xml`, `/sitemap/products.xml`, `/sitemap/archive.xml` prerendered, `/blog/feed.xml` present.
- Local `next start` responses: `/sitemap.xml` 200 (valid `<sitemapindex>`), `/sitemap/blog.xml` 200 (150 URLs, 32.8 KB), `/sitemap/core.xml` 200 (181 URLs), `/sitemap/products.xml` 200, `/sitemap/archive.xml` 200 (11,296 URLs, 2.7 MB), `/robots.txt` 200, `/blog/feed.xml` 200 (139 `<item>`s), `/blog`, `/blog/[slug]`, `/blog/category/[slug]`, `/blog/author/[name]` all 200.

## Deployed

PR #50 merged to `main` (`a48fd15`); Vercel production deployment `dpl_517NAN9CXNYnX9sySud9otRTX2Lp` READY/PROMOTED on `mizanora.vercel.app`. All `/blog/[slug]` (139), `/blog/category/[slug]` (9), `/sitemap.xml`, `/sitemap/blog.xml`, `/sitemap/core.xml`, `/sitemap/products.xml`, `/sitemap/archive.xml` and `/blog/feed.xml` built cleanly with 26 custom env vars including `NEXT_PUBLIC_GSC_VERIFICATION`.

## After deploying

In Google Search Console, submit `https://mizanora.vercel.app/sitemap.xml` (and `https://mizanora.vercel.app/sitemap/blog.xml` directly for fast blog discovery), then `https://mizanora.vercel.app/blog/feed.xml`. Each file is well under Google's 50,000 URLs / 50 MB limit. Note: the regional Firebase RTDB URL in `FIREBASE_DATABASE_URL` / `NEXT_PUBLIC_FIREBASE_DATABASE_URL` still needs the exact value from Firebase Console; v64's auto-detect covers partial reads until then.
