#!/usr/bin/env node
// v67: Google Product snippets / Merchant listings structured-data validity.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  productSchemaName, productSchemaSku, productSchemaMpn, productSchemaDescription,
  merchantReturnPolicyJsonLd, productJsonLd, SCHEMA_NAME_MAX, SCHEMA_SKU_MAX,
} from '../lib/productSchema.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

// 1. Return policy carries every field Google requires.
const ret = merchantReturnPolicyJsonLd();
assert.equal(ret.applicableCountry, 'PK');
assert.equal(ret.returnPolicyCategory, 'https://schema.org/MerchantReturnFiniteReturnWindow');
assert.equal(ret.merchantReturnDays, 7);
assert.match(ret.merchantReturnLink, /\/returns$/);
assert.match(read('app/returns/page.js'), /7 days of delivery/, 'visible /returns page matches the 7-day markup');

// 2. Clipping rules.
assert.equal(productSchemaName('Short name'), 'Short name');
const longName = 'DOG Mechanical RC Stunt Car – 8 Tire Deformation, 360° Rotation, 2.4GHz Wireless Remote Control, Drift & Stunt Flip, LED Lights, Tail Spray '.repeat(3);
assert.ok(productSchemaName(longName).length <= SCHEMA_NAME_MAX, 'name <= 150');
assert.ok(!/\s$/.test(productSchemaName(longName)), 'no trailing spaces');
assert.equal(productSchemaDescription('x'.repeat(9000)).length, 5000);
assert.equal(productSchemaMpn('s'.repeat(200)).length, 70);

// 3. Every real catalog slug/name in data/catalog/cards-*.json is valid and collision-free.
const dir = new URL('../data/catalog/', import.meta.url);
let names = 0, slugs = 0, shortened = 0;
const seen = new Map();
for (const f of readdirSync(dir)) {
  if (!f.startsWith('cards-') || !f.endsWith('.json')) continue;
  const cards = JSON.parse(readFileSync(join(dir.pathname, f), 'utf8'));
  for (const c of (Array.isArray(cards) ? cards : [])) {
    if (c.n) { names++; assert.ok(productSchemaName(c.n).length <= SCHEMA_NAME_MAX); }
    if (!c.id) continue;
    slugs++;
    const sku = productSchemaSku(c.id);
    assert.ok(sku.length <= SCHEMA_SKU_MAX, `sku <= 50: ${sku}`);
    assert.equal(sku, productSchemaSku(c.id), 'sku shortening is stable');
    if (sku !== c.id) shortened++;
    const prev = seen.get(sku);
    assert.ok(!prev || prev === c.id, `no SKU collision between ${prev} and ${c.id}`);
    seen.set(sku, c.id);
  }
}
assert.ok(slugs > 10000 && shortened > 9000, `expected full archive pool, got ${slugs}/${shortened}`);

// 4. Product JSON-LD: valid fields, truthful reviews only.
const base = {
  slug: 'set-of-3-premium-wall-art-photo-tiles-home-decor-accessory-designed-for-interior-styling-a-10',
  name: longName,
  price: 1999, comparePrice: 2999, inStock: true,
  images: ['https://example.com/a.jpg'], categories: ['Home'], options: [], specs: [],
};
const bare = productJsonLd(base);
assert.ok(bare.name.length <= SCHEMA_NAME_MAX);
assert.ok(bare.sku.length <= SCHEMA_SKU_MAX);
assert.equal(bare.offers.hasMerchantReturnPolicy.returnPolicyCategory, ret.returnPolicyCategory);
assert.equal(bare.aggregateRating, undefined, 'never fabricate aggregateRating');
assert.equal(bare.review, undefined, 'never fabricate reviews');

const withReviews = productJsonLd(base, {
  reviews: [{ name: 'Ayesha', rating: 5, text: 'Great quality and fast delivery.', createdAtMs: 1790000000000 }],
});
assert.equal(withReviews.aggregateRating.ratingValue, '5.0');
assert.equal(withReviews.aggregateRating.ratingCount, 1);
assert.equal(withReviews.aggregateRating.reviewCount, 1);
assert.equal(withReviews.aggregateRating.bestRating, 5);
assert.equal(withReviews.aggregateRating.worstRating, 1);
assert.equal(withReviews.review[0].itemReviewed['@id'], withReviews['@id']);
assert.match(withReviews.review[0].datePublished, /^\d{4}-\d{2}-\d{2}/);

// 5. Wiring.
assert.match(read('app/product/[slug]/page.js'), /productJsonLd\(p, \{ reviews, videos \}\)/);
assert.match(read('app/api/feed/google/route.js'), /productSchemaSku\(p\.slug\)/);
assert.match(read('app/api/feed/google/route.js'), /productSchemaName\(p\.name\)/);
assert.match(read('lib/seo.js'), /hasMerchantReturnPolicy: merchantReturnPolicyJsonLd\(\)/);

console.log(`v67 OK: ${names} names + ${slugs} slugs (${shortened} shortened) all within Google limits, zero SKU collisions, returnPolicyCategory + honest reviews valid.`);
