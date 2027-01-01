'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, Flame, Home, Music4, ShoppingBag } from 'lucide-react';
import { useCart } from './CartProvider';

// Phone-app style tab bar. Hidden on desktop and on /admin.
// v62: a shop-first bar — Home, Deals, Shop (with cart badge), Quran, Songs.
// Live TV and Movies are gone, so the five tabs now point at what people actually use.
export default function BottomNav() {
  const path = usePathname() || '/';
  const { count } = useCart();
  if (path.startsWith('/admin')) return null;

  const tabs = [
    { href: '/', label: 'Home', Icon: Home },
    { href: '/deals', label: 'Deals', Icon: Flame },
    { href: '/products', label: 'Shop', Icon: ShoppingBag, match: ['/category/', '/product/', '/cart', '/wishlist'] },
    { href: '/quran', label: 'Quran', Icon: BookOpen, match: ['/hadith', '/islamic'] },
    { href: '/songs', label: 'Songs', Icon: Music4, match: ['/songs/artist/'] },
  ];

  const on = (t) => (t.href === '/' ? path === '/' : path.startsWith(t.href) || (t.match || []).some((m) => path.startsWith(m)));

  return (
    <nav aria-label="App menu" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(18,32,26,.08)] backdrop-blur-md md:hidden">
      <ul className="grid grid-cols-5">
        {tabs.map((t) => {
          const active = on(t);
          const { href, label, Icon } = t;
          return (
            <li key={href}>
              <Link href={href} aria-current={active ? 'page' : undefined}
                className={`relative flex flex-col items-center gap-0.5 py-2 text-[0.66rem] font-semibold transition ${active ? 'text-gold' : 'text-faint'}`}>
                <span className={`relative grid place-items-center rounded-full px-2.5 py-0.5 transition ${active ? 'bg-gold/10' : ''}`}>
                  <Icon size={21} strokeWidth={active ? 2.5 : 2} />
                  {href === '/products' && count > 0 && (
                    <span className="absolute -right-0.5 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-saffron px-1 text-[0.6rem] font-bold text-[#2B1B00] shadow-sm">{count}</span>
                  )}
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
