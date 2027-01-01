'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Sparkles, X } from 'lucide-react';
import { formatCountdown, newYearState } from '@/lib/newyear';
import { celebrateNewYear } from './NewYearFX';

// v62 — a slim New Year ribbon (30 Dec – 3 Jan PKT).
// Countdown to midnight PKT on 30–31 Dec, "Happy New Year!" on 1–3 Jan.
// Client-only clock (no SSR hydration mismatch), one 1s interval, paused when hidden,
// dismissible for the session. Nothing is rendered outside the celebration window.
export default function NewYearRibbon() {
  const [state, setState] = useState(null);
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    try { if (sessionStorage.getItem('mz_ny_closed') === '1') setClosed(true); } catch { /* storage blocked */ }
    const st = newYearState();
    if (!st.active) return undefined;
    const update = () => { if (!document.hidden) setState(newYearState()); };
    update();
    const id = setInterval(update, 1000);
    document.addEventListener('visibilitychange', update);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', update); };
  }, []);

  if (closed || !state || !state.active) return null;
  const countdown = state.phase === 'countdown';
  return (
    <div className="mz-ny-ribbon relative z-[46] overflow-hidden text-white" role="status">
      <div className="mx-auto flex max-w-7xl items-center justify-center gap-2 px-3 py-1.5 text-center text-xs font-bold sm:gap-3 sm:text-sm">
        <Sparkles size={15} className="mz-ny-twinkle shrink-0 text-[#FFE9A8]" aria-hidden="true" />
        {countdown ? (
          <span>
            New Year {state.year} in <b className="mz-ny-clock font-mono tabular-nums text-[#FFE9A8]">{formatCountdown(state.msLeft)}</b> PKT · Naye saal ki deals aayi hain!
          </span>
        ) : (
          <span>
            Happy New Year {state.year}! <span className="hidden sm:inline">Naya saal, naye deals — cash on delivery across Pakistan.</span>
          </span>
        )}
        <button type="button" onClick={celebrateNewYear} className="shrink-0 rounded-full bg-white/20 px-2.5 py-0.5 text-[0.7rem] font-extrabold text-[#FFE9A8] transition hover:bg-white/30 active:scale-95">Celebrate ✨</button>
        <Link href="/deals" className="hidden shrink-0 rounded-full bg-[#FFE9A8] px-2.5 py-0.5 text-[0.7rem] font-extrabold text-[#2B1B00] transition hover:brightness-95 sm:inline-block">New Year deals →</Link>
        <button type="button" aria-label="Dismiss New Year message" onClick={() => { setClosed(true); try { sessionStorage.setItem('mz_ny_closed', '1'); } catch { /* blocked */ } }} className="ml-1 shrink-0 rounded-full p-0.5 text-white/70 hover:text-white"><X size={14} /></button>
      </div>
    </div>
  );
}
