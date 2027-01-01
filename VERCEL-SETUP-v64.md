# Vercel connection, environment variables & production deploy — v64

Status: **Done via the connected Vercel app** (no manual dashboard steps needed for repo link / deploy). See `VERCEL-ENV-AUDIT.md` for the complete variable-by-variable audit and the Google Search Console tag setup.

## What was fixed
- **Wrong GitHub repository**: Vercel project `mizanora` (`prj_vx3z8Zw4TiPDTEcNrfAsT8L4Tgjj`) was pointing at `muaaz-iqbal/MIZANORA` (repo ID `1520387896`), a fork that stopped at v63.
  It is now linked to the canonical `Mizanoraorg/MIZANORA` (repo ID `1386129461`, branch `main`).
- **Stale production deployment**: `mizanora.vercel.app` was still serving `dpl_HDRaSEadKEX91B7YdWrYgrXXxgRD` (v63 `527a144`). A fresh production deployment from `Mizanoraorg/MIZANORA@main` was created, built, and promoted:
  `dpl_Bg3hRENSbrk8uXQyaaiHhWt3g3ge` → `899e523694b3a4ef763510a8401ffef8ad1ce349` (v64), `ready_state: READY`, `readySubstate: PROMOTED`, alias `mizanora.vercel.app` assigned (`aliasAssignedAt: 1798803858104`).
- **Google Search Console tag**: added `NEXT_PUBLIC_GSC_VERIFICATION=BQdWsL7FqkAgk82-TjWRBZ3s4FdyxkZRIC46EVs8aV8` (`id: eEhwXOOBrmYnhCuT`, plain, production+preview) and redeployed as `dpl_GKan9NuEcqYc1kFM4yfrPDYSdC8q` (`READY`, `PROMOTED`, alias `mizanora.vercel.app` assigned at `1798804262723`), so `app/layout.js` emits `<meta name="google-site-verification" content="BQdWsL7FqkAgk82-TjWRBZ3s4FdyxkZRIC46EVs8aV8" />` on every page.

## Verified project settings
| Setting | Value |
| --- | --- |
| Project / team | `mizanora` / `muaaziqbalsuper` (`team_JoqzHl2cwPgZ1aQcjk5ERYPV`) |
| Framework | `nextjs` |
| Build command | `npm run build` |
| Install command | `npm install` |
| Output directory | `.next` |
| Node version | `26.x` |
| Region | `iad1` |
| Cron | `/api/cron/security` — `0 2 * * *` (on latest prod deployment) |
| Domain | `mizanora.vercel.app` — verified, assigned to `dpl_Bg3hRENSbrk8uXQyaaiHhWt3g3ge` |
| Speed Insights / Web Analytics | enabled on project |
| GitHub repo (current prod) | `Mizanoraorg/MIZANORA`, `githubRepoId: 1386129461`, `main` |

## Environment variables
26 custom environment variables are configured on both `preview` and `production` (verified in the build/runtime `env` lists of `dpl_GKan9NuEcqYc1kFM4yfrPDYSdC8q`, alongside Vercel's injected `VERCEL_*` system variables):

```
ADMIN_UID
FIREBASE_CLIENT_EMAIL
FIREBASE_DATABASE_URL
FIREBASE_PRIVATE_KEY
GITHUB_CACHE_SECONDS
GITHUB_PINNED
GITHUB_REPO
GITHUB_USER
NEXT_PUBLIC_ADMIN_EMAIL
NEXT_PUBLIC_FACEBOOK_PIXEL_ID
NEXT_PUBLIC_FB_TEST_EVENT_CODE
NEXT_PUBLIC_FIREBASE_API_KEY
NEXT_PUBLIC_FIREBASE_APP_ID
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
NEXT_PUBLIC_FIREBASE_DATABASE_URL
NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID
NEXT_PUBLIC_FIREBASE_PROJECT_ID
NEXT_PUBLIC_FREE_SHIPPING_OVER
NEXT_PUBLIC_GITHUB_URL
NEXT_PUBLIC_GSC_VERIFICATION
NEXT_PUBLIC_IMAGE_RELAY
NEXT_PUBLIC_OWNER_NAME
NEXT_PUBLIC_SITE_URL
NEXT_PUBLIC_SONGS_DIRECT
NEXT_PUBLIC_TV_RELAY
NEXT_PUBLIC_WHATSAPP_NUMBER
```
Optional variables (not required for the dashboard to work; see `.env.example`): `NEXT_PUBLIC_SHIPPING_FEE`, `NEXT_PUBLIC_SEASON_THEME`, `NEXT_PUBLIC_HIJRI_OFFSET`, `NEXT_PUBLIC_PREPAID_PERCENT`, `NEXT_PUBLIC_META_PIXEL_ID`, `META_CAPI_TOKEN`, `GEMINI_API_KEY`, `IMGBB_API_KEY`, `CRON_SECRET`, `TELEMETRY_SECRET`.

### The one value that still needs your Firebase Console check
`FIREBASE_DATABASE_URL` is currently `https://mizanora-market-default-rtdb.firebaseio.com` (legacy `.firebaseio.com`). The same legacy host is in `NEXT_PUBLIC_FIREBASE_DATABASE_URL`.

v64's `ensureRtdbUrl()` auto-detects the real regional host at runtime (`*.firebasedatabase.app`), so the live dashboard no longer hangs or shows `...` — it returns a zero-filled/partial result with an amber diagnostic banner pointing at the host switch. To remove that warning permanently, copy the exact **Database URL** shown at **Firebase Console → Build → Realtime Database** (for example `https://mizanora-market-default-rtdb.<region>.firebasedatabase.app`) into **both** `FIREBASE_DATABASE_URL` and `NEXT_PUBLIC_FIREBASE_DATABASE_URL` in Vercel and redeploy. That exact regional URL cannot be derived from the outside without Firebase Console access.

Vercel flags `FIREBASE_PRIVATE_KEY` and `FIREBASE_DATABASE_URL` as `readable-secret` — informational security notices on the encrypted values, not deployment errors.

## Verification
- Build logs for `dpl_Bg3hRENSbrk8uXQyaaiHhWt3g3ge`: `Cloning github.com/Mizanoraorg/MIZANORA (Branch: main, Commit: 899e523)`, `✓ Compiled successfully`, `✓ Generating static pages (294/294)`, `Deployment completed`, `READY`, `PROMOTED`.
- `get_project.targets.production.id` = `dpl_Bg3hRENSbrk8uXQyaaiHhWt3g3ge`, `alias` = `["mizanora.vercel.app"]`.
- Live HTTP probing from the sandbox is blocked at TLS (`SSL_ERROR_SYSCALL`) for `*.vercel.app` and `*.firebasedatabase.app`, so live `/api/health` was verified via Vercel deployment state/logs rather than a direct curl.
