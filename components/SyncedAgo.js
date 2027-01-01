'use client';
import { useEffect, useState } from 'react';
import { timeAgo } from '@/lib/liveBadges';

// A tiny "synced X ago" note; renders a dash first so server and browser always agree on first paint.
export default function SyncedAgo({ at, label = 'Synced', className = '' }) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(id);
  }, []);
  const t = now ? timeAgo(at, now) : { text: '…', tone: 'idle' };
  return (
    <span className={`mz-synced ${className}`} title={at ? new Date(Number(at)).toISOString() : ''} data-tone={t.tone}>
      {label} <b>{t.text}</b><i aria-hidden="true" />
    </span>
  );
}
