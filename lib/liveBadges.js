// ============================================================================
// v33 - LIVE BADGES: one pure model for every "live" thing on the shop
// ----------------------------------------------------------------------------
// The badges on the reels, GitHub section and Quran session all come from here,
// so they always agree on tone and wording.
//
// Pure code (no React, no network): the tests can run all of it.
// ============================================================================

// ---- badge tones -----------------------------------------------------------
// live  : really on air now (red pulsing dot)
// soon  : starts soon / waiting for the next window (amber)
// fresh : new content (green)
// idle  : off air (grey)
export const BADGE_STATES = ['live', 'soon', 'fresh', 'idle', 'warn'];

export function badgeTone(state) {
  const s = String(state || '').toLowerCase();
  if (s === 'live' || s === 'onair' || s === 'on-air') return 'live';
  if (s === 'soon' || s === 'waiting' || s === 'next') return 'soon';
  if (s === 'fresh' || s === 'new' || s === 'ok') return 'fresh';
  if (s === 'warn' || s === 'error' || s === 'failed') return 'warn';
  return 'idle';
}

export const STATE_LABEL = {
  live: 'LIVE',
  soon: 'SOON',
  fresh: 'NEW',
  idle: 'OFF AIR',
  warn: 'CHECK',
};

// ---- Pakistan clock (Asia/Karachi, no DST) --------------------------------
const PK_TIME = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const PK_DAY = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', weekday: 'short' });
const PK_DATE = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', day: '2-digit', month: 'short', year: 'numeric' });

export function liveClock(now = Date.now()) {
  const d = new Date(Number(now) || Date.now());
  let time = '--:--:--';
  try { time = PK_TIME.format(d); } catch { /* very old runtime: keep the placeholder */ }
  return {
    hms: time,
    hm: time.slice(0, 5),
    day: PK_DAY.format(d),
    date: PK_DATE.format(d),
    tz: 'PKT',
    at: d.getTime(),
  };
}

// ---- "how long ago" in plain Roman Urdu -----------------------------------
export function timeAgo(ms, now = Date.now()) {
  const t = Number(ms) || 0;
  if (!t) return { text: 'kabhi nahi', short: '-', tone: 'idle' };
  const diff = Math.max(0, Number(now) - t);
  const min = Math.floor(diff / 60000);
  if (min < 1) return { text: 'abhi abhi', short: 'abhi', tone: 'live' };
  if (min < 60) return { text: `${min} minute pehle`, short: `${min}m`, tone: min < 10 ? 'live' : 'fresh' };
  const h = Math.floor(min / 60);
  if (h < 24) return { text: `${h} ghante pehle`, short: `${h}h`, tone: h < 6 ? 'fresh' : 'idle' };
  const d = Math.floor(h / 24);
  if (d < 30) return { text: `${d} din pehle`, short: `${d}d`, tone: 'idle' };
  const mo = Math.floor(d / 30);
  if (mo < 12) return { text: `${mo} mahine pehle`, short: `${mo}mo`, tone: 'idle' };
  return { text: `${Math.floor(mo / 12)} saal pehle`, short: `${Math.floor(mo / 12)}y`, tone: 'idle' };
}

// Is this timestamp recent? (a "NEW" badge for a fresh repo / reel / post)
export function isFresh(ms, now = Date.now(), maxAgeMs = 7 * 86400000) {
  const t = Number(ms) || 0;
  return t > 0 && Number(now) - t < maxAgeMs && Number(now) >= t;
}

export const formatCount = (n) => {
  const v = Math.max(0, Math.floor(Number(n) || 0));
  if (v < 1000) return String(v);
  if (v < 1000000) return `${(v / 1000).toFixed(v < 10000 ? 1 : 0).replace(/\.0$/, '')}k`;
  return `${(v / 1000000).toFixed(1).replace(/\.0$/, '')}m`;
};

// ---- reels ----------------------------------------------------------------
// Short badges for a reel card: trending / new / deal / provider.
export function reelBadges(reel, index = 0, now = Date.now()) {
  const r = reel || {};
  const out = [];
  if (index === 0) out.push({ state: 'live', label: 'TRENDING' });
  else if (isFresh(r.createdAt || r.at || 0, now, 7 * 86400000)) out.push({ state: 'fresh', label: 'NEW' });
  if (r.price > 0 && r.comparePrice > r.price) {
    const off = Math.round(((r.comparePrice - r.price) / r.comparePrice) * 100);
    if (off >= 5) out.push({ state: 'soon', label: `${off}% OFF` });
  }
  return out.slice(0, 2);
}
