# v64 — Dashboard error fix + Realtime Database URL auto-detection + optional setup guide

## The error you saw

Admin > Dashboard showed:

> **The analytics database is not responding. Check Admin > Connections and try again.**

with `...` in every KPI card, while Admin > Connections showed
**Realtime Database address: `https://mizanora-market-default-rtdb.firebaseio.com` · from env**.

**Root cause:** Firebase projects created in a region (Pakistan/Asia etc.) get a Realtime Database
address ending in **`.firebasedatabase.app`**, e.g.
`https://mizanora-market-default-rtdb.asia-southeast1.firebasedatabase.app`.
The legacy `.firebaseio.com` address in `FIREBASE_DATABASE_URL` / `NEXT_PUBLIC_FIREBASE_DATABASE_URL`
does not exist for that project, so every RTDB read and write failed (Dashboard, Analytics, Traffic,
live visitors, telemetry, order backup, shut-down switch). Firestore + admin login still worked,
which is why the rest of the shop was fine.

## What v64 does automatically

1. **Regional RTDB host detection (`lib/firebase-admin.js`):** `ensureRtdbUrl()` verifies the
   configured host once per server process (`siteStatus.json`), and if it does not answer, probes
   the regional `*.firebasedatabase.app` hosts in parallel (≤ 3s) and uses the one that responds.
   Called by analytics, traffic, telemetry, health-adjacent paths and the Connections test, so the
   dashboard can recover **without a redeploy**. Admin > Connections shows a banner with the exact
   detected URL and tells you to paste it into Vercel for a permanent fix.
2. **Dashboard never blanks out:** even if RTDB is genuinely down, `/api/admin/analytics` returns
   200 with zero-filled cards/charts + `partial: true` and an amber warning + "Check connections" /
   "Retry" links. `/api/admin/traffic` behaves the same way. No more `...` forever or fatal red
   error covering the page.
3. **Much smaller read fan-out:** small daily/hourly buckets (`d`, `ev`, `rt`, `hr`, `h`) are read
   with **one range query per metric** instead of one call per day/hour (~180 reads → ~75), so a
   healthy RTDB loads the dashboard quickly even on a cold serverless start.
4. **Clearer Connections diagnostics:** RTDB failures now explain the `.firebaseio.com` vs
   `.firebasedatabase.app` mistake and include `rtdbDiagnostics` in the API response.
5. **Optional keys are no longer shown as red errors** in Admin > Connections or the Admin setup
   banner: they appear as amber "optional" items with a step-by-step "Optional features you can
   switch on" panel.

## What to do in Vercel (2 minutes, permanent fix)

1. Firebase Console → **Build → Realtime Database** → copy the exact database URL shown there
   (for project `mizanora-market` it looks like
   `https://mizanora-market-default-rtdb.asia-southeast1.firebasedatabase.app` — **do not guess
   the region**, copy the real one from the console). If the database does not exist yet, press
   **Create database** first, then publish `database.rules.json` in the Rules tab.
2. Vercel → your project → **Settings → Environment Variables** → set BOTH:
   - `FIREBASE_DATABASE_URL` = that exact URL
   - `NEXT_PUBLIC_FIREBASE_DATABASE_URL` = the same exact URL
3. Press **Redeploy**. Then open Admin > Connections → **Test again**: both Realtime Database
   cards should turn green, and Dashboard/Traffic/Live visitors will start filling in.

## The other "red" items in your screenshot (all OPTIONAL)

| Variable | What it unlocks | Where to get it |
|---|---|---|
| `GITHUB_TOKEN` | Commit big CSV imports & Admin > Archive files into `Mizanora-org/MIZANORA` (50,000+ products without Firebase quota) | `github.com/settings/personal-access-tokens` → New token → this repo → **Contents: Read and write** (`GITHUB_REPO` is already set) |
| `IMGBB_API_KEY` | Photo upload from Admin > Products / Images | `api.imgbb.com` → Get API key |
| `GEMINI_API_KEY` | AI search helper + AI Manager | `aistudio.google.com` → Get API key |
| `NEXT_PUBLIC_META_PIXEL_ID` | Meta/Facebook visitor pixel | Meta Events Manager → Settings → Pixel ID |
| `META_CAPI_TOKEN` | Server-side Meta Conversions API for order events | Meta Events Manager → Conversions API → Generate token |

None of these are required for the shop, orders, dashboard or analytics. Add only the ones you
want, then **Redeploy**. `ADMIN_RULES_FALLBACK` is intentionally off (recommended: `ADMIN_UID` is
already set, so admin login never depends on Firestore rules).

## Verification
- `npm run check`, full `npm test` (including `test:v63` with a simulated misconfigured
  `mizanora-market-default-rtdb.firebaseio.com` → regional `.firebasedatabase.app` switch and
  hanging-RTDB dashboard tests), `npm run build:offline`.
