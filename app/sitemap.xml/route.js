import { absUrl } from '@/lib/config';
import { SITEMAP_IDS } from '@/lib/sitemapIds';

// v65/v66: real sitemap INDEX at /sitemap.xml.
// Next.js `generateSitemaps()` in app/sitemap.js emits /sitemap/<id>.xml for each SITEMAP_IDS entry,
// but does NOT emit /sitemap.xml itself. Importing the shared ID list keeps the index and children
// permanently in sync.
export const revalidate = 86400;
export const dynamic = 'force-static';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const now = () => new Date().toISOString();

export async function GET() {
  const children = SITEMAP_IDS;
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`
    + children.map((id) => `  <sitemap>\n    <loc>${esc(absUrl(`/sitemap/${id}.xml`))}</loc>\n    <lastmod>${now()}</lastmod>\n  </sitemap>\n`).join('')
    + '</sitemapindex>\n';
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800' } });
}
