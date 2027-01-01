import './globals.css';
// v39: the fonts are SELF-HOSTED from public/fonts/ (next/font/local), not fetched from
// Google while the app builds. next/font/google downloads the CSS and the woff2 files at BUILD
// time, so the build fails the moment the build machine cannot reach fonts.googleapis.com -
// which is exactly what happened on Vercel. With the files in the repo the build needs no
// network at all, and the shop serves the fonts from its own domain (faster, and no third
// party sees who visits). The files come from the @fontsource packages; see UPGRADE-v39.md.
import localFont from 'next/font/local';
import { SITE } from '@/lib/config';
import { getCategories } from '@/lib/products';
import { orgJsonLd, websiteJsonLd } from '@/lib/seo';
import { CartProvider } from '@/components/CartProvider';
import { AuthProvider } from '@/components/AuthProvider';
import { InstallProvider } from '@/components/InstallProvider';
import AnnouncementBar from '@/components/AnnouncementBar';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import WhatsAppFab from '@/components/WhatsAppFab';
import InstallBanner from '@/components/InstallBanner';
import BottomNav from '@/components/BottomNav';
import MusicProvider from '@/components/MusicProvider';
import MiniPlayer from '@/components/MiniPlayer';
import PwaRegister from '@/components/PwaRegister';
import MetaPixel from '@/components/MetaPixel';
import JsonLd from '@/components/JsonLd';
import SeasonFX from '@/components/SeasonFX';
import NewYearFX from '@/components/NewYearFX';
import NewYearRibbon from '@/components/NewYearRibbon';
import { getThemeMode } from '@/lib/themeServer';
import { seasonFor } from '@/lib/season';
import BackToTop from '@/components/BackToTop';
import RefCapture from '@/components/RefCapture';
import WorkerPrices from '@/components/WorkerPrices';
import WishSync from '@/components/WishSync';
import AdminEditLayer from '@/components/AdminEditLayer';
import SplashScreen from '@/components/SplashScreen';
import RouteProgress from '@/components/RouteProgress';
import CardEvents from '@/components/CardEvents';
import AppFeel from '@/components/AppFeel';
import AssistantFab from '@/components/AssistantFab';
import { getPublicAssistant } from '@/lib/assistantPublic';
import { getAppMusic } from '@/lib/appMusicServer';
import { getSiteStatus } from '@/lib/siteGate';
import SiteGate from '@/components/SiteGate';
import Tracker from '@/components/Tracker';
import AnalyticsBeacon from '@/components/AnalyticsBeacon';
import Maintenance from '@/components/Maintenance';
import ClosedShop from '@/components/ClosedShop';
import HideOnAdmin from '@/components/HideOnAdmin';
import AppMusic from '@/components/AppMusic';
import QuranSession from '@/components/QuranSession';
import SiteFx from '@/components/SiteFx';
import SiteInject from '@/components/SiteInject';
import MizanflixPromo from '@/components/MizanflixPromo';
import MotionPolish from '@/components/MotionPolish';
import { getQuranConfig } from '@/lib/quranServer';
import { getInject } from '@/lib/injectServer';
import { loadLayoutData } from '@/lib/layoutData';

const display = localFont({
  src: [
    { path: '../public/fonts/plus-jakarta-sans-latin-600-normal.woff2', weight: '600', style: 'normal' },
    { path: '../public/fonts/plus-jakarta-sans-latin-700-normal.woff2', weight: '700', style: 'normal' },
    { path: '../public/fonts/plus-jakarta-sans-latin-800-normal.woff2', weight: '800', style: 'normal' },
  ],
  variable: '--font-display',
  display: 'swap',
  fallback: ['system-ui', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'],
});
const arabic = localFont({
  src: [
    { path: '../public/fonts/amiri-arabic-400-normal.woff2', weight: '400', style: 'normal' },
    { path: '../public/fonts/amiri-arabic-700-normal.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-arabic',
  display: 'swap',
  fallback: ['Noto Naskh Arabic', 'Geeza Pro', 'Tahoma', 'serif'],
});
const body = localFont({
  src: [
    { path: '../public/fonts/inter-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: '../public/fonts/inter-latin-500-normal.woff2', weight: '500', style: 'normal' },
    { path: '../public/fonts/inter-latin-600-normal.woff2', weight: '600', style: 'normal' },
    { path: '../public/fonts/inter-latin-700-normal.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-body',
  display: 'swap',
  fallback: ['system-ui', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'],
});

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  colorScheme: 'light',
  viewportFit: 'cover',
  themeColor: '#0B6B45',
};

export const metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: 'Mizanora | Online Shopping in Pakistan, Cash on Delivery', template: '%s | Mizanora' },
  description: SITE.description,
  applicationName: 'Mizanora',
  keywords: ['Mizanora', 'online shopping Pakistan', 'online market Pakistan', 'cash on delivery Pakistan', 'buy online Pakistan', 'halal shopping', 'shopping blog Pakistan'],
  authors: [{ name: 'Mizanora' }],
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 } },
  verification: {
    ...(process.env.NEXT_PUBLIC_GSC_VERIFICATION ? { google: process.env.NEXT_PUBLIC_GSC_VERIFICATION } : {}),
    // Meta Business Suite > Brand safety > Domains: paste the verification code here to verify your domain.
    ...(process.env.NEXT_PUBLIC_BING_VERIFICATION ? { other: { 'msvalidate.01': process.env.NEXT_PUBLIC_BING_VERIFICATION } } : {}),
    ...(process.env.NEXT_PUBLIC_FB_DOMAIN_VERIFICATION ? { other: { 'facebook-domain-verification': process.env.NEXT_PUBLIC_FB_DOMAIN_VERIFICATION } } : {}),
  },
  alternates: { types: { 'application/rss+xml': [{ url: '/blog/feed.xml', title: 'Mizanora shopping blog' }] } },
  appleWebApp: { capable: true, title: 'Mizanora', statusBarStyle: 'default' },
  formatDetection: { telephone: false },
};

export default async function RootLayout({ children }) {
  const { themeMode, status, categories, music, quran, inject, assistant } = await loadLayoutData({
    getThemeMode, getSiteStatus, getCategories, getAppMusic, getQuranConfig, getInject, getPublicAssistant,
  });
  const down = status.mode === 'down';
  // While the shop is shut down or outside its hours the Quran keeps playing (unless disabled in Admin > Quran).
  const closedQuran = { ...quran, mode: quran.closedPlay === false ? quran.mode : 'always', display: 'sheet', pages: 'all' };
  return (
    <html lang="en-PK" suppressHydrationWarning className={`${display.variable} ${body.variable} ${arabic.variable}`}>
      <head>
        {/* Google AdSense auto ads (site-wide). A plain script tag, as AdSense asks: the Next <Script> component adds a data-nscript attribute AdSense warns about. */}
        <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-4008582341764263" crossOrigin="anonymous" />
        <meta name="google-adsense-account" content="ca-pub-4008582341764263" />
      </head>
      <body data-season={(seasonFor(new Date(), themeMode) || {}).id || 'none'}>
        <SiteGate down={down} hours={status.hours} maintenance={<><Maintenance reason={status.reason} backAt={status.backAt} /><QuranSession cfg={closedQuran} /></>} closed={<><ClosedShop hours={status.hours} /><QuranSession cfg={closedQuran} /></>}>
        <SplashScreen />
        <RouteProgress />
        <MotionPolish />
        <AppMusic music={music} />
        <AuthProvider>
        <MusicProvider>
        <CartProvider>
          <InstallProvider>
            <NewYearRibbon />
            <AnnouncementBar mode={themeMode} />
            <Header categories={categories} music={music} />
            {/* The footer and the floating buttons sit INSIDE main: on /admin the whole main area belongs to the admin panel, so
                nothing of the shop shows up under it (HideOnAdmin). Printing is unchanged (both carry .no-print like before). */}
            <SiteInject items={inject.items} slot="top" />
            <main id="main">
              {children}
              {/* v66: Mizanflix promo ribbon on every public page (movies/series stay on mizanflix.vercel.app). */}
              <HideOnAdmin><MizanflixPromo /></HideOnAdmin>
              <HideOnAdmin><Footer categories={categories} /></HideOnAdmin>
              <HideOnAdmin><WhatsAppFab /></HideOnAdmin>
            </main>
            <SiteInject items={inject.items} slot="end" />
            <SiteFx effects={inject.effects} />
            <QuranSession cfg={quran} />
            <AssistantFab cfg={assistant} />
            <MiniPlayer />
            <BottomNav />
            <InstallBanner />
            <SeasonFX mode={themeMode} />
            <NewYearFX />
            <BackToTop />
            <CardEvents />
            <AppFeel />
          </InstallProvider>
        </CartProvider>
        </MusicProvider>
        </AuthProvider>
        </SiteGate>
        <Tracker off={down} />
        <AnalyticsBeacon off={down} />
        <RefCapture />
        <WorkerPrices />
        <WishSync />
        <AdminEditLayer />
        <MetaPixel />
        <PwaRegister />
        <JsonLd data={[orgJsonLd(), websiteJsonLd()]} />
      </body>
    </html>
  );
}
