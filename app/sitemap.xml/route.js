import { absUrl } from '@/lib/config';

// v65: real sitemap INDEX at /sitemap.xml.
// Next.js `generateSitemaps()` in app/sitemap.js emits /sitemap/blog.xml, core.xml, products.xml
// and archive.xml, but does NOT emit /sitemap.xml itself. Without this index, robots.txt and
// Google Search Console pointing at /sitemap.xml got a 404 — so no child sitemap was discovered.
export const revalidate = 86400;
export const dynamic = 'force-static';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const now = () => new Date().toISOString();

export async function GET() {
  const children = ['blog', 'core', 'products', 'archive'];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`
    + children.map((id) => `  <sitemap>\n    <loc>${esc(absUrl(`/sitemap/${id}.xml`))}</loc>\n    <lastmod>${now()}</lastmod>\n  </sitemap>\n`).join('')
    + '</sitemapindex>\n';
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800' } });
}
