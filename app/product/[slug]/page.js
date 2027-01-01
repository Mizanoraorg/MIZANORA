import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Banknote, Headphones, ShieldCheck, Truck } from 'lucide-react';
import { SITE, absUrl } from '@/lib/config';
import { productJsonLd } from '@/lib/productSchema';
import { getProduct, getProducts } from '@/lib/products';
import { formatPKR, discountPct, slugify } from '@/lib/format';
import { pageMeta, breadcrumbJsonLd } from '@/lib/seo';
import Gallery from '@/components/Gallery';
import ProductActions from '@/components/ProductActions';
import PriceBlock from '@/components/PriceBlock';
import ProductCard from '@/components/ProductCard';
import TrackView from '@/components/TrackView';
import VideoEmbed from '@/components/VideoEmbed';
import ShareButtons from '@/components/ShareButtons';
import WishButton from '@/components/WishButton';
import { parseVideos } from '@/lib/video';
import { getReviews } from '@/lib/reviews';
import { summarize } from '@/lib/reviewStats';
import Stars from '@/components/Stars';
import ReviewForm from '@/components/ReviewForm';
import RecentlyViewed from '@/components/RecentlyViewed';
import JsonLd from '@/components/JsonLd';
// v61: products change when the admin edits them (on-demand refresh also runs) — value from lib/cachePolicy.js (ISR write budget; see the comment there).
export const revalidate = 86400; // 1 day — ISR write budget, see lib/cachePolicy.js

export const dynamicParams = true; // new products work immediately, without a redeploy

// v61: only the 12 newest products are prerendered. Every other product page is made the first time
// someone (or Google) opens it and is then kept (dynamicParams). WHY: each prerendered page is one ISR
// write at build time AND another every time it expires — 60 pages looked harmless but they were part
// of the 620K ISR writes (Hobby limit 200K) that paused the project on 2026-11-09.
// The full catalogue is still on the site: it is in /sitemap.xml and the archive.
export async function generateStaticParams() {
  const all = await getProducts();
  return all.slice(0, 12).map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const p = await getProduct(slug);
  if (!p) return { title: 'Product not found', robots: { index: false } };
  const desc = (p.description || `Buy ${p.name} online in Pakistan.`).replace(/\s+/g, ' ').slice(0, 155);
  return pageMeta({
    title: `Buy ${p.name} Online in Pakistan`,
    description: `${p.name} for ${formatPKR(p.price)}. ${desc} Cash on delivery across Pakistan.`.slice(0, 300),
    path: `/product/${p.slug}`,
    image: p.images[0] || '/img/hero-banner.jpg',
    type: 'website',
    other: {
      'product:price:amount': String(p.price), 'product:price:currency': 'PKR',
      'product:availability': p.inStock ? 'in stock' : 'out of stock', 'product:condition': 'new',
      'product:retailer_item_id': p.slug, ...(p.category ? { 'product:category': p.category } : {}),
    },
  });
}

export default async function ProductPage({ params }) {
  const { slug } = await params;
  const p = await getProduct(slug);
  if (!p) notFound();

  const all = await getProducts();
  const sameCat = all.filter((x) => x.slug !== p.slug && (x.categories || []).some((c) => (p.categories || []).includes(c)));
  const related = [...sameCat, ...all.filter((x) => x.slug !== p.slug && !sameCat.includes(x))].slice(0, 4);
  const off = discountPct(p.price, p.comparePrice);
  const url = absUrl(`/product/${p.slug}`);
  const videos = parseVideos(p.videos);
  const reviews = await getReviews(p.id);
  const avg = reviews.length ? reviews.reduce((t, r) => t + r.rating, 0) / reviews.length : 0;

  // v67: strict Google Product snippets / Merchant listings JSON-LD (valid name, sku, return policy).
  const productLd = productJsonLd(p, { reviews, videos });
  return (
    <>
      <div className="mx-auto max-w-7xl px-3 pt-6 sm:px-4">
        <nav aria-label="Breadcrumb" className="mb-4 text-xs text-faint">
          <Link href="/" className="hover:text-gold">Home</Link> / <Link href="/products" className="hover:text-gold">Products</Link> / {p.category && <><Link href={`/category/${slugify(p.category)}`} className="hover:text-gold">{p.category}</Link> / </>}{p.name}
        </nav>
        <div className="grid min-w-0 gap-8 lg:grid-cols-2">
          <Gallery images={p.images} videos={videos} name={p.name} slug={p.slug} />
          <div className="min-w-0">
            <div className="flex items-start justify-between gap-3"><h1 className="text-2xl font-extrabold leading-tight sm:text-4xl">{p.name}</h1><WishButton product={p} className="shrink-0" /></div>
            {p.categories.length > 0 && <p className="mt-2 flex flex-wrap gap-1.5">{p.categories.map((c) => <Link key={c} href={`/category/${slugify(c)}`} className="rounded-full bg-gold/10 px-3 py-1 text-xs font-semibold text-gold hover:bg-gold/20">{c}</Link>)}</p>}
            <PriceBlock id={p.id} price={p.price} comparePrice={p.comparePrice} />
            <p className="mt-1 text-sm text-dim">{SITE.shippingFee > 0 ? `Delivery ${formatPKR(SITE.shippingFee)}` : 'Free delivery'} · Cash on delivery</p>
            <ProductActions product={p} />
            <ShareButtons url={url} title={p.name} />
            <ul className="mt-6 grid gap-2.5 rounded-2xl border border-line bg-surface p-4 text-sm text-dim">
              <li className="flex items-center gap-2.5"><Banknote size={18} className="text-gold" /> Pay cash when the parcel arrives</li>
              <li className="flex items-center gap-2.5"><Truck size={18} className="text-gold" /> Delivery across Pakistan</li>
              <li className="flex items-center gap-2.5"><ShieldCheck size={18} className="text-gold" /> We confirm your order by phone or message before dispatch</li>
              <li className="flex items-center gap-2.5"><Headphones size={18} className="text-gold" /> <span>Questions? <Link href="/contact" className="text-gold underline underline-offset-4">WhatsApp support</Link> and <Link href="/returns" className="text-gold underline underline-offset-4">returns info</Link></span></li>
            </ul>
          </div>
        </div>

        {(p.brand || p.highlights.length > 0 || p.boxContents || p.careInstructions || p.warranty) && (
          <section className="mt-10 max-w-3xl" aria-labelledby="more-details">
            <h2 id="more-details" className="section-title mb-3">About this product</h2>
            <div className="card space-y-4 text-sm leading-7">
              {p.brand && <p><b>Brand:</b> {p.brand}</p>}
              {p.highlights.length > 0 && <div><h3 className="font-bold">Highlights</h3><ul className="list-disc pl-5 text-dim">{p.highlights.map((h, i) => <li key={i}>{h}</li>)}</ul></div>}
              {p.boxContents && <div><h3 className="font-bold">In the box</h3><p className="whitespace-pre-line text-dim">{p.boxContents}</p></div>}
              {p.careInstructions && <div><h3 className="font-bold">Care and usage</h3><p className="whitespace-pre-line text-dim">{p.careInstructions}</p></div>}
              {p.warranty && <div><h3 className="font-bold">Warranty</h3><p className="whitespace-pre-line text-dim">{p.warranty}</p></div>}
            </div>
          </section>
        )}

        {p.specs.length > 0 && (
          <section className="mt-10" aria-labelledby="specs">
            <h2 id="specs" className="section-title mb-3">Product details</h2>
            <dl className="overflow-hidden rounded-2xl border border-line bg-surface text-sm">
              {p.specs.map((x, n) => (
                <div key={x.k} className={`grid grid-cols-[2fr_3fr] gap-3 px-4 py-2.5 ${n % 2 ? 'bg-raised/60' : ''}`}><dt className="font-semibold text-dim">{x.k}</dt><dd className="min-w-0 break-words text-cream">{x.v}</dd></div>
              ))}
            </dl>
          </section>
        )}

        <section className="mt-12" aria-labelledby="rev">
          <h2 id="rev" className="section-title mb-3">Customer reviews</h2>
          {reviews.length > 0 ? (
            <div className="mb-4 flex flex-wrap items-center gap-5"><div className="flex items-center gap-3"><span className="text-4xl font-extrabold">{avg.toFixed(1)}</span><div><Stars value={avg} size={20} /><p className="text-sm text-dim">{reviews.length} review{reviews.length > 1 ? 's' : ''}</p></div></div>
              <div className="min-w-[10rem] flex-1 space-y-1" aria-label="Rating breakdown">{[5, 4, 3, 2, 1].map((n) => <div key={n} className="flex items-center gap-2 text-xs text-dim"><span className="w-3">{n}</span><span className="h-2 flex-1 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full bg-saffron" style={{ width: `${summarize(reviews).pct[n - 1]}%` }} /></span><span className="w-8 text-right">{summarize(reviews).pct[n - 1]}%</span></div>)}</div></div>
          ) : <p className="mb-4 text-dim">No reviews yet. Be the first to review this product.</p>}
          <ul className="mb-5 space-y-3">
            {reviews.map((r) => <li key={r.id} className="card !p-4"><div className="flex items-center justify-between gap-2"><b>{r.name}</b><Stars value={r.rating} /></div><p className="mt-1 text-sm text-dim">{r.text}</p>{r.createdAtMs > 0 && <p className="mt-1 text-[11px] text-dim/70">{new Date(r.createdAtMs).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Karachi' })}</p>}</li>)}
          </ul>
          <ReviewForm productId={p.id} productName={p.name} />
        </section>

        <RecentlyViewed current={p.id} />

        {videos.length > 0 && (
          <section className="mt-10" aria-labelledby="vid">
            <h2 id="vid" className="section-title mb-3">Watch the video</h2>
            <VideoEmbed videos={videos} title={p.name} />
          </section>
        )}

        {p.description && (
          <section className="mt-10 max-w-3xl" aria-labelledby="desc">
            <h2 id="desc" className="section-title mb-3">Product details</h2>
            <div className="space-y-3 whitespace-pre-line leading-8 text-[#33423A]">{p.description}</div>
          </section>
        )}

        {related.length > 0 && (
          <section className="mt-12" aria-labelledby="rel">
            <h2 id="rel" className="section-title mb-5">You may also like</h2>
            <div className="grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-4">{related.map((r) => <ProductCard key={r.id} p={r} />)}</div>
          </section>
        )}
        <p className="mt-10 text-sm text-dim">
          Not sure about the size? Read our <Link href="/blog/tactical-boots-buying-guide" className="text-gold underline underline-offset-4">tactical boots buying guide</Link>.
        </p>
      </div>
      <TrackView product={p} />
      <JsonLd data={[productLd, breadcrumbJsonLd([['/', 'Home'], ['/products', 'Products'], [`/product/${p.slug}`, p.name]])]} />
    </>
  );
}
