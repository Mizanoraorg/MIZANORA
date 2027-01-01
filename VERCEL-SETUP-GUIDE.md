# Vercel + GitHub setup guide (no token in chat required)

Applies to `https://mizanora.vercel.app` — project `mizanora` (`prj_vx3z8Zw4TiPDTEcNrfAsT8L4Tgjj`),
canonical repo `Mizanoraorg/MIZANORA` (GitHub repo id `1386129461`).

> **Security first:** a GitHub Personal Access Token pasted into a chat is exposed. Revoke it at
> **GitHub → Settings → Developer settings → Personal access tokens → Tokens (classic / fine-grained) → Revoke**
> and never paste tokens into chat, code, or `.env` committed to Git. Arena's GitHub connection and
> Vercel's Git integration already work here — **no PAT is needed** to deploy.

## 1. Connect the correct GitHub repository in Vercel

1. Open **Vercel Dashboard → `mizanora` → Settings → Git**.
2. **Disconnect** any fork (e.g. `muaaz-iqbal/MIZANORA`) if connected.
3. **Connect Git Repository** → choose **`Mizanoraorg/MIZANORA`** (the canonical repo, id `1386129461`), branch `main`.
4. Confirm build settings:
   - Framework Preset: **Next.js**
   - Root Directory: `./`
   - Install Command: `npm install`
   - Build Command: `npm run build`
   - Output Directory: `.next`
   - Node.js Version: `26.x`, Region: `iad1` (Washington, D.C.)
   - Cron: `0 2 * * *` → `/api/cron/security`

Alternatively, if Vercel cannot see the repo from the connected account, install the **Vercel GitHub App**
on `Mizanoraorg` → *Only select repositories* → `MIZANORA`. Vercel then issues its own scoped install;
you do **not** paste a PAT into Vercel.

## 2. Where every environment variable comes from

Open **Vercel → `mizanora` → Settings → Environment Variables** and add/update (scope `Production` + `Preview`):

| Variable | Where to get the exact value |
| --- | --- |
| `FIREBASE_DATABASE_URL`, `NEXT_PUBLIC_FIREBASE_DATABASE_URL` | **Firebase Console → Realtime Database → Data** — copy the full URL at the top (`https://<project>-<region>.firebasedatabase.app`). Currently set to the legacy `*.firebaseio.com` host; **this is the #1 pending fix** for Dashboard analytics/partial reads. Both variables must have the same exact regional URL. |
| `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_APP_ID`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | **Firebase Console → Project settings → General → Your apps → Web app → SDK setup and configuration** (`apiKey`, `authDomain`, `appId`, `projectId`). |
| `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | **Firebase Console → Project settings → Service accounts → Generate new private key** (downloads JSON). `client_email` → `FIREBASE_CLIENT_EMAIL`; `private_key` → `FIREBASE_PRIVATE_KEY` (paste with `\n` escapes, encrypted/secret in Vercel). |
| `ADMIN_UID` | **Firebase Console → Authentication → Users** → copy the owner's UID. |
| `NEXT_PUBLIC_ADMIN_EMAIL` | Admin's Google sign-in email (comma-separated if more than one). |
| `NEXT_PUBLIC_SITE_URL` | `https://mizanora.vercel.app` (or your production domain). |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | WhatsApp Business number in international digits without `+`, e.g. `923062015326`. |
| `NEXT_PUBLIC_GSC_VERIFICATION` | **Google Search Console → Property → Settings → Ownership verification → HTML tag** → copy only the `content="..."` value (already set: `BQdWsL7FqkAgk82-TjWRBZ3s4FdyxkZRIC46EVs8aV8`). |
| `NEXT_PUBLIC_BING_VERIFICATION` | **Bing Webmaster Tools → Verify ownership → HTML tag** → `content` value. |
| `NEXT_PUBLIC_FB_DOMAIN_VERIFICATION` | **Meta Business Suite → Brand safety → Domains → Verify → HTML tag** → `content` value. |
| `NEXT_PUBLIC_META_PIXEL_ID` | **Meta Events Manager → Data sources → Pixel → Settings** → Pixel ID (replaces legacy unused `NEXT_PUBLIC_FACEBOOK_PIXEL_ID`). |
| `META_CAPI_TOKEN` | **Meta Events Manager → Conversions API → Generate access token**. |
| `CRON_SECRET` | Generate any long random string (e.g. `openssl rand -hex 24`). Required so the daily `0 2 * * *` `/api/cron/security` job returns 200 instead of 401. |
| `INDEXNOW_KEY` | **Bing Webmaster Tools → IndexNow → Generate a key** (16–64 alphanumeric); save it at `https://mizanora.vercel.app/<key>.txt`. |
| `GEMINI_API_KEY` (or `GEMINI_API_KEYS`) | **Google AI Studio → API keys → Create API key** (powers AI search / assistant Noor). |
| `IMGBB_API_KEY` | **imgbb.com → Account → API keys** (Admin photo upload). |
| `AD_SECRET`, `DEAL_SECRET`, `TELEMETRY_SECRET` | Generate separate random strings (`openssl rand -hex 24`) for stable token signing. |
| `GITHUB_TOKEN`, `GITHUB_BRANCH` | Only if you want Admin → Archive/Import to push commits to GitHub. Use a **fine-grained PAT** limited to **this one repo** (`Contents: Read & write`), created inside GitHub, entered directly in Vercel's encrypted UI — never in chat. `GITHUB_BRANCH=main`. |
| `NEXT_PUBLIC_MIZANFLIX_URL` | Optional override for the Mizanflix promo ribbon; defaults to `https://mizanflix.vercel.app`. |

Full current audit of the 26 deployed variables and 77 env names used in code: see `VERCEL-ENV-AUDIT.md`.

## 3. Deploy and confirm

1. **Deployments → Create a Deployment → `Mizanoraorg/MIZANORA` / `main`** (or push to `main` and let Git integration deploy automatically).
2. Wait for `READY` and `PROMOTED`, then confirm `mizanora.vercel.app` is the assigned alias.
3. Check these URLs return `200`:
   - `/robots.txt`, `/sitemap.xml`, `/sitemap/blog.xml`, `/sitemap/core.xml`, `/sitemap/songs.xml`, `/sitemap/products.xml`, `/sitemap/archive.xml`
   - `/blog/feed.xml`, `/blog`, `/sitemap-guide`
4. In **Google Search Console**, click **Verify** and submit `https://mizanora.vercel.app/sitemap.xml`.
