import Link from 'next/link';
import { ArrowRight, Sparkles, Flame } from 'lucide-react';
import { newYearState } from '@/lib/newyear';
import NewYearCelebrateButton from './NewYearCelebrateButton';

// v62 — compact festive New Year hero on the home page (30 Dec – 3 Jan PKT).
// Pure server markup + CSS only (compositor-friendly), no extra data reads, no client bundle.
export default function NewYearHero({ dealCount = 0 }) {
  const ny = newYearState();
  if (!ny.active) return null;
  const countdown = ny.phase === 'countdown';
  return (
    <section className="mx-auto max-w-7xl px-3 pt-3 sm:px-4 sm:pt-4" aria-label={`Happy New Year ${ny.year}`}>
      <div className="mz-ny-hero relative isolate overflow-hidden rounded-2xl bg-gradient-to-br from-[#071F16] via-[#0B6B45] to-[#B45309] px-5 py-6 text-white shadow-[0_14px_34px_-18px_rgba(6,48,31,.85)] sm:px-9 sm:py-8">
        {/* CSS-only fireworks and twinkles: no JS, no images, no layout cost */}
        <div className="mz-ny-burst mz-ny-b1" aria-hidden="true" />
        <div className="mz-ny-burst mz-ny-b2" aria-hidden="true" />
        <div className="mz-ny-burst mz-ny-b3" aria-hidden="true" />
        {[[12, 22], [28, 72], [52, 18], [74, 64], [88, 30], [40, 84]].map(([x, y], i) => (
          <span key={i} aria-hidden="true" className="mz-ny-star absolute text-[#FFE9A8]" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${i * 0.4}s` }}>✦</span>
        ))}
        <div className="relative mx-auto flex max-w-3xl flex-col items-center text-center">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1 text-[0.7rem] font-extrabold uppercase tracking-[0.16em] text-[#FFE9A8]">
            <Sparkles size={13} /> {countdown ? `New Year ${ny.year} is almost here` : `Happy New Year ${ny.year}`}
          </p>
          <h2 className="mz-ny-title mt-2 font-display text-3xl font-extrabold leading-tight sm:text-5xl">
            {countdown ? `Naya Saal ${ny.year} Mubarak` : `Happy New Year ${ny.year}!`}
          </h2>
          <p className="mt-2 max-w-xl text-sm text-white/90 sm:text-base">
            {dealCount > 0
              ? `Is naye saal mein ${dealCount} products par discounts hain. Sab se sasti deals abhi kholein — cash on delivery.`
              : 'Naye saal ki tayyari: fashion, footwear, gadgets aur ghar ka saman — cash on delivery across Pakistan.'}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            <Link href="/deals" className="btn-sun !gap-1.5 !px-5 !py-2.5 text-sm"><Flame size={16} /> New Year deals <ArrowRight size={15} /></Link>
            <NewYearCelebrateButton />
          </div>
        </div>
      </div>
    </section>
  );
}
