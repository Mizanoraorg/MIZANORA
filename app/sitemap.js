import { absUrl } from '@/lib/config';
import { getCategories, getProducts } from '@/lib/products';
import { allCards } from '@/lib/catalogQuery';
import { getBlogCategories, getPosts, authorSlug } from '@/lib/blog';
import { SURAHS, slugOfSurah } from '@/lib/quran';
import { TOOLS } from '@/lib/tools';
import { getMuaazImages } from '@/lib/imagesServer';
import { FOUNDER } from '@/lib/team';
import { founderPhotoUrls } from '@/lib/founderPhotos';
import { withTimeout } from '@/lib/withTimeout';
import { SITEMAP_IDS } from '@/lib/sitemapIds';
import { ARTIST_PROFILES } from '@/lib/artistProfiles';
import { getSongsForSitemap } from '@/lib/songsServer';

// v65: SPLIT SITEMAPS WITH THE BLOG FIRST.
// v64 had ONE sitemap of ~12,000 addresses: 11,000+ product/archive URLs came first and all 139
// blog guides were appended at the very END. Google fetched the head (products) and left the
// guides uncrawled. On top of that, generating ANY part of it waited on Firebase (getProducts,
// allCards, getMuaazImages), so one slow read could make /sitemap.xml fail to fetch entirely.
//
// v66: /sitemap.xml is an INDEX listing /sitemap/blog.xml first, then core, songs, products, archive:
//   - blog: pure local markdown, zero network -> always fast, always fetchable, all guides + hubs
//   - core: static pages, tools, surahs, founder images (Firebase images bounded + optional)
//   - songs: dynamic song + artist pages (bounded mirror read, local artist profiles always included)
//   - products / archive: isolated, bounded -> failure cannot affect the blog sitemap
export const revalidate = 86400;

export function generateSitemaps() {
  return SITEMAP_IDS.map((id) => ({ id }));
}

// Never emit <lastmod>Invalid Date</lastmod> — Google rejects entries with a bad date.
const safeDate = (v, fallback = new Date()) => {
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? fallback : d;
};
const absoluteImage = (img) => {
  const s = String(img || '').trim();
  return s ? (s.startsWith('http') ? s : absUrl(s)) : '';
};

// BLOG (first in the sitemap index): /blog, topic hubs, author hubs, and EVERY guide, newest first.
// Priority and weekly changeFrequency tell Google this is the fresh content to come back for.
function blogSitemap() {
  const now = new Date();
  const posts = [...getPosts()].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const cats = getBlogCategories();
  const authors = [...new Set(posts.map((p) => String(p.author || '').trim()).filter(Boolean))];
  return [
    { url: absUrl('/blog'), lastModified: posts[0] ? safeDate(posts[0].date, now) : now, changeFrequency: 'weekly', priority: 0.9 },
    ...cats.map((c) => ({ url: absUrl(`/blog/category/${c.slug}`), lastModified: now, changeFrequency: 'weekly', priority: 0.8 })),
    ...authors.map((a) => ({ url: absUrl(`/blog/author/${authorSlug(a)}`), lastModified: now, changeFrequency: 'monthly', priority: 0.6 })),
    ...posts.map((p) => {
      const img = String(p.image || '').trim();
      const images = img ? [img.startsWith('http') ? img : absUrl(img)] : [];
      return {
        url: absUrl(`/blog/${p.slug}`),
        lastModified: safeDate(p.date, now),
        changeFrequency: 'weekly',
        priority: 0.8,
        ...(images.length ? { images } : {}),
      };
    }),
  ];
}

// CORE: shop entry pages, tools, Quran surahs and the founder page with its images.
async function coreSitemap() {
  const now = new Date();
  const fixed = [
    ['/', 1.0, 'daily'], ['/products', 0.9, 'daily'], ['/how-to-order', 0.7, 'monthly'], ['/workers', 0.8, 'monthly'], ['/reels', 0.6, 'weekly'], ['/track', 0.4, 'monthly'],
    ['/about', 0.5, 'monthly'], ['/team', 0.7, 'weekly'], ['/contact', 0.5, 'monthly'], ['/faq', 0.6, 'monthly'], ['/connect', 0.4, 'monthly'],
    ['/stats', 0.5, 'daily'], ['/news', 0.8, 'daily'], ['/songs', 0.8, 'daily'],
    ['/returns', 0.3, 'yearly'], ['/shipping', 0.5, 'monthly'], ['/size-guide', 0.5, 'monthly'], ['/islamic', 0.6, 'weekly'], ['/deals', 0.9, 'daily'], ['/quran', 0.7, 'monthly'], ['/hadith', 0.7, 'monthly'], ['/tools', 0.9, 'weekly'], ['/reviews', 0.7, 'daily'], ['/muaaz-iqbal', 0.8, 'monthly'], ['/winter', 0.7, 'weekly'], ['/privacy-policy', 0.3, 'yearly'], ['/terms', 0.3, 'yearly'],
    // v66: real routes only (removed dead /licence and /copyright), plus the worker and sitemap guides.
    ['/worker', 0.6, 'monthly'], ['/account', 0.3, 'monthly'], ['/sitemap-guide', 0.4, 'monthly'],
  ].map(([p, priority, changeFrequency]) => ({ url: absUrl(p), lastModified: now, changeFrequency, priority }));

  // Admin > Images are optional: a 1.5s cap keeps the core sitemap fetchable even when RTDB is down.
  const muaazImgs = await withTimeout(getMuaazImages(), 1500, 'sitemap founder images').catch(() => []);
  const muaazPageImgs = [...founderPhotoUrls(absUrl('/')), ...FOUNDER.photos, ...(Array.isArray(muaazImgs) ? muaazImgs.map((i) => i.url) : [])]
    .map(absoluteImage).filter(Boolean).slice(0, 20);
  const fixedWithImgs = muaazPageImgs.length
    ? fixed.map((f) => (f.url === absUrl('/muaaz-iqbal') ? { ...f, images: muaazPageImgs } : f))
    : fixed;

  return [
    ...fixedWithImgs,
    ...SURAHS.map((x) => ({ url: absUrl(`/quran/${slugOfSurah(x.n)}`), lastModified: now, changeFrequency: 'yearly', priority: 0.5 })),
    ...TOOLS.map((t) => ({ url: absUrl(`/tools/${t.slug}`), lastModified: now, changeFrequency: 'monthly', priority: 0.8 })),
  ];
}

// PRODUCTS: live catalog with photos. Isolated and time-bounded.
async function productsSitemap() {
  const now = new Date();
  let products = [], cats = [];
  try {
    [products, cats] = await Promise.all([
      withTimeout(getProducts(), 8000, 'sitemap live products'),
      withTimeout(getCategories(), 8000, 'sitemap categories'),
    ]);
  } catch { /* Firebase unavailable: still serve an empty but valid sitemap */ }
  return [
    ...cats.map((c) => ({ url: absUrl(`/category/${c.slug}`), lastModified: now, changeFrequency: 'weekly', priority: 0.8 })),
    ...(Array.isArray(products) ? products : [])
      .filter((p) => (p.images || [])[0])
      .map((p) => ({
        url: absUrl(`/product/${p.slug}`),
        lastModified: safeDate(p.updatedAt || p.createdAt, now),
        changeFrequency: 'weekly',
        priority: 0.9,
        images: (p.images || []).slice(0, 3).map(absoluteImage).filter(Boolean),
      })),
  ];
}

// SONGS: local artist profiles + live mirror song/artist pages, bounded so a slow mirror cannot
// delay the index or the blog. Always includes the local artist profiles even when offline.
async function songsSitemap() {
  const now = new Date();
  let songs = [], artists = [];
  try {
    const data = await withTimeout(getSongsForSitemap(900), 6000, 'sitemap songs');
    songs = Array.isArray(data?.songs) ? data.songs : [];
    artists = Array.isArray(data?.artists) ? data.artists : [];
  } catch { /* mirror unavailable: local artist profiles still produce a valid sitemap */ }
  const artistSlugs = new Map();
  for (const a of ARTIST_PROFILES) if (a.slug) artistSlugs.set(a.slug, a);
  for (const a of artists) if (a.slug && !artistSlugs.has(a.slug)) artistSlugs.set(a.slug, a);
  const songSlugs = [...new Set(songs.map((s) => s.slug).filter(Boolean))].slice(0, 2000);
  return [
    ...[...artistSlugs.keys()].sort().map((slug) => ({ url: absUrl(`/songs/artist/${slug}`), lastModified: now, changeFrequency: 'monthly', priority: 0.6 })),
    ...songSlugs.map((slug) => ({ url: absUrl(`/songs/${slug}`), lastModified: now, changeFrequency: 'weekly', priority: 0.6 })),
  ];
}

// ARCHIVE: older product cards (a sitemap file may hold 50,000 addresses).
async function archiveSitemap() {
  const now = new Date();
  let archived = [];
  try {
    const cards = await withTimeout(allCards(), 10000, 'sitemap archive');
    archived = cards.archived || [];
  } catch { /* archive files unavailable: serve an empty but valid sitemap */ }
  return archived.slice(0, 38000).map((c) => ({
    url: absUrl(`/product/${c.slug}`),
    lastModified: safeDate(c.createdAt, now),
    changeFrequency: 'monthly',
    priority: 0.6,
  }));
}

export default async function sitemap({ id } = {}) {
  switch (id) {
    case 'blog': return blogSitemap();
    case 'core': return coreSitemap();
    case 'songs': return songsSitemap();
    case 'products': return productsSitemap();
    case 'archive': return archiveSitemap();
    default: return blogSitemap();
  }
}
