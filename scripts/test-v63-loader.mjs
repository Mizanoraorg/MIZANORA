// Offline v63 integration tests: NextResponse, admin auth, and Firebase Admin are in-memory stubs.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const mocks = {
  'next/server': `export class NextResponse extends Response {
    static json(body, { status = 200, headers = {} } = {}) {
      return new NextResponse(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
    }
  }`,
  '@/lib/adminAuth': `export const verifyAdmin = async (req) => req.headers.get('authorization') === 'Bearer owner'
    ? { ok: true, uid: 'owner' } : { ok: false, status: 401, error: 'Please sign in.' };`,
  'mock-firebase-admin': `
    export const adminReady = () => true;
    export const rtdbUrl = () => globalThis.__v63?.url || 'https://db.example';
    export const rtdbUrlDiagnostics = () => ({ configured: rtdbUrl(), active: rtdbUrl(), switched: false, discovered: false });
    export const ensureRtdbUrl = async () => rtdbUrl();
    export const adminApp = () => ({});
    export const adminRtdb = () => globalThis.__v63.db;
    export const adminDb = () => globalThis.__v63.dbFirestore;
    export const adminTimed = (fn, ms, label) => {
      const p = Promise.resolve().then(fn);
      p.catch(() => {});
      return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error(label + ' timed out'), { name: 'OpTimeout' })), ms))]);
    };
  `,
};
export async function resolve(specifier, context, nextResolve) {
  const src = mocks[specifier]
    || (specifier === '@/lib/firebase-admin' ? mocks['mock-firebase-admin'] : null)
    || ((specifier === './firebase-admin.js' || specifier === './firebase-admin') && context.parentURL?.includes('/lib/') ? mocks['mock-firebase-admin'] : null);
  if (src) return { url: `data:text/javascript,${encodeURIComponent(src)}`, shortCircuit: true };
  if (specifier.startsWith('@/')) return { url: pathToFileURL(path.join(root, `${specifier.slice(2)}.js`)).href, shortCircuit: true };
  if ((specifier.startsWith('./') || specifier.startsWith('../')) && !/\.[cm]?js$/.test(specifier) && context.parentURL) {
    return { url: new URL(`${specifier}.js`, context.parentURL).href, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
