// Offline usage-saver tests: in-memory RTDB stub that counts every network call.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const state = globalThis.__usageTest || (globalThis.__usageTest = { updates: [], reads: [], sets: [] });
const db = {
  ref(p = '') {
    const chain = {
      orderByKey() { return chain; },
      startAt() { return chain; },
      endAt() { return chain; },
      endBefore() { return chain; },
      limitToFirst() { return chain; },
      limitToLast() { return chain; },
      async get() { state.reads.push(p); return { val: () => state.data?.[p] || null, forEach() {} }; },
      async once() { return chain.get(); },
      async set(v) { state.sets.push([p, v]); },
      async remove() { state.sets.push([p, null]); },
      async update(v) { state.updates.push([p, v]); },
    };
    return chain;
  },
};
const mocks = {
  'next/server': `export class NextResponse extends Response {
    static json(body, { status = 200, headers = {} } = {}) {
      return new NextResponse(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
    }
    static next() { return new NextResponse(null, { status: 200 }); }
  }`,
  'mock-firebase-admin': `
    export const adminReady = () => true;
    export const rtdbUrl = () => 'https://private-db.example';
    export const ensureRtdbUrl = async () => 'https://private-db.example';
    export const adminRtdb = () => globalThis.__usageTest.db;
    export const adminDb = () => { throw new Error('Firestore unavailable in offline usage test'); };
    export const adminApp = () => ({});
    export const adminTimed = (fn) => Promise.resolve().then(fn);
  `,
};
state.db = db;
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
