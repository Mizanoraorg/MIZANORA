import { NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/adminAuth';
import { adminDb, adminReady, adminRtdb, rtdbUrl, ensureRtdbUrl, rtdbUrlDiagnostics } from '@/lib/firebase-admin';
import { rtdbOn, rtdbPublicGet } from '@/lib/rtdb';
import { restReady, restListPage } from '@/lib/firestore-rest';
import { ghReady, ghInfo, ghTest } from '@/lib/github';
import { noteFirestoreError, quotaTripped } from '@/lib/quota';
import { deadline, withTimeout, timeoutMessage, isTimeout, tuned } from '@/lib/withTimeout';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Admin only. THE REAL CONNECTION TEST for the whole back office (Admin > Connections).
// v63: all five probes run IN PARALLEL under one shared deadline, each with its own hard cap.
// A hung Firebase / GitHub socket now reports a specific failed check in JSON in ≤ 16 seconds
// instead of hanging until Vercel returns a 504 Gateway Timeout.
// Read-only except for one tiny document that is written and deleted again immediately:
//   firestoreSdk   Firestore through the service account (orders, admin saves)
//   firestoreRest  Firestore through the browser key (public reads when the server key is missing)
//   rtdbSdk        Realtime Database through the service account (visitors, counters, order backup)
//   rtdbRest       Realtime Database through its REST API (the copy the shut-down switch is read from)
//   github         repository + branch + push permission (needed for CSV -> archive and Admin > Archive)
const json = (b, s = 200) => NextResponse.json(b, { status: s, headers: { 'Cache-Control': 'no-store' } });

// Same plain-language mapping the health endpoint uses, so both screens agree.
const plainFirestore = (m) => {
  if (/did not respond|timeout|timed out/i.test(m)) return 'Firestore is responding slowly or is unreachable. Retry in a moment; if it persists, check your Firebase project and network.';
  if (/private key|PEM|DECODER|asn1|parse/i.test(m)) return 'The private key is pasted wrongly. Use FIREBASE_SERVICE_ACCOUNT with the whole JSON file instead.';
  if (/UNAUTHENTICATED|invalid_grant|16 /i.test(m)) return 'Firebase rejected the key. Generate a new private key (Project settings > Service accounts) and paste it again.';
  if (/PERMISSION_DENIED|7 /i.test(m)) return 'This service account has no permission. Use the key from the same Firebase project.';
  if (/NOT_FOUND|5 /i.test(m)) return 'Firestore database is not created yet. Firebase Console > Firestore Database > Create database.';
  if (/RESOURCE_EXHAUSTED|quota|8 /i.test(m)) return 'The free Firestore quota for today is used up. It resets about midnight Pacific time; move old products to the archive to stop this happening.';
  return `Firebase error: ${m.slice(0, 160)}`;
};

const probe = async (d, fn, capMs, label) => {
  const t = Date.now();
  try {
    const value = await d.wrap(Promise.resolve().then(fn), label, capMs);
    return { ok: true, ms: Date.now() - t, ...(value && typeof value === 'object' ? value : { value }) };
  } catch (e) {
    return {
      ok: false,
      ms: Date.now() - t,
      error: isTimeout(e) ? timeoutMessage(label, tuned(capMs)) : String((e && e.message) || e).slice(0, 220),
    };
  }
};

export async function POST(req) {
  const a = await verifyAdmin(req);
  if (!a.ok) return json({ ok: false, error: a.error }, a.status);

  // Verify / auto-discover the real RTDB host (regional projects use *.firebasedatabase.app).
  await ensureRtdbUrl();
  const d = deadline(16000); // hard overall ceiling: every probe is capped by both its own limit and this
  const quotaOpen = quotaTripped();
  const quotaMsg = 'Firestore free quota appears exhausted. The shop serves deployed archive files; eligible COD orders use the private Realtime Database backup. Do not keep retrying Firestore; wait for its quota reset and check Admin > Dashboard for backup orders.';

  // ---- Run all five independent checks concurrently ----
  const [firestoreSdk, firestoreRest, rtdbSdk, rtdbRest, github] = await Promise.all([
    probe(d, async () => {
      const ref = adminDb().collection('_health').doc('conn');
      await ref.set({ at: Date.now(), by: a.uid || '' });
      const snap = await ref.get();
      await ref.delete();
      let products = null;
      try { products = Number((await adminDb().collection('products').count().get()).data().count) || 0; } catch { /* count is a bonus */ }
      return { docs: snap.exists ? 1 : 0, products, project: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || '' };
    }, 8000, 'Firestore service-account test'),
    probe(d, async () => {
      const r = await restListPage('products', 1, '');
      return { docs: r.docs.length, next: Boolean(r.next), project: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || '' };
    }, 6000, 'Firestore public-REST test'),
    probe(d, async () => {
      const ref = adminRtdb().ref('_health/conn');
      await ref.set({ at: Date.now() });
      const v = (await ref.get()).val();
      await ref.remove();
      return { url: rtdbUrl(), read: Boolean(v), seen: Boolean(v && v.at) };
    }, 8000, 'Realtime Database service-account test'),
    probe(d, () => rtdbPublicGet('siteStatus', 4000).then((v) => ({ url: rtdbUrl(), hasStatus: Boolean(v), mode: (v && v.mode) || '' })),
      5000, 'Realtime Database public-REST test'),
    probe(d, async () => {
      const t = await ghTest();
      if (!t.ok) throw new Error(t.error);
      return { repo: t.repo, branch: t.branch, defaultBranch: t.defaultBranch, private: t.private, canPush: t.canPush, head: t.head };
    }, 9000, 'GitHub connection test'),
  ]);

  // ---- Plain-language setup guidance for each failed probe ----
  if (quotaOpen) {
    firestoreSdk.ok = false; firestoreSdk.error = quotaMsg; firestoreSdk.fix = 'Verify RTDB is working below. Avoid test writes until quota resets.';
    firestoreRest.ok = false; firestoreRest.error = quotaMsg; firestoreRest.fix = 'Use the archive and RTDB backup until quota resets.';
  } else {
    if (!firestoreSdk.ok) {
      if (!adminReady()) firestoreSdk.error = 'FIREBASE_SERVICE_ACCOUNT (or FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY) is missing in Vercel.';
      else if (/RESOURCE_EXHAUSTED|quota|429/i.test(firestoreSdk.error || '')) noteFirestoreError(new Error(firestoreSdk.error));
      if (!/missing in Vercel/.test(firestoreSdk.error || '')) firestoreSdk.fix = plainFirestore(firestoreSdk.error || '');
    }
    if (!firestoreRest.ok) {
      if (!restReady()) firestoreRest.error = 'NEXT_PUBLIC_FIREBASE_API_KEY or NEXT_PUBLIC_FIREBASE_PROJECT_ID is missing in Vercel.';
      else if (/RESOURCE_EXHAUSTED|quota|429/i.test(firestoreRest.error || '')) noteFirestoreError(new Error(firestoreRest.error));
      firestoreRest.fix = /RESOURCE_EXHAUSTED|quota|429/i.test(firestoreRest.error || '')
        ? quotaMsg
        : /did not respond|timeout|timed out/i.test(firestoreRest.error || '')
        ? 'Firestore REST did not respond in time. Check your network and firebase.googleapis.com access, then run the test again.'
        : /403|permission/i.test(firestoreRest.error || '')
        ? 'The browser key cannot read products. Check firestore.rules (products must be readable by anyone) and that the key belongs to this project.'
        : 'Check the API key and your network. This path is only the fallback for public reads; orders and the admin panel use the service account.';
    }
  }

  if (!rtdbSdk.ok && !rtdbOn()) {
    rtdbSdk.error = 'The Realtime Database is unreachable with the current URL. Create it in Firebase Console > Build > Realtime Database if needed, copy the exact database URL from the console (usually *.firebasedatabase.app), put it in Vercel as FIREBASE_DATABASE_URL and NEXT_PUBLIC_FIREBASE_DATABASE_URL, then Redeploy.';
  }
  if (!rtdbSdk.ok && rtdbOn() && !rtdbSdk.fix) {
    rtdbSdk.fix = 'Copy the exact Realtime Database URL from Firebase Console > Realtime Database (new projects use *.firebasedatabase.app, not *.firebaseio.com), set FIREBASE_DATABASE_URL and NEXT_PUBLIC_FIREBASE_DATABASE_URL in Vercel, publish database.rules.json, then Redeploy.';
  }
  if (!rtdbRest.ok && rtdbUrl()) {
    rtdbRest.fix = /401|403|permission/i.test(rtdbRest.error || '')
      ? 'Publish database.rules.json in Firebase Console > Realtime Database > Rules (only siteStatus is public; stats and presence are server-only).'
      : 'Your Realtime Database address is probably wrong. Copy the exact URL from Firebase Console > Realtime Database (it usually ends in .firebasedatabase.app for new projects, NOT .firebaseio.com) and set it in Vercel as FIREBASE_DATABASE_URL and NEXT_PUBLIC_FIREBASE_DATABASE_URL, then Redeploy.';
  }
  if (!github.ok && !ghReady()) {
    github.error = 'GITHUB_TOKEN and GITHUB_REPO are not set in Vercel. Without them the CSV import can still save to Firebase, and Admin > Archive can only download files for you to upload by hand (data/catalog).';
  }
  if (github.ok && github.canPush === false) github.fix = 'The token can read but not write. Make it Contents: Read and write for this repository, otherwise the archive commit will fail.';

  // ---- Summary ----
  const p = process.env;
  const config = {
    project: p.NEXT_PUBLIC_FIREBASE_PROJECT_ID || '',
    webKey: Boolean(p.NEXT_PUBLIC_FIREBASE_API_KEY),
    authDomain: Boolean(p.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN),
    appId: Boolean(p.NEXT_PUBLIC_FIREBASE_APP_ID),
    adminKey: adminReady(),
    databaseUrl: rtdbUrl(),
    databaseUrlFromEnv: Boolean(p.FIREBASE_DATABASE_URL || p.NEXT_PUBLIC_FIREBASE_DATABASE_URL),
    rtdbDiagnostics: rtdbUrlDiagnostics(),
    github: { ...ghInfo(), ready: ghReady() },
    imgbb: Boolean(p.IMGBB_API_KEY),
    gemini: Boolean(p.GEMINI_API_KEY),
    metaPixel: Boolean(p.NEXT_PUBLIC_META_PIXEL_ID),
    metaCapi: Boolean(p.META_CAPI_TOKEN),
    siteUrl: p.NEXT_PUBLIC_SITE_URL || '',
    storeWindow: Number(p.STORE_WINDOW) || 2500,
    adminEmails: (p.NEXT_PUBLIC_ADMIN_EMAIL || '') ? String(p.NEXT_PUBLIC_ADMIN_EMAIL).split(',').map((s) => s.trim()).filter(Boolean).length : 0,
    adminUid: Boolean(p.ADMIN_UID), adminRulesFallback: p.ADMIN_RULES_FALLBACK === '1',
  };

  const csv = github.ok
    ? { mode: 'archive', text: 'Big CSV files can be committed straight into data/catalog of your repository (500 products per part), so the free Firestore quota is never touched. Small files can still go to Firebase.', link: '/admin/import' }
    : { mode: 'firebase', text: stillOnFirestore(firestoreSdk), link: '/admin/import' };

  const critical = { firestore: firestoreSdk.ok || firestoreRest.ok, rtdb: rtdbSdk.ok, github: github.ok };
  const quotaNow = quotaTripped();
  return json({
    ok: true,
    at: Date.now(),
    verdict: critical.firestore ? (critical.rtdb ? 'healthy' : 'partial') : quotaNow && critical.rtdb ? 'partial' : 'broken',
    critical,
    quotaTripped: quotaNow, quotaMessage: quotaNow ? quotaMsg : '',
    firestoreSdk, firestoreRest, rtdbSdk, rtdbRest, github, config, csv,
  });
}

// One honest sentence about the Firestore path when GitHub is not connected.
function stillOnFirestore(f) {
  return f.ok
    ? 'The CSV import saves into Firebase (Firestore). That is fine up to about 1,000-2,500 live products. Connect GITHUB_TOKEN + GITHUB_REPO to also use the archive for 50,000+ products.'
    : 'The CSV import needs Firestore: add FIREBASE_SERVICE_ACCOUNT in Vercel first. (GITHUB_TOKEN + GITHUB_REPO additionally unlock the archive.)';
}
