// v62 — New Year celebration, on Pakistan time (Asia/Karachi, UTC+5, no DST).
// Pure code (no React, no network) so both the server banner and the tests agree on the exact moment.
//
// Window: 30 Dec – 3 Jan PKT.
//   * 30–31 Dec: countdown to midnight PKT of 1 Jan (nextYear).
//   * 1–3 Jan:   "Happy New Year <year>!" celebration + fireworks.
// Outside that window the whole thing renders nothing and starts no timers.

const PK_DATE = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Karachi', year: 'numeric', month: 'numeric', day: 'numeric',
  hour: 'numeric', minute: 'numeric', second: 'numeric', hour12: false,
});

export function karachiParts(date = new Date()) {
  try {
    const parts = Object.fromEntries(PK_DATE.formatToParts(date).map((p) => [p.type, p.value]));
    return {
      year: Number(parts.year),
      month: Number(parts.month),
      day: Number(parts.day),
      hour: Number(parts.hour) % 24,
      minute: Number(parts.minute),
      second: Number(parts.second),
    };
  } catch {
    const d = new Date(date);
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours(), minute: d.getUTCMinutes(), second: d.getUTCSeconds() };
  }
}

// Midnight PKT of 1 Jan of `year` as a UTC epoch (PKT = UTC+5).
export function midnightPktMs(year) {
  return Date.UTC(year, 0, 1, 0, 0, 0) - 5 * 3600000;
}

export function newYearState(date = new Date()) {
  const now = date instanceof Date ? date.getTime() : Number(date) || Date.now();
  const p = karachiParts(new Date(now));
  const isEve = p.month === 12 && p.day >= 30;
  const isNew = p.month === 1 && p.day <= 3;
  const active = isEve || isNew;
  const phase = isEve ? 'countdown' : isNew ? 'celebrate' : 'idle';
  const year = isEve ? p.year + 1 : p.year;
  const targetMs = midnightPktMs(year);
  const msLeft = isEve ? Math.max(0, targetMs - now) : 0;
  return {
    ...p,
    active,
    phase,
    year,
    targetMs,
    msLeft,
  };
}

export function countdownParts(msLeft) {
  const total = Math.max(0, Math.ceil((Number(msLeft) || 0) / 1000));
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

export function formatCountdown(msLeft) {
  const { days, hours, minutes, seconds } = countdownParts(msLeft);
  const pad = (n) => String(n).padStart(2, '0');
  return days > 0 ? `${days}d ${pad(hours)}:${pad(minutes)}:${pad(seconds)}` : `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}
