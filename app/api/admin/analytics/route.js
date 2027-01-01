import { NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/adminAuth';
import { adminRtdb, ensureRtdbUrl } from '@/lib/firebase-admin';
import { dayKey, hourKey, rtdbOn } from '@/lib/rtdb';
import { deadline, boundedAll, withTimeout, countFailed } from '@/lib/withTimeout';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

// Admin only. Everything the dashboard shows comes from the Realtime Database: zero Firestore reads.
//   POST { live: true }            -> only "who is on the site now" + the live order feed (cheap, refreshed every 60 s)
//   POST { days: 14 }              -> the full picture
//   POST { action: 'cleanup', keepDays: 90 }  -> delete old counters
// v64: small daily/hourly buckets are read in ONE range query per metric instead of one call per
// day/hour (≈ 180 reads -> ≈ 75), and a dead RTDB yields a renderable zero-filled dashboard with
// a clear warning (never a blank screen of "..." or a 504).
const json = (b, s = 200) => NextResponse.json(b, { status: s, headers: { 'Cache-Control': 'no-store' } });
const val = (path) => adminRtdb().ref(path).get().then((s) => s.val());
const top = (map, n = 12) => Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => ({ k, v }));
const addInto = (acc, o) => { for (const [k, v] of Object.entries(o || {})) acc[k] = (acc[k] || 0) + (Number(v) || 0); };
const daysBack = (n) => Array.from({ length: n }, (_, i) => dayKey(Date.now() - (n - 1 - i) * 864e5));
const READ_NOTE = 'Analytics counters could not be read right now. The dashboard shows zeroes until the Realtime Database is reachable — open Admin > Connections to check the database URL and rules.';

async function live() {
  const d = deadline(9000);
  const results = await boundedAll([
    () => val('presence'),
    () => adminRtdb().ref('liveOrders').orderByChild('t').limitToLast(12).get().then((s) => {
      const feed = [];
      s.forEach((c) => { feed.push({ id: c.key, ...c.val() }); });
      return feed;
    }),
    () => val('ordersBackup'),
  ], 3, d, 4500);
  const failed = countFailed(results);
  const [p, feed = [], back] = results.map((r) => (r.ok ? r.value : null));
  const now = Date.now();
  const rows = Object.entries(p || {}).map(([id, x]) => ({ id, t: Number(x.t) || 0, p: String(x.p || ''), d: x.d || '' }));
  const online = rows.filter((r) => now - r.t < 90e3).sort((a, b) => b.t - a.t);
  const stale = rows.filter((r) => now - r.t > 10 * 60e3).slice(0, 400);
  if (stale.length) {
    const u = {};
    stale.forEach((r) => { u[r.id] = null; });
    // Cleanup is best-effort: never make the dashboard wait on a write.
    withTimeout(adminRtdb().ref('presence').update(u), 2000, 'presence cleanup').catch(() => {});
  }
  const pages = {};
  online.forEach((r) => { pages[r.p] = (pages[r.p] || 0) + 1; });
  feed.sort((a, b) => (b.t || 0) - (a.t || 0));
  return {
    now, online: online.length,
    devices: online.reduce((m, r) => { m[r.d || '?'] = (m[r.d || '?'] || 0) + 1; return m; }, {}),
    pages: top(pages, 8),
    visitors: online.slice(0, 25).map((r) => ({ p: r.p, ago: Math.round((now - r.t) / 1000), d: r.d })),
    feed, backupOrders: back ? Object.keys(back).length : 0,
    ...(failed ? { partial: true, readsFailed: failed, note: READ_NOTE } : {}),
  };
}

export async function POST(req) {
  const a = await verifyAdmin(req);
  if (!a.ok) return json({ ok: false, error: a.error }, a.status);
  if (!rtdbOn()) return json({ ok: false, setup: true, error: 'The Realtime Database is not set up yet. Firebase Console > Build > Realtime Database > Create database, then redeploy.' });
  await ensureRtdbUrl(); // fixes regional *.firebasedatabase.app databases even when Vercel has the old firebaseio.com URL
  let b = {}; try { b = await req.json(); } catch { /* defaults */ }
  try {
    if (b.action === 'cleanup') {
      const keep = Math.max(30, Math.min(730, Number(b.keepDays) || 90));
      const cutoff = dayKey(Date.now() - keep * 864e5);
      const d = deadline(14000);
      let removed = 0;
      for (const m of ['d', 'ev', 'src', 'dev', 'pv', 'cart', 'q', 'q0', 'h', 'pg', 'rt', 'hr']) {
        if (d.expired()) break;
        try {
          const snap = await d.wrap(adminRtdb().ref(`stats/${m}`).orderByKey().endBefore(cutoff).limitToFirst(400).get(), `cleanup ${m}`, 2500);
          const u = {}; snap.forEach((c) => { u[c.key] = null; removed++; });
          if (Object.keys(u).length) await d.wrap(adminRtdb().ref(`stats/${m}`).update(u), `cleanup write ${m}`, 2500);
        } catch { /* one slow bucket must not fail the rest */ }
      }
      return json({ ok: true, removed });
    }
    if (b.live) return json({ ok: true, ...(await live()) });

    // v37: ranges up to 90 days, and two new metrics - 'pg' (which pages people read) and
    // 'rt' (new vs returning). Older counters simply come back empty, so a shop that has only
    // just deployed shows zeroes instead of breaking.
    const n = Math.max(3, Math.min(90, Number(b.days) || 14));
    const days = daysBack(n);
    const last7Days = days.slice(-7);
    const now = Date.now();
    const hours = Array.from({ length: 24 }, (_, i) => hourKey(now - (23 - i) * 3600e3));
    const d = deadline(18000);

    // v64: small daily buckets (d, ev, rt, hr) and the hourly counter (h) are fetched with ONE
    // range query each instead of 1 call per day/hour. Only large per-day maps stay per-day reads.
    const range = (metric, first, last, cap) => () => adminRtdb()
      .ref(`stats/${metric}`).orderByKey().startAt(first).endAt(last).limitToFirst(cap)
      .get().then((s) => s.val() || {});
    const tasks = [
      range('d', days[0], days[n - 1], 120),
      range('ev', days[0], days[n - 1], 120),
      range('rt', days[0], days[n - 1], 120),
      range('hr', days[0], days[n - 1], 120),
      range('h', hours[0], hours[23], 60),
    ];
    for (const day of days) tasks.push(() => val(`stats/src/${day}`));
    for (const day of days) tasks.push(() => val(`stats/dev/${day}`));
    for (const day of days) tasks.push(() => val(`stats/pg/${day}`));
    for (const day of last7Days) tasks.push(() => val(`stats/pv/${day}`));
    for (const day of last7Days) tasks.push(() => val(`stats/cart/${day}`));
    for (const day of last7Days) tasks.push(() => val(`stats/q/${day}`));
    for (const day of last7Days) tasks.push(() => val(`stats/q0/${day}`));

    const results = await boundedAll(tasks, 24, d, 4500);
    const failed = countFailed(results);
    const value = (i, fallback) => (results[i] && results[i].ok ? results[i].value : fallback) || fallback;
    const dayMap = (i) => value(i, {});
    const daily = (i) => days.map((day) => dayMap(i)[day] || null);
    const last7 = (arr) => { const acc = {}; arr.slice(-7).forEach((o) => addInto(acc, o)); return acc; };
    const all = (arr) => { const acc = {}; arr.forEach((o) => addInto(acc, o)); return acc; };
    let cursor = 5 + days.length * 3;
    const last7Of = (count) => results.slice(cursor, cursor + count).map((r) => (r.ok ? r.value : null));
    const pv = last7Of(last7Days.length); cursor += last7Days.length;
    const cart = last7Of(last7Days.length); cursor += last7Days.length;
    const q = last7Of(last7Days.length); cursor += last7Days.length;
    const q0 = last7Of(last7Days.length);

    const dd = daily(0);
    const ev = daily(1);
    const rt = daily(2);
    const hr = daily(3);
    const hourMap = value(4, {});
    const hv = hours.map((h) => Number(hourMap[h] && hourMap[h].v) || 0);
    const src = results.slice(5, 5 + days.length).map((r) => (r.ok ? r.value : null));
    const dev = results.slice(5 + days.length, 5 + days.length * 2).map((r) => (r.ok ? r.value : null));
    const pg = results.slice(5 + days.length * 2, 5 + days.length * 3).map((r) => (r.ok ? r.value : null));

    const series = days.map((day, i) => ({ d: day, views: Number(dd[i] && dd[i].views) || 0, uv: Number(dd[i] && dd[i].uv) || 0, orders: Number(dd[i] && dd[i].orders) || 0, sales: Number(dd[i] && dd[i].sales) || 0 }));
    // Which hours of the day are busy, added up over the whole range.
    // v38: this used to read a `hours` array inside each day that NOTHING ever wrote, so the
    // chart was flat zero on every shop. app/api/telemetry now writes stats/hr/<day>/<HH> and this
    // reads that. A day recorded before the fix contributes nothing rather than a made-up curve.
    const byHour = new Array(24).fill(0);
    let byHourDays = 0;
    hr.forEach((o) => {
      if (!o || typeof o !== 'object') return;
      let any = false;
      for (let h = 0; h < 24; h += 1) {
        const v = Number(o[String(h).padStart(2, '0')]) || 0;
        if (v) { byHour[h] += v; any = true; }
      }
      if (any) byHourDays += 1;
    });
    const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const byWeekday = new Array(7).fill(0);
    const weekdayDays = new Array(7).fill(0);
    series.forEach((row) => {
      const wd = new Date(`${row.d}T12:00:00Z`).getUTCDay();
      byWeekday[wd] += Number(row.views) || 0;
      weekdayDays[wd] += 1;
    });
    const rtAll = all(rt);
    // A dead RTDB is NOT a reason to blank the dashboard: show honest zeroes + a clear warning.
    const partial = failed > 0;
    return json({
      ok: true, series, days: n,
      ...(partial ? { partial: true, readsFailed: failed, note: READ_NOTE } : {}),
      hours: hours.map((h, i) => ({ h: h.slice(11), v: hv[i] })),
      byHour: byHour.map((v, h) => ({ h: `${String(h).padStart(2, '0')}:00`, v, avg: byHourDays ? Math.round(v / byHourDays) : 0 })),
      byWeekday: byWeekday.map((v, i) => ({ d: weekday[i], avg: weekdayDays[i] ? Math.round(v / weekdayDays[i]) : 0, total: v })),
      funnel: (() => { const f = all(ev); return { view: f.view || 0, cart: f.cart || 0, checkout: f.checkout || 0, order: f.order || 0, wa: f.wa || 0, wish: f.wish || 0 }; })(),
      sources: top(all(src)), devices: top(all(dev)),
      // v37: the pages people actually read (was: only "who is on the site right now")
      topPages: top(all(pg), 15),
      newVsReturning: { new: Number(rtAll.new) || 0, back: Number(rtAll.back) || 0 },
      topProducts: top(last7(pv), 15), topCart: top(last7(cart), 15), topSearches: top(last7(q), 15), noResult: top(last7(q0), 15),
      today: series[series.length - 1],
      totals: series.reduce((a, r) => ({ views: a.views + (Number(r.views) || 0), uv: a.uv + (Number(r.uv) || 0), orders: a.orders + (Number(r.orders) || 0), sales: a.sales + (Number(r.sales) || 0) }), { views: 0, uv: 0, orders: 0, sales: 0 }),
    });
  } catch (e) {
    console.error('analytics failed:', e.message);
    return json({ ok: true, partial: true, readsFailed: -1, note: READ_NOTE }, 200);
  }
}
