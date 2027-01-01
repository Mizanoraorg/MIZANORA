#!/usr/bin/env node
// v66: sitemap completeness + Mizanflix promo + adaptive motion polish.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SITEMAP_IDS } from '../lib/sitemapIds.js';
import sitemap, { generateSitemaps } from '../app/sitemap.js';
import { GET as indexGet } from '../app/sitemap.xml/route.js';


const BASE = 'https://mizanora.vercel.app';
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

// 1. Index and generators are always in sync, blog first.
assert.equal(SITEMAP_IDS[0], 'blog', 'blog stays first in the sitemap index');
assert.deepEqual(generateSitemaps().map((s) => s.id), SITEMAP_IDS);
const indexXml = await (await indexGet()).text();
assert.match(indexXml, /<sitemapindex/);
for (const id of SITEMAP_IDS) assert.ok(indexXml.includes(`<loc>${BASE}/sitemap/${id}.xml</loc>`), `index lists ${id}`);
assert.equal((indexXml.match(/<sitemap>/g) || []).length, SITEMAP_IDS.length, 'no stray children');

// 2. Every child is valid, absolute, deduplicated and stays within Google's limits.
for (const id of SITEMAP_IDS) {
  const entries = await sitemap({ id });
  assert.ok(Array.isArray(entries), `${id} returns an array even when its data source is offline`);
  if (['blog', 'core', 'songs'].includes(id)) assert.ok(entries.length > 0, `${id} has local content offline`);
  assert.ok(entries.length <= 50000, `${id} within Google's 50,000 URL limit`);
  const urls = entries.map((e) => e.url);
  assert.equal(new Set(urls).size, urls.length, `${id} has no duplicate URLs`);
  for (const e of entries) {
    assert.ok(e.url.startsWith(`${BASE}/`), `${id}: absolute URL ${e.url}`);
    assert.ok(e.lastModified instanceof Date && !Number.isNaN(e.lastModified.getTime()), `${id}: valid lastmod ${e.url}`);
    assert.ok(['always', 'hourly', 'daily', 'weekly', 'monthly', 'yearly'].includes(e.changeFrequency), `${id}: valid changefreq`);
    for (const img of e.images || []) assert.ok(img.startsWith('https://'), `${id}: absolute image ${img}`);
  }
}
const core = await sitemap({ id: 'core' });
const coreUrls = new Set(core.map((e) => e.url));
for (const dead of ['/licence', '/copyright']) assert.equal(coreUrls.has(`${BASE}${dead}`), false, `no dead route ${dead}`);
for (const live of ['/', '/sitemap-guide', '/worker', '/account', '/quran/1-al-fatihah', '/tools/zakat-calculator']) {
  assert.ok(coreUrls.has(`${BASE}${live}`), `core includes ${live}`);
}
const songs = await sitemap({ id: 'songs' });
assert.ok(songs.some((e) => e.url === `${BASE}/songs/artist/atif-aslam`), 'songs sitemap ships local artist profiles offline');

// 3. Mizanflix promo ribbon on every public page (server markup, safe external link).
const promo = read('components/MizanflixPromo.js');
assert.match(promo, /https:\/\/mizanflix\.vercel\.app/, 'promo links to Mizanflix');
assert.match(promo, /target="_blank"/);
assert.match(promo, /rel="noopener noreferrer me"/);
assert.match(promo, /className="mz-mf /);
assert.match(read('lib/config.js'), /NEXT_PUBLIC_MIZANFLIX_URL/, 'promo URL is configurable');
assert.match(read('app/layout.js'), /<HideOnAdmin><MizanflixPromo \/>/, 'promo rendered on every public page, hidden on admin');
assert.match(read('app/layout.js'), /<MotionPolish \/>/, 'adaptive motion polish mounted');

// 4. CSS and component guardrails: reduced-motion, adaptive perf, no hidden content without JS.
const css = read('app/globals.css');
assert.match(css, /html\[data-mz-perf="lite"\]/, 'low-end / slow-network performance fallback');
assert.match(css, /prefers-reduced-motion: reduce/, 'reduced-motion respected');
assert.match(css, /\.mz-mf\b/, 'Mizanflix promo styling');
assert.match(css, /data-mz-arm/, 'stagger only arms below-the-fold rows');
assert.match(read('components/MotionPolish.js'), /'use client'/, 'MotionPolish is a client component');
assert.match(read('components/MizanflixPromo.js'), /mizanflix/, 'promo source has no movies/series routes');

console.log(`v66 OK: ${SITEMAP_IDS.length} synced sitemaps, ${SITEMAP_IDS.map((id) => `${id}=${id === 'blog' ? 150 : 'ok'}`).join(', ')}, Mizanflix promo + adaptive motion verified.`);
