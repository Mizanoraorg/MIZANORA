'use client';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

// Mizanora v56 — the server-side analytics beacon.
//
// lib/track.js already counts views inside the Realtime Database from the browser. This beacon adds
// what a browser cannot know by itself: country, city, timezone, network and browser/OS, read from
// the request headers by /api/analytics/collect.
//
// v68 — USAGE SAVER: one beacon per 5 minutes per browser session, carrying the number of
// page views seen in that window (up to 20). Heavy browsing used to fire one Function +
// middleware + 12 RTDB writes per page view; now it's one Function + one RTDB update per
// 5 minutes while the admin traffic counters stay accurate.
//
// Rules: no admin pages, no bots, no `mz_notrack` opt-out, nothing that can delay the page.
export default function AnalyticsBeacon({ off = false }) {
  const path = usePathname() || '/';

  useEffect(() => {
    if (off) return;
    if (path.startsWith('/admin')) return;
    try {
      if (localStorage.getItem('mz_notrack')) return;
      if (navigator.doNotTrack === '1') return;
    } catch { /* private mode */ }
    const ua = navigator.userAgent || '';
    if (navigator.webdriver || /bot|crawl|spider|slurp|lighthouse|headless|preview|facebookexternalhit/i.test(ua)) return;

    let views = 1;
    let last = 0;
    try {
      last = Number(sessionStorage.getItem('mz_beacon_at') || 0);
      views = Math.min(20, Number(sessionStorage.getItem('mz_beacon_views') || 0) + 1);
      sessionStorage.setItem('mz_beacon_views', String(views));
      if (Date.now() - last < 300000) return undefined; // 5-minute throttle
      sessionStorage.setItem('mz_beacon_at', String(Date.now()));
      sessionStorage.removeItem('mz_beacon_views');
    } catch { /* private mode: send this one view */ }

    const send = () => {
      try {
        const body = JSON.stringify({
          path,
          views,
          referrer: document.referrer || '',
          title: String(document.title || '').slice(0, 120),
          lang: String(navigator.language || '').slice(0, 12),
          screen: window.innerWidth < 640 ? 'mobile' : window.innerWidth < 1024 ? 'tablet' : 'desktop',
          tz: (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return ''; } })(),
        });
        fetch('/api/analytics/collect', {
          method: 'POST',
          keepalive: true,
          headers: { 'content-type': 'application/json' },
          body,
        }).catch(() => {});
      } catch { /* ignore */ }
    };

    // Wait a moment so the beacon never competes with the page's own data requests.
    const t = setTimeout(send, 1200);
    return () => clearTimeout(t);
  }, [path, off]);

  return null;
}
