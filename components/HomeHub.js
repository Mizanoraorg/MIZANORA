import Link from 'next/link';
import { BookOpen, Flame, ScrollText, ShoppingBag, Wrench, ArrowRight } from 'lucide-react';
import Reveal from '@/components/Reveal';
import { TOOLS } from '@/lib/tools';

// The home page "hub" (v62): four product-first doors plus the most used free tools.
// Every pixel here serves shopping or the Quran/Hadith.
// Plain server markup: no extra JavaScript is sent to the visitor.
const FEATURED = ['zakat-calculator', 'linux-commands-cheat-sheet', 'unit-converter', 'percentage-calculator', 'loan-emi-calculator', 'qibla-direction', 'json-formatter-validator', 'keyword-generator'];

export default function HomeHub() {
  const feat = FEATURED.map((s) => TOOLS.find((t) => t.slug === s)).filter(Boolean);
  const doors = [
    { href: '/deals', Icon: Flame, title: 'Hot deals', sub: 'Biggest discounts, updated daily', bg: 'from-[#B91C1C] to-[#5f0f0f]' },
    { href: '/products', Icon: ShoppingBag, title: 'All products', sub: 'Har category, cash on delivery', bg: 'from-[#0B6B45] to-[#06402a]' },
    { href: '/quran', Icon: BookOpen, title: 'Quran', sub: 'Read, listen, Urdu translation', bg: 'from-[#1E3A5F] to-[#0F2440]' },
    { href: '/hadith', Icon: ScrollText, title: 'Hadith', sub: 'Bukhari, Muslim and 7 more books', bg: 'from-[#4C1D95] to-[#1E1B4B]' },
    { href: '/tools', Icon: Wrench, title: 'Free tools', sub: `${TOOLS.length} tools: zakat, linux, calculators`, bg: 'from-[#F29F05] to-[#B45309]' },
  ];
  return (
    <>
      <Reveal><section className="mx-auto max-w-7xl px-3 pt-6 sm:px-4" aria-label="Mizanora explore">
        <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
          {doors.map(({ href, Icon, title, sub, bg }) => (
            <li key={href}><Link href={href} className={`group relative block h-full overflow-hidden rounded-3xl bg-gradient-to-br ${bg} p-4 text-white shadow-lg transition duration-200 hover:-translate-y-1 hover:shadow-xl sm:p-5`}>
              <Icon size={64} className="absolute -bottom-3 -right-3 opacity-15 transition group-hover:scale-110" aria-hidden="true" />
              <Icon size={26} aria-hidden="true" />
              <h2 className="mt-3 font-display text-xl font-extrabold sm:text-2xl">{title}</h2>
              <p className="mt-1 text-xs text-white/85 sm:text-sm">{sub}</p>
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[#F5B83D]">Open <ArrowRight size={13} /></span>
            </Link></li>
          ))}
        </ul>
      </section></Reveal>

      <Reveal><section className="mx-auto max-w-7xl px-3 pt-8 sm:px-4" aria-labelledby="hub-tools">
        <div className="mb-3 flex items-end justify-between gap-4"><h2 id="hub-tools" className="section-title">Popular free tools</h2><Link href="/tools" className="flex items-center gap-1 whitespace-nowrap text-sm font-bold text-gold">All {TOOLS.length} tools <ArrowRight size={15} /></Link></div>
        <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {feat.map((t) => <li key={t.slug}><Link href={`/tools/${t.slug}`} className="card card-gold block h-full transition hover:-translate-y-0.5 hover:border-gold"><h3 className="font-extrabold leading-snug">{t.title}</h3><p className="mt-1 line-clamp-2 text-sm text-dim">{t.short}</p></Link></li>)}
        </ul>
      </section></Reveal>
    </>
  );
}
