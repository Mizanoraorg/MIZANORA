import { NextResponse } from 'next/server';
import { adminRtdb, adminReady } from '@/lib/firebase-admin';
import { dayKey, rtdbOn } from '@/lib/rtdb';
import { pageLabel } from '@/lib/track';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic'; // never freeze build-time 'setup' state


// v37: PUBLIC numbers. No sign-in, no personal data, nothing that can identify a visitor:
// only totals, a 14-day sparkline, the busiest pages (a path, never a person) and the split of
// devices and sources. Everything comes from the Realtime Database and is cached for five minutes,
// so this page costs no Firestore reads and cannot be used to hammer the database.
//
// Deliberately NOT exposed: individual presence records, visitor ids, order contents, searches
// that could contain personal words (those stay in the admin dashboard only).
const json = (b, s = 200) => NextResponse.json(b, { status: s, headers: { 'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=1800' } });

const top = (map, n = 10) => Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => ({ k, v }));
const addInto = (acc, o) => { for (const [k, v] of Object.entries(o || {})) acc[k] = (acc[k] || 0) + (Number(v) || 0); };

export async function GET() {
  if (!adminReady() || !rtdbOn()) {
    return json({ ok: false, setup: true, online: 0, today: { views: 0, uv: 0 }, series: [], topPages: [], devices: [], sources: [] });
  }
  try {
    // v68: FIVE bounded RTDB reads instead of 57 (14 days x 4 buckets + presence).
    // orderByKey().startAt(firstDay) keeps each read limited to the last 14 days.
    const ref = (p) => adminRtdb().ref(p).get();
    const since = (p, firstDay) => adminRtdb().ref(p).orderByKey().startAt(firstDay).get();
    const days = Array.from({ length: 14 }, (_, i) => dayKey(Date.now() - (13 - i) * 864e5));
    const daySet = new Set(days);

    const [dd, pg, dev, src, p] = await Promise.all([
      since('stats/d', days[0]),
      since('stats/pg', days[0]),
      since('stats/dev', days[0]),
      since('stats/src', days[0]),
      ref('presence'),
    ]);
    const v = (snap) => snap.val() || {};
    const onlyDays = (snap) => Object.fromEntries(Object.entries(v(snap)).filter(([k]) => daySet.has(k)));

    const ddMap = onlyDays(dd);
    const series = days.map((d) => ({ d, views: Number(ddMap[d]?.views) || 0, uv: Number(ddMap[d]?.uv) || 0 }));
    const pages = {};
    const devices = {};
    const sources = {};
    for (const day of days) {
      addInto(pages, v(pg)[day]);
      addInto(devices, v(dev)[day]);
      addInto(sources, v(src)[day]);
    }

    // "on the site now" - presence heartbeats now arrive every 3 minutes, so a 6-minute window.
    let online = 0;
    try {
      const now = Date.now();
      const val = v(p);
      online = Object.values(val).filter((x) => x && now - (Number(x.t) || 0) < 360e3).length;
    } catch { online = 0; }

    const today = series[series.length - 1] || { views: 0, uv: 0 };
    return json({
      ok: true,
      online,
      today: { views: today.views, uv: today.uv },
      series,
      topPages: top(pages, 10).map((x) => ({ path: pageLabel(x.k), views: x.v })),
      devices: top(devices, 4),
      sources: top(sources, 6),
      totals: series.reduce((a, r) => ({ views: a.views + r.views, uv: a.uv + r.uv }), { views: 0, uv: 0 }),
      updatedAtMs: Date.now(),
    });
  } catch (e) {
    console.error('public stats failed:', e.message);
    return json({ ok: false, error: 'Numbers are not available right now.', online: 0, today: { views: 0, uv: 0 }, series: [], topPages: [], devices: [], sources: [] });
  }
}
