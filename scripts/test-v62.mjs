/**
 * Mizanora v62 — Product-first shop + New Year celebration.
 *
 * What this suite pins down (offline, no network):
 *   1. Live TV and Movies are completely gone: routes, APIs, nav, home, feed, search, sitemap.
 *   2. Product cards are richer and stay fast (delegated events, zero per-card JS).
 *   3. The New Year clock follows Asia/Karachi, activates only 30 Dec – 3 Jan,
 *      and the ribbon / hero / canvas fireworks are wired without breaking reduced motion.
 *
 * Run: node scripts/test-v62.mjs
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { karachiParts, midnightPktMs, newYearState, countdownParts, formatCountdown } from '../lib/newyear.js';
import { buildFeed } from '../lib/marketFeed.js';
import { siteSearch } from '../lib/siteSearch.js';

const read = (p) => (existsSync(p) ? readFileSync(p, 'utf8') : '');
let checks = 0;
const ok = (msg) => { checks += 1; console.log(`ok    ${msg}`); };

// ---- 1. Live TV + Movies are gone -----------------------------------------
for (const gone of [
  'app/live', 'app/live-channel', 'app/movies', 'app/admin/tv', 'app/admin/movies',
  'app/admin/play-servers', 'app/admin/live-channel', 'app/api/live', 'app/api/movies',
  'app/api/tv', 'app/api/person', 'app/api/poster', 'app/sitemaps',
  'data/imdb-ids.txt', 'data/imdb-seed.json', 'lib/liveTv.js', 'lib/movies.js',
  'components/LiveTvPlayer.js', 'components/CinemaPlayer.js', 'components/MoviesStrip.js',
]) {
  assert.equal(existsSync(gone), false, `${gone} must be removed`);
}
ok('Live TV and Movies routes, libraries, components and IMDb dumps are removed');

for (const surf of ['components/Header.js', 'components/Footer.js', 'components/BottomNav.js', 'components/HomeHub.js', 'components/AdminNav.js', 'components/SiteGate.js', 'components/ClosedShop.js', 'components/SearchBox.js', 'app/page.js', 'app/sitemap.js', 'app/search/page.js', 'app/llms.txt/route.js']) {
  const s = read(surf);
  assert.doesNotMatch(s, /href="\/live|href="\/movies|getTvConfig|getMoviesHub|MoviesStrip|LiveStrip|channelSlugs/, `${surf} must not link to or load Live TV / Movies`);
}
ok('no navigation, home, search or sitemap surface points at Live TV or Movies');

assert.match(read('app/robots.js'), /sitemap: \[absUrl\('\/sitemap\.xml'\)\]/, 'robots lists only the core product sitemap');
assert.doesNotMatch(read('app/globals.css'), /mztv-|mz-live-strip/, 'dead player and live-bar CSS is gone');
const pkg = JSON.parse(read('package.json'));
assert.equal(pkg.dependencies.dashjs, undefined, 'dash.js was only used by the removed TV/movie players');
assert.match(pkg.scripts.test, /test-v62\.mjs/, 'v62 suite is wired into npm test');
assert.doesNotMatch(pkg.scripts.test, /test-v50|test-admin-tv|test-v54/, 'obsolete TV/movie test scripts are removed');
ok('sitemap, CSS, dependencies and test chain are slimmed down');

const feed = buildFeed({
  products: [{ id: 1, name: 'Suit', price: 1000 }, { id: 2, name: 'Watch', price: 500 }],
  islamic: [{ ref: 'ayat' }],
  tools: [{ slug: 'zakat-calculator' }],
  images: [],
  day: 2,
  max: 12,
});
assert.ok(feed.some((x) => x.kind === 'product'));
assert.ok(!feed.some((x) => x.kind === 'tv'));
const sr = siteSearch('zakat', { books: [], posts: [], surahs: [] });
assert.deepEqual(Object.keys(sr).sort(), ['hadith', 'pages', 'posts', 'quran', 'tools']);
ok('home feed and site search are product/Islamic/tool-only');

// ---- 2. Product cards: richer, still zero per-card JS ----------------------
const card = read('components/ProductCard.js');
assert.match(card, /mz-deal-badge/, 'discounts get a shimmering badge');
assert.match(card, /mz-new-badge/, 'fresh arrivals get a NEW badge');
assert.match(card, /Save \{formatPKR\(save\)\}/, 'the exact rupee saving is shown');
assert.match(card, /data-act="add"/, 'delegated add-to-cart is intact');
assert.doesNotMatch(card, /^'use client';/, 'product cards stay server markup (zero per-card hydration)');
assert.match(read('app/globals.css'), /mz-card-badges/, 'card badge styles exist');
ok('product cards show deals, new arrivals and savings without per-card JavaScript');

// ---- 3. New Year clock (Asia/Karachi = UTC+5) ------------------------------
assert.deepEqual(karachiParts(new Date('2026-12-31T18:30:00Z')), {
  year: 2026, month: 12, day: 31, hour: 23, minute: 30, second: 0,
});
assert.equal(midnightPktMs(2027), Date.UTC(2027, 0, 1) - 5 * 3600000);

const eve = newYearState(new Date('2026-12-31T18:30:00Z')); // 23:30 PKT, 30 min to 2027
assert.equal(eve.active, true);
assert.equal(eve.phase, 'countdown');
assert.equal(eve.year, 2027);
assert.equal(eve.msLeft, 30 * 60000);
assert.equal(formatCountdown(eve.msLeft), '00:30:00');
assert.deepEqual(countdownParts(eve.msLeft), { days: 0, hours: 0, minutes: 30, seconds: 0 });

const midnight = newYearState(new Date('2026-12-31T19:00:00Z')); // 00:00 PKT, 1 Jan 2027
assert.equal(midnight.active, true);
assert.equal(midnight.phase, 'celebrate');
assert.equal(midnight.year, 2027);
assert.equal(midnight.msLeft, 0);

const jan3 = newYearState(new Date('2027-01-03T18:45:00Z')); // 23:45 PKT, 3 Jan
assert.equal(jan3.phase, 'celebrate');
const jan4 = newYearState(new Date('2027-01-04T00:00:00Z')); // 05:00 PKT, 4 Jan
assert.equal(jan4.active, false);
const july = newYearState(new Date('2026-07-01T00:00:00Z'));
assert.equal(july.active, false);
assert.equal(july.phase, 'idle');
ok('New Year window, countdown and midnight rollover follow Pakistan time');

// ---- 4. Celebration wiring + performance guard -----------------------------
const layout = read('app/layout.js');
assert.match(layout, /<NewYearRibbon \/>/, 'ribbon is mounted site-wide');
assert.match(layout, /<NewYearFX \/>/, 'fireworks canvas is mounted site-wide');
const home = read('app/page.js');
assert.match(home, /<NewYearHero dealCount=\{deals\.length\} \/>/, 'home shows the festive hero with deal count');
assert.match(home, /New Year \$\{ny\.year\} deals/, 'deal shelf gets a New Year title during the window');
const fx = read('components/NewYearFX.js');
assert.match(fx, /prefers-reduced-motion: reduce/, 'reduced motion disables fireworks');
assert.match(fx, /mz_fx.*off/, 'the visitor FX switch is respected');
assert.match(fx, /saveData/, 'data-saver disables fireworks');
assert.match(fx, /document\.hidden/, 'fireworks pause on hidden tabs');
assert.match(fx, /requestAnimationFrame/, 'one rAF loop drives all particles');
assert.match(fx, /newYearState\(\)/, 'canvas checks the active window itself');
assert.match(read('app/globals.css'), /prefers-reduced-motion: reduce[^}]*mz-ny-burst/s, 'CSS hero animation respects reduced motion');
ok('New Year ribbon, hero and canvas fireworks are wired with performance and accessibility guards');

console.log(`v62: ${checks} checks OK — product-first shop, no Live TV/Movies, Happy New Year ready.`);
