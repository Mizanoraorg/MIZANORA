#!/usr/bin/env node
// v65: split sitemaps, blog first, resilient to Firebase outages.
import assert from 'node:assert/strict';
import { getPosts, getBlogCategories } from '../lib/blog.js';
import sitemap, { generateSitemaps } from '../app/sitemap.js';
import robots from '../app/robots.js';
import { GET as indexGet } from '../app/sitemap.xml/route.js';
import { SITEMAP_IDS } from '../lib/sitemapIds.js';
import { GET as feedGet } from '../app/blog/feed.xml/route.js';

const BASE = 'https://mizanora.vercel.app';
const ids = generateSitemaps().map((s) => s.id);
assert.deepEqual(ids, SITEMAP_IDS, 'sitemap ids match the shared index list');
assert.equal(ids[0], 'blog', 'blog sitemap must come FIRST in the index');

const posts = getPosts();
const cats = getBlogCategories();
assert.ok(posts.length > 100, `expected full blog catalogue, got ${posts.length}`);

// MIZANORA_TIMEOUT_SCALE=0.02 in test:v65 makes the 1500ms cap ~30ms.
const blog = await sitemap({ id: 'blog' });
const urls = blog.map((x) => x.url);
assert.equal(new Set(urls).size, urls.length, 'no duplicate URLs in blog sitemap');
assert.ok(urls.includes(`${BASE}/blog`), '/blog hub present');
for (const c of cats) assert.ok(urls.includes(`${BASE}/blog/category/${c.slug}`), `category hub ${c.slug} present`);
assert.ok(urls.some((u) => u.startsWith(`${BASE}/blog/author/`)), 'author hub present');
for (const p of posts) assert.ok(urls.includes(`${BASE}/blog/${p.slug}`), `guide ${p.slug} present`);

for (const entry of blog) {
  assert.ok(entry.url.startsWith(`${BASE}/`), `absolute URL: ${entry.url}`);
  assert.ok(entry.lastModified instanceof Date && !Number.isNaN(entry.lastModified.getTime()), `valid lastmod: ${entry.url}`);
  assert.ok(['weekly', 'monthly', 'daily', 'yearly'].includes(entry.changeFrequency), `valid changefreq: ${entry.url}`);
  for (const img of entry.images || []) assert.ok(img.startsWith('https://'), `absolute image: ${img}`);
}

// Every child sitemap stays valid and fetchable even when its Firebase/archive source is down.
for (const id of ids) {
  const entries = await sitemap({ id });
  assert.ok(Array.isArray(entries), `${id} returns an array`);
  for (const e of entries) {
    assert.ok(e.url.startsWith(`${BASE}/`), `${id}: absolute URL ${e.url}`);
    assert.ok(e.lastModified instanceof Date && !Number.isNaN(e.lastModified.getTime()), `${id}: valid lastmod ${e.url}`);
  }
}
const core = await sitemap({ id: 'core' });
assert.ok(core.some((e) => e.url === `${BASE}/`), 'home page in core sitemap');

const r = robots();
assert.equal(r.sitemap[0], `${BASE}/sitemap/blog.xml`, 'robots.txt advertises blog sitemap first');
assert.ok(r.sitemap.includes(`${BASE}/sitemap.xml`), 'robots.txt advertises the sitemap index');

const indexRes = await indexGet();
assert.equal(indexRes.status, 200);
const indexXml = await indexRes.text();
assert.match(indexXml, /<sitemapindex/);
for (const id of ids) assert.ok(indexXml.includes(`<loc>${BASE}/sitemap/${id}.xml</loc>`), `index lists ${id}.xml`);

const feedRes = await feedGet();
assert.equal(feedRes.status, 200);
const feedXml = await feedRes.text();
assert.equal((feedXml.match(/<item>/g) || []).length, posts.length, 'RSS feed lists every guide');
for (const p of posts) assert.ok(feedXml.includes(`${BASE}/blog/${p.slug}`), `feed includes ${p.slug}`);

console.log(`v65 OK: ${ids.length} sitemaps (${ids.join(', ')}), index valid, ${blog.length} blog URLs incl. ${posts.length} guides, ${cats.length} categories, RSS ${posts.length} items, all valid & absolute.`);
