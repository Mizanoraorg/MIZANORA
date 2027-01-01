# Mizanora sitemaps & feeds — v66 (current, accurate)

> Live, human-readable version: **https://mizanora.vercel.app/sitemap-guide**

Movies, series, actors and Live TV are **no longer on Mizanora** — that catalogue lives only on
`https://mizanflix.vercel.app`. The old `/sitemap-index.xml` and `/sitemaps/*.xml` movie chunks were
removed in v62; do not submit them to Search Console.

## 1. Submit these to Google Search Console

1. Add URL-prefix property `https://mizanora.vercel.app` and verify with the HTML tag already
   deployed (`NEXT_PUBLIC_GSC_VERIFICATION` in `app/layout.js`).
2. **Sitemaps → submit** `https://mizanora.vercel.app/sitemap.xml` (the index).
3. Optional direct submissions for faster discovery:
   - `https://mizanora.vercel.app/sitemap/blog.xml`
   - `https://mizanora.vercel.app/blog/feed.xml`

`/robots.txt` advertises `/sitemap/blog.xml` and `/sitemap.xml`; `/sitemap.xml` is a valid
`<sitemapindex>` listing all five children, blog first.

## 2. The files

| File | Contents | Typical size |
| --- | --- | --- |
| `/sitemap.xml` | **Sitemap index** — lists all children, blog first | ~1 KB |
| `/sitemap/blog.xml` | `/blog`, 9 category hubs, author hubs, **all 139 guides** with cover images; pure local markdown, zero network | 150 URLs / ~33 KB |
| `/sitemap/core.xml` | Home, shop, worker/account/sitemap guide, tools, 114 surahs, founder images | ~184 URLs / ~33 KB |
| `/sitemap/songs.xml` | Local artist profiles + live song/artist pages (bounded 6 s mirror read) | artist profiles + up to 2,000 songs |
| `/sitemap/products.xml` | Categories + live products with up to 3 images each | bounded by live catalogue |
| `/sitemap/archive.xml` | Archived product cards (`data/catalog/cards-*.json`) | ~11,296 URLs / ~2.7 MB |
| `/blog/feed.xml` | RSS 2.0 with **all 139 guides** | ~74 KB |
| `/news/feed.xml` | Market news feed | dynamic |

Every URL is absolute HTTPS with a valid `<lastmod>`, all files are far below Google's
50,000 URLs / 50 MB limit, and XML/feed paths bypass the middleware matcher entirely
(no Node function invocation on a sitemap fetch). `next.config.js`
`outputFileTracingIncludes` carries `data/catalog/**/*` with `/sitemap/{:path*}`, so
the archive child never loses its JSON shards on Vercel.

## 3. Source files

| File | Role |
| --- | --- |
| `lib/sitemapIds.js` | Ordered child list shared by the index and `generateSitemaps()` |
| `app/sitemap.xml/route.js` | Static `<sitemapindex>` at `/sitemap.xml` |
| `app/sitemap.js` | `generateSitemaps()` + isolated, time-bounded child generators |
| `app/robots.js` | Crawl rules and sitemap declarations |
| `app/blog/feed.xml/route.js` | Full blog RSS (all guides) |
| `app/sitemap-guide/page.js` | Human-readable guide on the site |
| `scripts/test-v65.mjs` | Offline proof that the blog sitemap works with offline/hanging Firebase |

## 4. Troubleshooting

- **"Couldn't fetch" in Search Console** → open the URL in a browser; it must return 200 and valid XML.
  The blog, core and index are static edge files, so a Firebase outage cannot affect them.
- **New guide not indexed yet** → submit `/sitemap/blog.xml` or the guide URL via URL Inspection;
  blog guides are in the first sitemap Google reads.
- **Stale file** → XML revalidates daily; deploy refreshes the static children immediately.
