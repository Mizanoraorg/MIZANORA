import { absUrl } from '@/lib/config';

export default function robots() {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/admin', '/api/', '/checkout', '/thank-you', '/cart', '/offline'] }],
    // v65: split sitemap index — blog first so Google discovers every guide promptly,
    // even while the large product/archive sitemaps are being fetched.
    sitemap: [
      absUrl('/sitemap/blog.xml'),
      absUrl('/sitemap.xml'),
    ],
  };
}
