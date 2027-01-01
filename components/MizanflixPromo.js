import { Clapperboard, ArrowUpRight, Sparkles } from 'lucide-react';
import { SITE } from '@/lib/config';

// v66: Mizanflix promo/ads ribbon on EVERY public page.
// Movies & series themselves stay exclusively on mizanflix.vercel.app (Mizanora is the halal shop).
// - Pure server markup: zero JavaScript, zero extra requests, no layout shift (fixed compact height).
// - CSS-only gentle shimmer + floating sparkles; disabled on reduced motion and on slow/low-end devices.
// - no-print + wrapped in HideOnAdmin in the layout, so admin, print and checkout stay clean.
export default function MizanflixPromo() {
  const href = SITE.mizanflix || 'https://mizanflix.vercel.app';
  return (
    <aside className="mz-mf-wrap no-print" aria-label="Mizanflix movies and series">
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer me"
        className="mz-mf mx-auto flex max-w-7xl items-center gap-3 rounded-2xl px-4 py-3 text-white sm:px-5"
      >
        <span className="mz-mf-ic grid h-10 w-10 shrink-0 place-items-center rounded-xl" aria-hidden="true">
          <Clapperboard size={20} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5 text-[0.65rem] font-extrabold uppercase tracking-[0.18em] text-[#FFD98A]">
            <Sparkles size={11} aria-hidden="true" /> Mizanflix presents
          </span>
          <span className="mt-0.5 block truncate font-display text-sm font-extrabold sm:text-base">
            Movies &amp; series, now on Mizanflix
          </span>
          <span className="block truncate text-xs text-white/75">
            Watch free on mizanflix.vercel.app — ads &amp; entertainment, separate from the shop.
          </span>
        </span>
        <span className="mz-mf-cta inline-flex shrink-0 items-center gap-1 rounded-full px-3.5 py-2 text-xs font-extrabold sm:text-sm">
          Open <ArrowUpRight size={15} aria-hidden="true" />
        </span>
      </a>
    </aside>
  );
}
