import { getApps, initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getDatabase } from 'firebase-admin/database';
import { withTimeout } from './withTimeout';

// Admin SDK calls use gRPC sockets with no request-level deadline. A hung auth/token refresh
// or Firestore RPC would otherwise wait until Vercel kills the function with a 504. Every call
// that touches the network goes through this bounded wrapper.
export const adminTimed = (fn, ms, label = 'Firebase') => withTimeout(Promise.resolve().then(fn), ms, label);

// Private keys pasted into Vercel often arrive with wrapping quotes, "\n" typed as text, or Windows line breaks. Fix all of that.
const fixKey = (k) => String(k || '').trim().replace(/^["']+|["']+$/g, '').replace(/\\n/g, '\n').replace(/\r/g, '');

// Two ways to configure (either works):
//  A) FIREBASE_SERVICE_ACCOUNT = the whole downloaded JSON file pasted as one value (easiest, hardest to get wrong)
//  B) FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY
function creds() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (raw) {
    try {
      const j = JSON.parse(raw);
      if (j.client_email && j.private_key) return { projectId: j.project_id || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID, clientEmail: j.client_email, privateKey: fixKey(j.private_key) };
    } catch { /* fall through to B */ }
  }
  return { projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID, clientEmail: process.env.FIREBASE_CLIENT_EMAIL, privateKey: fixKey(process.env.FIREBASE_PRIVATE_KEY) };
}

export function adminReady() {
  const c = creds();
  return Boolean(c.projectId && c.clientEmail && c.privateKey);
}

// Regional Firebase projects live on *.firebasedatabase.app, NOT the legacy *.firebaseio.com.
// Vercel often has the old derived address in FIREBASE_DATABASE_URL, so we verify the configured
// host once per server process and switch to the real regional host if it answers.
const RTDB_REGIONS = ['asia-southeast1', 'asia-south1', 'europe-west1', 'us-central1', 'us-east1', 'asia-east1', 'australia-southeast1'];
let discoveredUrl = '';
let discoveryDoneFor = '';
let discoveryPromise = null;
const envUrl = () => String(process.env.FIREBASE_DATABASE_URL || process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || '').trim().replace(/\/+$/, '');

// Realtime Database address: a verified/discovered host, the env variable, or the derived default.
export function rtdbUrl() {
  if (discoveredUrl) return discoveredUrl;
  const v = envUrl();
  if (v) return v;
  const id = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  return id ? `https://${id}-default-rtdb.firebaseio.com` : '';
}

export const rtdbUrlDiagnostics = () => ({
  configured: envUrl(),
  active: rtdbUrl(),
  switched: Boolean(discoveredUrl && envUrl() && discoveredUrl !== envUrl()),
  discovered: discoveryDoneFor !== '',
});

// Probes public siteStatus.json on all candidate hosts in parallel (<= 3s total, once per process).
// Any HTTP answer (200 / 401 / 403) proves the database host exists; 404 or a timeout does not.
export async function ensureRtdbUrl() {
  const env = envUrl();
  const id = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || (() => { try { return JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || '{}').project_id || ''; } catch { return ''; } })();
  const key = `${env}|${id}`;
  if (discoveryDoneFor === key) return rtdbUrl();
  if (discoveryPromise) return discoveryPromise;
  if (!id && !env) return '';
  discoveryPromise = (async () => {
    const derived = id ? `https://${id}-default-rtdb.firebaseio.com` : '';
    const candidates = [...new Set([
      ...(env ? [env] : []),
      ...(derived ? [derived] : []),
      ...(id ? RTDB_REGIONS.map((r) => `https://${id}-default-rtdb.${r}.firebasedatabase.app`) : []),
    ])];
    const found = await Promise.all(candidates.map(async (base) => {
      try {
        const r = await withTimeout(fetch(`${base}/siteStatus.json`, { cache: 'no-store', signal: AbortSignal.timeout(2500) }), 2800, 'RTDB host probe');
        return (r.ok || r.status === 401 || r.status === 403) ? base : '';
      } catch { return ''; }
    }));
    discoveredUrl = found.find(Boolean) || env || derived;
    discoveryDoneFor = key;
    return discoveredUrl;
  })().finally(() => { discoveryPromise = null; });
  return discoveryPromise;
}

export function adminApp() {
  if (!getApps().length) { const url = rtdbUrl(); initializeApp({ credential: cert(creds()), ...(url ? { databaseURL: url } : {}) }); }
  return getApps()[0];
}

// Realtime Database (a second free database with its OWN quota: visitor tracking, counters, order backup).
// Explicit URL lets host discovery switch regions even after the Firebase app was initialized.
export function adminRtdb() {
  const url = rtdbUrl();
  return url ? getDatabase(adminApp(), url) : getDatabase(adminApp());
}

export function adminDb() {
  adminApp();
  return getFirestore();
}

// Really tries the key (used by /api/health). Returns { ok } or { ok:false, reason } with a plain-language reason.
export async function adminCheck() {
  if (!adminReady()) return { ok: false, reason: 'FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY (or FIREBASE_SERVICE_ACCOUNT) are missing in Vercel.' };
  try {
    await adminTimed(() => adminDb().collection('products').limit(1).get(), 5000, 'Firestore admin check');
    return { ok: true };
  } catch (e) {
    if (String(e?.name) === 'OpTimeout') return { ok: false, reason: 'Firestore did not respond within 5 seconds. Check Admin > Connections and try again.' };
    const m = String(e && e.message || e);
    if (/private key|PEM|DECODER|asn1|parse/i.test(m)) return { ok: false, reason: 'The private key is pasted wrongly. Use FIREBASE_SERVICE_ACCOUNT with the whole JSON file instead.' };
    if (/UNAUTHENTICATED|invalid_grant|16 /i.test(m)) return { ok: false, reason: 'Firebase rejected the key. Generate a new private key (Project settings > Service accounts) and paste it again.' };
    if (/PERMISSION_DENIED|7 /i.test(m)) return { ok: false, reason: 'This service account has no permission. Use the key from the same Firebase project.' };
    if (/NOT_FOUND|5 /i.test(m)) return { ok: false, reason: 'Firestore database is not created yet. Firebase Console > Firestore Database > Create database.' };
    return { ok: false, reason: `Firebase error: ${m.slice(0, 140)}` };
  }
}
