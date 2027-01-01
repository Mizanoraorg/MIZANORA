// Offline v65 sitemap tests: resolve "@/..." to repo root and make network-dependent
// imports fail/hang on purpose, so we prove the blog sitemap never depends on them.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const mocks = {
  '@/lib/products': `export const getProducts = () => Promise.reject(new Error('Firestore offline'));
    export const getCategories = () => Promise.reject(new Error('Firestore offline'));`,
  '@/lib/catalogQuery': `export const allCards = () => Promise.reject(new Error('Archive offline'));`,
  '@/lib/imagesServer': `export const getMuaazImages = () => new Promise(() => {});`, // never settles
  '@/lib/songsServer': `export const getSongsForSitemap = () => Promise.reject(new Error('Songs mirror offline'));`,
  '@/lib/config': `export const SITE = { url: 'https://mizanora.vercel.app', name: 'Mizanora', description: 'Shop', whatsapp: '923062015326', email: 'hello@example.com', social: [] };
    export const absUrl = (p) => 'https://mizanora.vercel.app' + (String(p || '/').startsWith('/') ? p : '/' + p);`,
};

export async function resolve(specifier, context, nextResolve) {
  if (mocks[specifier]) return { url: `data:text/javascript,${encodeURIComponent(mocks[specifier])}`, shortCircuit: true };
  if (specifier.startsWith('@/')) return { url: pathToFileURL(path.join(root, `${specifier.slice(2)}.js`)).href, shortCircuit: true };
  if ((specifier.startsWith('./') || specifier.startsWith('../')) && !/\.[cm]?js$/.test(specifier) && context.parentURL) {
    return { url: new URL(`${specifier}.js`, context.parentURL).href, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
