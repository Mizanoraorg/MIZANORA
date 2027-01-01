# v67 — Fix all Google Search Console Product snippets / Merchant listings warnings

Branch `arena/25aa54b5-mizanora` · base `04d138f17bc36f837d30ea68eb44deeafd51f41d` · version `67.0.0`

## GSC "Improve item appearance" issues addressed

| GSC issue | Root cause | Fix |
| --- | --- | --- |
| Missing field `returnPolicyCategory` (in `offers.hasMerchantReturnPolicy`) | `hasMerchantReturnPolicy` had `applicableCountry` + `url`, but Google requires `returnPolicyCategory` (and `merchantReturnDays` for a finite window), and expects the field named `merchantReturnLink`. | Added `merchantReturnPolicyJsonLd()` in `lib/productSchema.js`: `applicableCountry: "PK"`, `returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow"`, `merchantReturnDays: 7`, `merchantReturnLink: /returns`. Also wired into Organization JSON-LD (`lib/seo.js`) and stated the same 7-day window in visible text on `/returns` (Google requires markup to match the page). |
| Invalid string length in field `name` | Product `name` in JSON-LD and `<g:title>` in the Merchant feed were unclipped. | `productSchemaName()` trims to **≤150 chars** at a word boundary in both JSON-LD and `<g:title>`. |
| Invalid string length in field `sku` | `sku` was the full product slug; **10,006 of 11,297** archive slugs exceed Google's **50-char** merchant identifier limit. | `productSchemaSku()` keeps the readable head + a stable 10-char hash of the full slug → **≤50 chars, zero collisions** across all 11,297 catalog items. Used for JSON-LD `sku` and feed `<g:id>` / `<g:item_group_id>`. `<g:mpn>` capped at 70 chars. |
| Missing field `aggregateRating` / `review` | No fake ratings are fabricated; these appear only once real, admin-approved reviews exist (GSC showed **0 items** for both). | Kept honest; upgraded the real-review branch with `ratingCount`, `reviewCount`, `bestRating`, `worstRating`, `datePublished` and `itemReviewed` so approved reviews produce fully valid markup automatically. |

## Files

- `lib/productSchema.js` (new): pure, testable helpers `productSchemaName`, `productSchemaSku`, `productSchemaMpn`, `productSchemaDescription`, `merchantReturnPolicyJsonLd`, `productJsonLd`.
- `app/product/[slug]/page.js`: uses `productJsonLd(p, { reviews, videos })`.
- `app/api/feed/google/route.js`: uses the same name/sku/mpn limits.
- `lib/seo.js`, `app/returns/page.js`: Organization-level return policy + matching visible 7-day policy.
- `scripts/test-v67.mjs` (`npm run test:v67`, wired into `npm test`): checks all 11,297 real names/slugs, zero SKU collisions, return policy fields, honest review behavior and wiring.

## After deploying

In Search Console → Product snippets → click **Validate fix**. Google recrawls a sample of product
pages; allow a few days for the trend to clear. For `aggregateRating` and `review`, the warnings
will disappear on their own for products with approved customer reviews — no synthetic ratings are added.
