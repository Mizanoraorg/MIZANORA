# Vercel Environment Variable Audit — `mizanora` (2026-12-31)

Source of truth: runtime/build `env` lists of production deployment `dpl_GKan9NuEcqYc1kFM4yfrPDYSdC8q` (`READY` / `PROMOTED`, alias `mizanora.vercel.app`, commit `899e523...` from `Mizanoraorg/MIZANORA@main`), cross-checked against `.env.example` and `process.env.*` usage in `app/`, `lib/`, `components/`.

> **v66 security note:** never paste GitHub PATs into chat. If a token was shared, revoke it in
> GitHub → Settings → Developer settings → Personal access tokens. The canonical repo is already
> connected via Arena GitHub + Vercel Git integration; follow `VERCEL-SETUP-GUIDE.md` for the
> exact dashboard steps and **where to obtain every variable**. Add optional
> `NEXT_PUBLIC_MIZANFLIX_URL` (default `https://mizanflix.vercel.app`) if the Mizanflix domain changes.

## 1. Google Search Console tag — DONE
- User supplied: `<meta name="google-site-verification" content="BQdWsL7FqkAgk82-TjWRBZ3s4FdyxkZRIC46EVs8aV8" />`
- `app/layout.js` already emits this exact tag from `metadata.verification.google` when `NEXT_PUBLIC_GSC_VERIFICATION` is set.
- Created env var `NEXT_PUBLIC_GSC_VERIFICATION` (`id: eEhwXOOBrmYnhCuT`, `type: plain`, `target: ["production","preview"]`) = `BQdWsL7FqkAgk82-TjWRBZ3s4FdyxkZRIC46EVs8aV8`.
- Redeployed: `dpl_GKan9NuEcqYc1kFM4yfrPDYSdC8q` — `READY`, `PROMOTED`, `mizanora.vercel.app` assigned; `NEXT_PUBLIC_GSC_VERIFICATION` present in both `build.env` and runtime `env`.
- Next step in Search Console (browser only): property `https://mizanora.vercel.app` → HTML tag → **Verify**, then add sitemaps `sitemap.xml` and `blog/feed.xml`.

## 2. Currently set in Vercel — 26 custom variables (all `preview` + `production`)

### Required / active (13)
| Variable | Note |
| --- | --- |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | `mizanora-market` |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | client web API key |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Firebase Auth domain |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | web app ID |
| `FIREBASE_CLIENT_EMAIL` | Admin SDK service account |
| `FIREBASE_PRIVATE_KEY` | Admin SDK private key (`readable-secret` notice, encrypted) |
| `ADMIN_UID` | admin gate |
| `NEXT_PUBLIC_ADMIN_EMAIL` | admin login email(s) |
| `FIREBASE_DATABASE_URL` | ⚠️ legacy `https://mizanora-market-default-rtdb.firebaseio.com` — replace with exact regional `*.firebasedatabase.app` URL from Firebase Console |
| `NEXT_PUBLIC_FIREBASE_DATABASE_URL` | ⚠️ same legacy URL — replace with the same exact regional URL |
| `NEXT_PUBLIC_SITE_URL` | `https://mizanora.vercel.app` |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | checkout WhatsApp |
| `NEXT_PUBLIC_GSC_VERIFICATION` | ✅ just added (Search Console tag) |

### Set, optional / tuning (9)
`NEXT_PUBLIC_FREE_SHIPPING_OVER`, `NEXT_PUBLIC_GITHUB_URL`, `GITHUB_USER`, `GITHUB_REPO`, `GITHUB_PINNED`, `GITHUB_CACHE_SECONDS`, `NEXT_PUBLIC_IMAGE_RELAY`, `NEXT_PUBLIC_SONGS_DIRECT`, `NEXT_PUBLIC_TV_RELAY`

### Set but NOT used by current code — legacy leftovers (4)
`NEXT_PUBLIC_OWNER_NAME`, `NEXT_PUBLIC_FACEBOOK_PIXEL_ID`, `NEXT_PUBLIC_FB_TEST_EVENT_CODE`, `NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID`
(Current Meta Pixel code uses `NEXT_PUBLIC_META_PIXEL_ID`, which is **not** set.)

## 3. NOT set in Vercel (exact names)

### Worth setting / functional gaps
| Variable | Why |
| --- | --- |
| `CRON_SECRET` | `/api/cron/security` (`0 2 * * *`) returns **401** without it — daily security-log retention does not run |
| `FIREBASE_DATABASE_URL` / `NEXT_PUBLIC_FIREBASE_DATABASE_URL` | **Set, but wrong value** (legacy host); see section 2 |
| `NEXT_PUBLIC_META_PIXEL_ID` | Meta Pixel on shop (legacy `NEXT_PUBLIC_FACEBOOK_PIXEL_ID` is ignored) |
| `META_CAPI_TOKEN` | Meta Conversions API server events |
| `GEMINI_API_KEY` (or `GEMINI_API_KEYS` / `GOOGLE_API_KEY`) | AI search / assistant |
| `IMGBB_API_KEY` | Admin photo upload |
| `INDEXNOW_KEY` | Instant Bing/Yandex/Seznam/Naver indexing (16–64 alphanumeric) |
| `TELEMETRY_SECRET` | HMAC for anonymous presence IDs |
| `AD_SECRET` | Stable Ads API token signing |
| `DEAL_SECRET` | Stable AI assistant discount/negotiation secret |
| `GITHUB_TOKEN`, `GITHUB_BRANCH` | One-click Admin > Archive / Import commits to GitHub |
| `NEXT_PUBLIC_BING_VERIFICATION`, `NEXT_PUBLIC_FB_DOMAIN_VERIFICATION` | Bing Webmaster / Meta domain verification meta tags |

### Optional — have working defaults (not needed unless you want to change them)
`NEXT_PUBLIC_SHIPPING_FEE` (default 250), `NEXT_PUBLIC_SEASON_THEME` (default `winter`; `auto` supported), `NEXT_PUBLIC_HIJRI_OFFSET` (default `-1`), `NEXT_PUBLIC_ANNOUNCEMENT`, `NEXT_PUBLIC_FACEBOOK_URL`, `NEXT_PUBLIC_PREPAID_PERCENT`, `NEXT_PUBLIC_PAY_EASYPAISA`, `NEXT_PUBLIC_PAY_JAZZCASH`, `NEXT_PUBLIC_PAY_BANK`, `NEXT_IMAGE_PROXY_HOSTS`, `NEXT_PUBLIC_IMAGE_RELAY_HOSTS`, `NEXT_PUBLIC_EXTRA_HOSTS`, `HOME_WINDOW`, `STORE_WINDOW`, `REEL_PARTS`, `MZ_TV_DEMO`, `TMDB_API_KEY`, `SONGS_API_BASE`, `ADMIN_RULES_FALLBACK`, `ANALYTICS_OFF`, `ANALYTICS_SALT`, `ANALYTICS_FULL_IP`, `TRAFFIC_GOAL`, `TRUST_PROXY_HEADERS`, `FIRESTORE_REST_TIMEOUT_MS`, `MIZANORA_TIMEOUT_SCALE`, `CATALOG_CACHE_SECONDS`, `GITHUB_RETRY_SECONDS`, `TV_PROXY_SECRET`, `MOVIES_SITEMAP_LIMIT`, `CAST_TOKEN`, `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET`, `YOUTUBE_REFRESH_TOKEN`, `META_TEST_EVENT_CODE`

**None of the optional keys caused the Dashboard analytics error** — that was the legacy RTDB host; v64 auto-detects the regional host and shows an amber diagnostic banner until the env value is corrected.
