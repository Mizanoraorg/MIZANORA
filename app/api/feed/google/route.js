import { getProducts } from '@/lib/products';
import { allCards } from '@/lib/catalogQuery';
import { SITE, absUrl, shippingFor } from '@/lib/config';
import { feedPage, feedHeaders, feedNote } from '@/lib/feedSplit';
import { productSchemaSku, productSchemaMpn, productSchemaName, productSchemaDescription } from '@/lib/productSchema';

// v61: the Google Merchant feed — a day is plenty and keeps ISR writes tiny (see lib/cachePolicy.js).
export const revalidate = 86400;

// Needs: a photo and a price (Google rejects products without them). Sold-out products stay in the feed as out_of_stock.
// ?skipped=1 lists the products that were left out and why, so nothing disappears silently.

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const money = (n) => `${Number(n).toFixed(2)} PKR`;

// Google product category (Google's own taxonomy) from the product name first, then its shop category.
const GCAT = [
  [/watch/i, 'Apparel & Accessories > Jewelry > Watches'],
  [/bag|handbag|clutch|purse/i, 'Apparel & Accessories > Handbags, Wallets & Cases > Handbags'],
  [/shoe|boot|heel|slipper|sandal|sneaker|footwear/i, 'Apparel & Accessories > Shoes'],
  [/suit|dress|kurta|kurti|jacket|shirt|trouser|fashion|abaya|scarf/i, 'Apparel & Accessories > Clothing'],
  [/toy|kid|car for kids/i, 'Toys & Games'],
  [/mobile|phone|charger|earbud|cable/i, 'Electronics > Electronics Accessories'],
  [/electronic|gadget|speaker|headphone/i, 'Electronics'],
  [/home|kitchen|tool|screwdriver/i, 'Home & Garden'],
  [/beauty|care|perfume/i, 'Health & Beauty'],
  [/sport|outdoor|binocular|tactical/i, 'Sporting Goods'],
  [/grocery|food|honey|spice/i, 'Food, Beverages & Tobacco'],
  [/auto|car|bike/i, 'Vehicles & Parts'],
];
const gcat = (p) => { const t = `${p.name} ${(p.categories || []).join(' ')}`; return (GCAT.find(([re]) => re.test(t)) || [null, ''])[1]; };
const wearable = (g) => /Apparel/.test(g);
const gender = (p) => (/\b(women|woman|ladies|girls?)\b|women's|womens/i.test(p.name) ? 'female' : /\b(men|man|boys?)\b|men's|mens/i.test(p.name) ? 'male' : 'unisex');

// Product feed for Google Merchant Center (free listings in Google Search, Shopping tab and Images).
// Merchant Center > Products > Feeds > add a "scheduled fetch" feed and use  https://YOUR-DOMAIN/api/feed/google
export async function GET(req) {
  const sp = new URL(req.url).searchParams;
  let products = await getProducts();
  // Archived products: the feed uses their slim card (name, price, main photo, category, options). Add ?live=1 for live products only.
  if (!sp.get('live')) { try { products = [...products, ...(await allCards()).archived.map((c) => ({ ...c, videos: [], description: c.description || c.name }))]; } catch { /* no archive */ } }
  if (sp.get('skipped')) {
    const out = products.filter((p) => !p.images[0] || !(p.price > 0)).map((p) => ({ slug: p.slug, name: p.name, why: !p.images[0] ? 'no photo' : 'no price' }));
    return Response.json({ total: products.length, inFeed: products.length - out.length, skipped: out });
  }
  // v32: split into numbered parts (a 16 MB file is refused by the platform, and
  // then Merchant Center gets nothing at all).
  // 2000 items keep one part around 3 MB: comfortably below the platform's ~4.5 MB
  // response limit even after a future price/shipping field is added.
  const pg = feedPage(products.filter((p) => p.images[0] && p.price > 0), { page: sp.get('part') || sp.get('page'), size: sp.get('size') || 2000 });
  const items = pg.items.map((p) => {
    const gid = productSchemaSku(p.slug);
    const title = productSchemaName(p.name);
    return `
    <item>
      <g:id>${esc(gid)}</g:id>
      <g:title>${esc(title)}</g:title>
      <g:description>${esc(productSchemaDescription(p.description, title).slice(0, 5000))}</g:description>
      <g:link>${esc(absUrl(`/product/${p.slug}`))}</g:link>
      <g:image_link>${esc(p.images[0])}</g:image_link>${p.images.slice(1, 5).map((u) => `
      <g:additional_image_link>${esc(u)}</g:additional_image_link>`).join('')}
      <g:availability>${p.inStock ? 'in_stock' : 'out_of_stock'}</g:availability>
      <g:condition>new</g:condition>
      <g:price>${money(p.comparePrice > p.price ? p.comparePrice : p.price)}</g:price>${p.comparePrice > p.price ? `
      <g:sale_price>${money(p.price)}</g:sale_price>${p.saleEndsAtMs ? `
      <g:sale_price_effective_date>${new Date().toISOString().slice(0, 19)}+00:00/${new Date(p.saleEndsAtMs).toISOString().slice(0, 19)}+00:00</g:sale_price_effective_date>` : ''}` : ''}
      <g:brand>${esc(SITE.name)}</g:brand>
      <g:identifier_exists>no</g:identifier_exists>
      <g:mpn>${esc(productSchemaMpn(p.slug))}</g:mpn>
      <g:adult>no</g:adult>
      <g:custom_label_0>${esc(p.category || 'General')}</g:custom_label_0>
      <g:custom_label_1>${p.price <= 500 ? 'under-500' : p.price <= 1000 ? 'under-1000' : p.price <= 2000 ? 'under-2000' : p.price <= 5000 ? 'under-5000' : 'premium'}</g:custom_label_1>
      <g:custom_label_2>${p.comparePrice > p.price ? 'on-sale' : 'regular'}</g:custom_label_2>${gcat(p) ? `
      <g:google_product_category>${esc(gcat(p))}</g:google_product_category>` : ''}${wearable(gcat(p)) ? `
      <g:gender>${gender(p)}</g:gender>
      <g:age_group>${/kid|child|baby/i.test(p.name) ? 'kids' : 'adult'}</g:age_group>` : ''}${(p.options.find((o) => /size/i.test(o.name)) || { values: [] }).values[0] && wearable(gcat(p)) ? `
      <g:size>${esc(p.options.find((o) => /size/i.test(o.name)).values[0])}</g:size>` : ''}
      <g:item_group_id>${esc(gid)}</g:item_group_id>${p.category ? `
      <g:product_type>${esc(p.category)}</g:product_type>` : ''}${(p.options.find((o) => /colou?r/i.test(o.name)) || { values: [] }).values[0] ? `
      <g:color>${esc(p.options.find((o) => /colou?r/i.test(o.name)).values.slice(0, 3).join('/'))}</g:color>` : ''}
      <g:shipping>
        <g:country>PK</g:country>
        <g:service>Standard</g:service>
        <g:price>${money(shippingFor(p.price))}</g:price>
      </g:shipping>
    </item>`;
  }).join('');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
${feedNote(pg, '/api/feed/google')}
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>${esc(SITE.name)}</title>
    <link>${esc(absUrl('/'))}</link>
    <description>${esc(SITE.description)}</description>${items}
  </channel>
</rss>`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, s-maxage=600', ...feedHeaders(pg, '/api/feed/google') } });
}
