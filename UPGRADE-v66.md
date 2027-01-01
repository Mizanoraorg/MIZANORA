# v66 — Beautiful smooth motion, Mizanflix promo ribbon, perfect sitemaps & Vercel/GitHub guide

Branch `arena/6a7008ef-mizanora` · base `a48fd15b300dcabf0bcd449b7ceac1cac0fd6b1b` · version `66.0.0`

## 1. Visual & motion polish (fast + smooth, no bloat)

- **`components/MotionPolish.js`** (tiny client component, one global observer):
  - Adaptive performance sets `<html data-mz-perf="lite">` on low-core/low-memory phones, slow
    (`2g`/`3g`/`save-data`) connections, reduced-motion, or when the visitor switches seasonal
    animation off. CSS then disables endless decorative animations while keeping layouts crisp.
  - Staggered entrance for below-the-fold rows (`[data-mz-stagger]` → `data-mz-arm` →
    `data-mz-in`). Above-the-fold content is **never** hidden, and no-JS visitors see everything.
- **`app/globals.css`**: GPU-only (transform/opacity) button sheen, deal-spotlight aurora +
  remaining-time bar, Mizanflix promo ribbon styling, adaptive `perf-lite` and
  `prefers-reduced-motion` guards, refined selection color. No layout-shifting animation.
- **`app/page.js`**: new **Deal spotlight** card with the biggest live discount, live countdown to
  midnight PKT, animated remaining-time track and a direct `/deals` CTA — built from data already on the
  home page (zero extra reads).

## 2. Mizanflix promo on every page (movies stay off Mizanora)

- **`components/MizanflixPromo.js`**: tasteful, fixed-height, CSS-animated ribbon linking to
  `https://mizanflix.vercel.app` (`target="_blank" rel="noopener noreferrer me"`), configurable via
  `NEXT_PUBLIC_MIZANFLIX_URL`. Zero JavaScript, `no-print`, wrapped in `HideOnAdmin` in
  `app/layout.js` so it appears on every public page and never inside Admin.
- No movies/series/watch routes were restored to Mizanora — that library remains exclusively on
  Mizanflix.

## 3. Sitemaps upgraded to v66 ("sab perfect")

- **`lib/sitemapIds.js`**: shared ordered list `blog, core, songs, products, archive` used by both
  `generateSitemaps()` and `/sitemap.xml`, so the index can never drift from its children.
- **`app/sitemap.js`**: added `/sitemap/songs.xml` (local artist profiles + bounded 6 s mirror read
  of song/artist pages); removed dead `/licence` and `/copyright`; added real `/sitemap-guide`, `/worker`,
  `/account` routes to core.
- **`app/sitemap-guide/page.js`**: live, accurate human-readable sitemap/feed guide on the site.
- **`SITEMAPS.md`**: rewritten to v66 reality (removed obsolete v59 movie/TV/actor claims).
- All XML files: absolute HTTPS URLs, valid `<lastmod>`, deduplicated, far under Google's
  50,000 URLs / 50 MB, blog first, XML/feeds bypass middleware.
- **`scripts/test-v66.mjs`** (`npm run test:v66`, wired into `npm test`): verifies index/generator
  sync, every child's validity offline, dead-route removal, Mizanflix promo link and motion guards.

## 4. GitHub token & Vercel variables

- A GitHub PAT pasted in chat is **not used or stored** — revoke it in GitHub settings. Arena's
  GitHub connection and Vercel's canonical repo link already work.
- **`VERCEL-SETUP-GUIDE.md`**: step-by-step dashboard guide — connect `Mizanoraorg/MIZANORA`,
  and a table of **where to obtain every env var** (Firebase Console, Google Search Console,
  Meta Events Manager, Bing Webmaster Tools, Google AI Studio, imgbb, etc.). Pending priority:
  exact regional Firebase RTDB URL for `FIREBASE_DATABASE_URL` and
  `NEXT_PUBLIC_FIREBASE_DATABASE_URL`.
- **`VERCEL-ENV-AUDIT.md`**: updated with security note and link to the guide.

## Verification

- `npm run check`: 0 problems; `npm test`: all suites incl. `test:v65`, `test:v66`,
  `test:security-integration` pass.
- `npm run build:offline` + local `next start`: all sitemaps, `/sitemap-guide`, `/blog/feed.xml`, home
  and blog pages return 200; Mizanflix ribbon present on public pages.
