import { absUrl } from '@/lib/config';
import { SITEMAP_IDS } from '@/lib/sitemapIds';
import { pageMeta, breadcrumbJsonLd } from '@/lib/seo';
import { PageHead, Prose } from '@/components/Prose';
import JsonLd from '@/components/JsonLd';

// v66: live, accurate human-readable guide at /sitemaps (replaces the old movie-era SITEMAPS.md claims).
// Static, zero reads.
export const metadata = pageMeta({
  title: 'Mizanora Sitemaps & RSS Feeds',
  description: 'All Mizanora XML sitemaps and RSS feeds in one place, with Google Search Console submission instructions.',
  path: '/sitemap-guide',
});

const DESCRIPTIONS = {
  blog: 'All shopping guides, blog hubs, topics and authors — pure local content, first in the index.',
  core: 'Home, shop pages, tools, 114 Quran surahs and founder images.',
  songs: 'Song and artist pages, including local artist profiles.',
  products: 'Live catalog products with photos and category hubs.',
  archive: 'Older archived product cards (bounded well under Google’s 50,000-URL limit).',
};

export default function SitemapsGuide() {
  return (
    <>
      <JsonLd data={[breadcrumbJsonLd([['/', 'Home'], ['/sitemap-guide', 'Sitemap guide']])]} />
      <PageHead
        title="Sitemaps & feeds"
        intro="Every XML sitemap and RSS feed Mizanora publishes, in discovery order."
        crumbs={[['/', 'Home'], [null, 'Sitemap guide']]}
      />
      <Prose>
        <h2>Submit to Google Search Console</h2>
        <p>Add <code>https://mizanora.vercel.app</code> as a URL-prefix property and submit this one index:</p>
        <p><a href={absUrl('/sitemap.xml')} target="_blank" rel="noopener noreferrer">{absUrl('/sitemap.xml')}</a></p>
        <p>Google reads the index and discovers every child below. For faster blog discovery you can also submit <a href={absUrl('/sitemap/blog.xml')} target="_blank" rel="noopener noreferrer">/sitemap/blog.xml</a> directly, plus the blog RSS feed <a href={absUrl('/blog/feed.xml')} target="_blank" rel="noopener noreferrer">/blog/feed.xml</a>.</p>
        <h2>All sitemap files</h2>
        <ul>
          <li><a href={absUrl('/sitemap.xml')} target="_blank" rel="noopener noreferrer">/sitemap.xml</a> — sitemap index (lists all children, blog first)</li>
          {SITEMAP_IDS.map((id) => (
            <li key={id}>
              <a href={absUrl(`/sitemap/${id}.xml`)} target="_blank" rel="noopener noreferrer">/sitemap/{id}.xml</a> — {DESCRIPTIONS[id]}
            </li>
          ))}
          <li><a href={absUrl('/robots.txt')} target="_blank" rel="noopener noreferrer">/robots.txt</a> — crawl rules + sitemap declarations</li>
        </ul>
        <h2>RSS feeds</h2>
        <ul>
          <li><a href={absUrl('/blog/feed.xml')} target="_blank" rel="noopener noreferrer">/blog/feed.xml</a> — all blog guides</li>
          <li><a href={absUrl('/news/feed.xml')} target="_blank" rel="noopener noreferrer">/news/feed.xml</a> — market news</li>
        </ul>
        <h2>Limits &amp; freshness</h2>
        <p>Every file stays well inside Google’s limit of 50,000 URLs and 50 MB, uses absolute HTTPS URLs, and carries a valid <code>&lt;lastmod&gt;</code>. XML files revalidate daily; the blog, core and sitemap index are static at the edge, so they fetch in milliseconds with no database wait.</p>
      </Prose>
    </>
  );
}
