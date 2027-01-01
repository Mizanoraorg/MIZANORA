# Mizanora v62 — Product-first shop + Happy New Year

> **Request:** "Live TV movies system khtam karo, products mazedaar aur fast banao, New Year animation bhi."

## 1. Live TV aur Movies system — khatam

Poora streaming / movies subsystem hata diya gaya (sirf links nahi,poora code, data aur routes):

* **Public pages:** `/live`, `/live/[slug]`, `/live-channel`, `/movies` (aur uske andar ke saare pages) → ab `404`.
* **APIs:** `/api/live/*`, `/api/movies/*`, `/api/tv/*`, `/api/person/*`, `/api/poster/*`, aur unke admin endpoints.
* **Admin:** `Live Channel`, `Live TV`, `Movies & Series`, `Play Servers` menu aur pages.
* **Home / navigation:** `Header`, `Footer`, `BottomNav`, `HomeHub`, `LiveStrip`, `MoviesStrip`, `MarketFeed` aur `FeedFilter` se TV/movies doors, channel strips aur tabs gaye. Mobile tab bar ab **Home · Deals · Shop · Quran · Songs** hai.
* **Search / assistant / sitemap:** `SearchBox`, `/search`, Noor assistant, `siteSearch`, `sitemap.xml`, `robots.txt`, `llms.txt` aur blog categories ab products, songs, Quran, Hadith aur tools par focused hain.
* **Data aur dependencies:** `data/imdb-ids.txt` (11 MB), `data/imdb-seed.json` (7.6 MB), ~26 stale movie/Live-TV blog guides, 440 lines dead player CSS, aur `dashjs` dependency hatayi gayi.

**Speed result:** `next build` me prerendered pages **534 → 282**, home page ab `getTvConfig()` / `getChannelConfig()` nahi karti, mixed feed me TV cards nahi, aur core sitemap se ~50,000 movie/channel URLs gaye.

## 2. Products — mazedaar aur fast

* `ProductCard` (server markup, zero per-card JavaScript) me ab **shimmering discount badge**, **HOT / NEW** badges, aur exact **"Save Rs X"** pill dikhti hai; hover lift + image zoom pehle se thi.
* Home par New Year ke din **"New Year 2027 deals: sab se sasti"** shelf aur festive hero deal count ke saath.
* `BottomNav` ka **Deals** tab aur `HomeHub` ke product-first doors shopping ko center par late hain.
* Archive/snapshot settings sirf chhoti public settings (deals, music, theme, banners, reels) rakhti hain — 100k-channel sharding code gayi.

## 3. Happy New Year animation (30 Dec – 3 Jan, PKT)

* `lib/newyear.js`: Pakistan time (`Asia/Karachi`) par countdown aur midnight rollover. Window ke bahar kuch bhi render ya run nahi hota.
* `components/NewYearRibbon.js`: site-wide slim bar — 30/31 Dec ko **live countdown to 2027**, 1–3 Jan ko **"Happy New Year 2027!"**, Celebrate button aur session dismiss.
* `components/NewYearHero.js`: home par compact golden festive hero (CSS-only fireworks, pure server markup) + **New Year deals** CTA.
* `components/NewYearFX.js`: ONE lightweight `<canvas>` me fireworks, sirf `requestAnimationFrame`, no libraries. Device/link budget, `mz_fx` off switch, `prefers-reduced-motion`, data-saver, hidden tab aur fast scroll par pause.

## 4. Verification

```bash
npm run check      # 437 files, 0 broken links / missing exports
npm test           # v62 suite + poori existing test chain
npm run build:offline
```

`scripts/test-v62.mjs` in sab ko pin karta hai: TV/movies ka poora removal, product card upgrades, PKT New Year clock, aur animation ke performance/accessibility guards.
