import { SITE, absUrl } from './config.js';
import { PAY_METHODS } from './payments.js';
import { merchantReturnPolicyJsonLd } from './productSchema.js';

// One helper so every page gets a canonical URL, Open Graph and Twitter tags the same way.
// Google, Facebook, X and WhatsApp all ignore - or mis-resolve - a RELATIVE canonical, og:image
// or og:url. They need the whole address. Some callers already pass an absolute one, so only
// the relative ones are prefixed (that also keeps the tests and the offline build working).
const full = (u, fallback = '/') => {
  const v = String(u == null || u === '' ? fallback : u).trim();
  if (!v) return absUrl(fallback);
  return /^https?:\/\//i.test(v) ? v : absUrl(v);
};

export function pageMeta({ title, description, path = '/', image = '/img/hero-banner.jpg', noindex = false, type = 'website', other = undefined }) {
  const abs = title && typeof title === 'object';
  const ogTitle = abs ? title.absolute : title ? `${title} | Mizanora` : undefined;
  const url = full(path, '/');
  const img = full(image, '/img/hero-banner.jpg');
  return {
    title,
    description,
    alternates: { canonical: url },
    other,
    robots: noindex ? { index: false, follow: false } : undefined,
    openGraph: {
      type, title: ogTitle, description, url, siteName: 'Mizanora', locale: 'en_PK',
      images: [{ url: img }],
    },
    twitter: { card: 'summary_large_image', title: ogTitle, description, images: [img] },
  };
}

// The founder is part of the organisation data, so Google can connect the store with the person who built it.
export const founderJsonLd = () => ({
  '@type': 'Person',
  name: 'Muaaz Iqbal',
  jobTitle: 'Founder & Developer',
  worksFor: { '@id': absUrl('/#org') },
  url: absUrl('/muaaz-iqbal'),
  mainEntityOfPage: absUrl('/muaaz-iqbal'),
  alternateName: ['Muaaz Iqbal Kasur', 'Muaaz Iqbal Mizanora', 'Muaz Iqbal'],
  description: 'Muaaz Iqbal is a developer, AI-native builder and entrepreneur from Kasur, Punjab, Pakistan, founder of Mizanora and the HijriAnchor app.',
  sameAs: ['https://www.youtube.com/@MuaazIqbalofficial', 'https://x.com/MizanoraApps', 'https://www.instagram.com/mizanora', 'https://www.instagram.com/mezanora.market'],
  knowsAbout: ['Next.js', 'React', 'Artificial intelligence', 'E-commerce', 'Islamic calendar apps', 'Web development'],
  address: { '@type': 'PostalAddress', addressLocality: 'Kasur', addressRegion: 'Punjab', addressCountry: 'PK' },
});

export const orgJsonLd = () => ({
  '@context': 'https://schema.org',
  '@type': 'OnlineStore',
  '@id': absUrl('/#org'),
  name: SITE.name,
  url: absUrl('/'),
  logo: absUrl('/icons/icon-512.png'),
  image: absUrl('/img/hero-banner.jpg'),
  description: SITE.description,
  telephone: `+${SITE.whatsapp}`,
  email: SITE.email,
  address: { '@type': 'PostalAddress', addressLocality: 'Kasur', addressRegion: 'Punjab', addressCountry: 'PK' },
  areaServed: 'PK',
  currenciesAccepted: 'PKR',
  paymentAccepted: PAY_METHODS.map((m) => m.label).join(', '),
  sameAs: SITE.social.filter((s) => s.url).map((s) => s.url),
  // v67: store-wide 7-day return window (matches /returns) so Google has an Organization-level policy too.
  hasMerchantReturnPolicy: merchantReturnPolicyJsonLd(),
  contactPoint: { '@type': 'ContactPoint', contactType: 'customer service', telephone: `+${SITE.whatsapp}`, availableLanguage: ['en', 'ur'] },
  founder: founderJsonLd(),
  numberOfEmployees: { '@type': 'QuantitativeValue', minValue: 1 },
  knowsAbout: ['online shopping Pakistan', 'cash on delivery', 'Urdu voice assistant', 'worker commission programme'],
});

export const websiteJsonLd = () => ({
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  '@id': absUrl('/#website'),
  name: SITE.name,
  url: absUrl('/'),
  inLanguage: 'en-PK',
  publisher: { '@id': absUrl('/#org') },
  potentialAction: { '@type': 'SearchAction', target: `${absUrl('/search')}?q={search_term_string}`, 'query-input': 'required name=search_term_string' },
});

export const breadcrumbJsonLd = (crumbs) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: crumbs.map(([path, name], i) => ({ '@type': 'ListItem', position: i + 1, name, item: absUrl(path) })),
});

export const faqJsonLd = (items) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: items.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
});
