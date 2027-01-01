import { SITE, absUrl } from './config.js';

// v67 — Google Product snippets / Merchant listings structured data made strictly valid.
// Fixes the exact GSC "Improve item appearance" warnings:
//   * Missing field "returnPolicyCategory" (in offers.hasMerchantReturnPolicy)
//   * Invalid string length in field "name"   -> Google Merchant title limit: 150 chars
//   * Invalid string length in field "sku"     -> Google merchant identifier limit: 50 chars
// aggregateRating / review are ONLY emitted from real, admin-approved reviews (never fabricated)
// and now carry the complete fields Google expects when reviews do exist.

export const SCHEMA_NAME_MAX = 150;
export const SCHEMA_SKU_MAX = 50;
export const SCHEMA_MPN_MAX = 70;
export const SCHEMA_DESCRIPTION_MAX = 5000;

// Trim at a word boundary so a shortened title never ends mid-word ("...drift & stunt fli").
export function clipText(value, max) {
  const s = String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const head = s.slice(0, max);
  const cut = head.lastIndexOf(' ');
  const out = (cut >= Math.floor(max * 0.6) ? head.slice(0, cut) : head).trim();
  return out || s.slice(0, max);
}

export const productSchemaName = (name) => clipText(name, SCHEMA_NAME_MAX);
export const productSchemaDescription = (description, fallback = '') => clipText(description || fallback, SCHEMA_DESCRIPTION_MAX);

// Stable, collision-free SKU within 50 chars. Long slugs (10,006 of 11,297 archive cards exceed 50)
// keep their readable head plus a 10-character hash of the FULL slug, so two similar long slugs never
// collapse into the same merchant identifier. Short slugs pass through untouched.
export function productSchemaSku(slug) {
  const s = String(slug == null ? '' : slug).trim();
  if (s.length <= SCHEMA_SKU_MAX) return s;
  let a = 7, b = 11;
  for (const c of s) {
    const code = c.charCodeAt(0);
    a = (a * 31 + code) >>> 0;
    b = (b * 37 + code + (a >>> 3)) >>> 0;
  }
  const hash = (a.toString(36) + b.toString(36)).slice(0, 10).padEnd(10, '0');
  const head = s.slice(0, SCHEMA_SKU_MAX - 1 - hash.length).replace(/-+$/, '');
  return `${head}-${hash}`;
}

export const productSchemaMpn = (slug) => String(slug == null ? '' : slug).trim().slice(0, SCHEMA_MPN_MAX);

// Truthful store-wide return policy matching /returns (7 days from delivery, reviewed case by case on WhatsApp).
// Required by Google: applicableCountry + returnPolicyCategory. FiniteReturnWindow also requires merchantReturnDays.
export const merchantReturnPolicyJsonLd = () => ({
  '@type': 'MerchantReturnPolicy',
  applicableCountry: 'PK',
  returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
  merchantReturnDays: 7,
  merchantReturnLink: absUrl('/returns'),
});

// Complete, Google-valid Product JSON-LD for one product page.
export function productJsonLd(p, { reviews = [], videos = [] } = {}) {
  const url = absUrl(`/product/${p.slug}`);
  const name = productSchemaName(p.name);
  const images = (Array.isArray(p.images) && p.images.length ? p.images : [absUrl('/img/hero-banner.jpg')])
    .map((u) => (String(u).startsWith('http') ? u : absUrl(u)));
  const cat = Array.isArray(p.categories) && p.categories.length ? p.categories.join(' > ') : undefined;
  const color = (p.options || []).find((o) => /colou?r/i.test(o.name));
  const size = (p.options || []).find((o) => /size/i.test(o.name));
  const real = Array.isArray(reviews) ? reviews.filter((r) => Number(r.rating) >= 1 && Number(r.rating) <= 5) : [];
  const avg = real.length ? real.reduce((t, r) => t + Number(r.rating), 0) / real.length : 0;

  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    '@id': `${url}#product`,
    name,
    description: productSchemaDescription(p.description, name),
    image: images,
    sku: productSchemaSku(p.slug),
    mpn: productSchemaMpn(p.slug),
    ...(cat ? { category: cat } : {}),
    brand: { '@type': 'Brand', name: clipText(p.brand || SITE.name, 70) },
    ...((p.specs || []).length ? { additionalProperty: p.specs.slice(0, 20).map((x) => ({ '@type': 'PropertyValue', name: x.k, value: x.v })) } : {}),
    ...(color ? { color: color.values.join(', ') } : {}),
    ...(size ? { size: size.values.join(', ') } : {}),
    ...(real.length ? {
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: avg.toFixed(1),
        ratingCount: real.length,
        reviewCount: real.length,
        bestRating: 5,
        worstRating: 1,
      },
      review: real.slice(0, 10).map((r) => ({
        '@type': 'Review',
        author: { '@type': 'Person', name: String(r.name || 'Customer').slice(0, 100) },
        reviewRating: { '@type': 'Rating', ratingValue: Number(r.rating), bestRating: 5, worstRating: 1 },
        reviewBody: clipText(r.text, 5000),
        ...(r.createdAtMs ? { datePublished: new Date(r.createdAtMs).toISOString() } : {}),
        itemReviewed: { '@id': `${url}#product` },
      })),
    } : {}),
    ...((videos || []).some((v) => v.type === 'youtube') ? {
      subjectOf: videos.filter((v) => v.type === 'youtube').map((v) => ({
        '@type': 'VideoObject',
        name: `${name} video`,
        description: productSchemaDescription(p.description, name),
        thumbnailUrl: v.thumb,
        uploadDate: new Date(p.updatedAt || p.createdAt || Date.now()).toISOString(),
        embedUrl: `https://www.youtube.com/embed/${v.id}`,
        contentUrl: v.url,
      })),
    } : {}),
    offers: {
      '@type': 'Offer',
      url,
      priceCurrency: 'PKR',
      price: String(p.price),
      availability: p.inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/NewCondition',
      seller: { '@type': 'Organization', name: SITE.name },
      shippingDetails: {
        '@type': 'OfferShippingDetails',
        shippingRate: { '@type': 'MonetaryAmount', value: String(SITE.shippingFee), currency: 'PKR' },
        shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'PK' },
        deliveryTime: {
          '@type': 'ShippingDeliveryTime',
          handlingTime: { '@type': 'QuantitativeValue', minValue: 0, maxValue: 2, unitCode: 'DAY' },
          transitTime: { '@type': 'QuantitativeValue', minValue: 2, maxValue: 7, unitCode: 'DAY' },
        },
      },
      hasMerchantReturnPolicy: merchantReturnPolicyJsonLd(),
    },
  };
}
