import type { Metadata, Viewport } from 'next';
import './globals.css';
import { FirebaseClientProvider } from '@/firebase/client-provider';
import { Plus_Jakarta_Sans, Space_Grotesk } from 'next/font/google';
import Script from 'next/script';
import { Toaster } from "@/components/ui/toaster";
import { MarketBottomNav } from "@/components/market-bottom-nav";
import { MaintenanceGuard } from "@/components/maintenance-guard";
import { DeviceSessionTracker } from "@/components/device-session-tracker";
import { ThemeSync } from "@/components/theme-sync";
import { GoogleTranslateSync } from "@/components/google-translate-sync";
import {
  SITE_URL,
  SITE_NAME,
  DEFAULT_OG_IMAGE_URL,
  DEFAULT_OG_IMAGES,
} from "@/lib/seo";

const siteUrl = SITE_URL;

export const viewport: Viewport = {
  themeColor: '#00AA5B',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'MarketPointID - Marketplace Produk Digital Terpercaya di Indonesia',
    template: '%s | MarketPointID',
  },
  description: 'Platform marketplace produk digital terpercaya di Indonesia. Beli software original, lisensi lifetime, source code aplikasi, hosting VPS, dan voucher digital dengan transaksi instan dan aman.',
  applicationName: SITE_NAME,
  appleWebApp: {
    capable: true,
    title: SITE_NAME,
    statusBarStyle: 'default',
  },
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/assets/img/logo-16.png', sizes: '16x16', type: 'image/png' },
      { url: '/assets/img/logo-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/assets/img/search-icon-48.png', sizes: '48x48', type: 'image/png' },
      { url: '/assets/img/search-icon-96.png', sizes: '96x96', type: 'image/png' },
      { url: '/assets/img/search-icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: [
      { url: '/assets/img/apple-icon-180.png', sizes: '180x180', type: 'image/png' },
    ],
  },
  authors: [{ name: 'Alhadi Adriano (AltharDev) - StarVale Technology Solution', url: siteUrl }],
  generator: 'Next.js',
  keywords: [
    'marketplace produk digital',
    'jual software original',
    'source code aplikasi',
    'lisensi windows murah',
    'hosting vps indonesia',
    'aset desain grafis',
    'voucher game murah',
    'topup',
    'top up',
    'top up game',
    'top up game termurah',
    'promo',
    'marketpoint',
    'marketpointid',
    'mpoint',
    'starvale technology solution',
    'althardev'
  ],
  referrer: 'origin-when-cross-origin',
  creator: 'Alhadi Adriano (AltharDev)',
  publisher: 'StarVale Technology Solution',
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  alternates: {
    canonical: `${siteUrl}/`,
  },
  openGraph: {
    title: 'MarketPointID - Marketplace Produk Digital, Lisensi & Source Code Terpercaya',
    description: 'Beli software original, source code, hosting, dan aset digital terpercaya dengan garansi dan transaksi instan.',
    url: `${siteUrl}/`,
    siteName: SITE_NAME,
    locale: 'id_ID',
    type: 'website',
    images: DEFAULT_OG_IMAGES,
  },
  twitter: {
    card: 'summary',
    title: 'MarketPointID - Marketplace Produk Digital Terpercaya',
    description: 'Jual beli produk digital, lisensi resmi, source code, dan hosting aman terpercaya di Indonesia.',
    images: [DEFAULT_OG_IMAGE_URL],
  },
  robots: {
    index: true,
    follow: true,
    'max-image-preview': 'large',
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
};

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-plus-jakarta-sans',
  display: 'swap',
});

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-space-grotesk',
  display: 'swap',
});

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // JSON-LD Schema.org Structured Data (@graph resmi untuk Google Site Name, Organization Logo & Sitelinks)
  const sitelinks = [
    {
      name: 'Top Up & Tagihan',
      url: `${siteUrl}/topup`,
      description: 'Layanan top up game murah, pulsa, token PLN, dan tagihan digital instan.',
    },
    {
      name: 'Promo & Voucher',
      url: `${siteUrl}/deals`,
      description: 'Pusat promo hemat, flash sale, kupon diskon, dan voucher penawaran spesial.',
    },
    {
      name: 'Official Store',
      url: `${siteUrl}/official`,
      description: 'Kumpulan toko resmi terverifikasi dan produk digital original di MarketPointID.',
    },
    {
      name: 'Login MarketPointID',
      url: `${siteUrl}/login`,
      description: 'Masuk ke akun MarketPointID untuk mengakses dashboard toko dan transaksi digital.',
    },
    {
      name: 'About MarketPointID',
      url: `${siteUrl}/about`,
      description: 'Mengenal MarketPointID lebih dekat, platform produk digital terpercaya StarVale.',
    },
    {
      name: 'Contact Support',
      url: `${siteUrl}/support`,
      description: 'Pusat bantuan resmi MarketPointID Care dan layanan pelanggan 24/7.',
    },
    {
      name: 'Terms Of Service',
      url: `${siteUrl}/terms`,
      description: 'Syarat dan ketentuan layanan, aturan merchant, dan proteksi transaksi.',
    },
    {
      name: 'Privacy Policy',
      url: `${siteUrl}/privacy`,
      description: 'Kebijakan privasi dan perlindungan data pribadi pengguna MarketPointID.',
    },
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${siteUrl}/#website`,
        name: SITE_NAME,
        alternateName: ['MarketPoint', 'MarketPoint ID', 'marketpoint.id'],
        url: `${siteUrl}/`,
        inLanguage: 'id-ID',
        description: 'Marketplace produk digital, lisensi resmi, dan source code terpercaya di Indonesia.',
        publisher: {
          '@id': `${siteUrl}/#organization`,
        },
        potentialAction: {
          '@type': 'SearchAction',
          target: {
            '@type': 'EntryPoint',
            urlTemplate: `${siteUrl}/search?q={search_term_string}`,
          },
          'query-input': 'required name=search_term_string',
        },
      },
      {
        '@type': 'Organization',
        '@id': `${siteUrl}/#organization`,
        name: SITE_NAME,
        alternateName: 'MarketPoint',
        url: `${siteUrl}/`,
        logo: {
          '@type': 'ImageObject',
          '@id': `${siteUrl}/#logo`,
          url: `${siteUrl}/assets/img/search-icon-192.png`,
          contentUrl: `${siteUrl}/assets/img/search-icon-192.png`,
          width: 192,
          height: 192,
          caption: SITE_NAME,
        },
        image: {
          '@type': 'ImageObject',
          url: DEFAULT_OG_IMAGE_URL,
          width: 800,
          height: 800,
        },
        description: 'Platform marketplace produk digital terpercaya di Indonesia.',
      },
      ...sitelinks.map((item, idx) => ({
        '@type': 'SiteNavigationElement',
        '@id': `${siteUrl}/#nav-${idx + 1}`,
        name: item.name,
        description: item.description,
        url: item.url,
      })),
    ],
  };

  return (
    <html lang="id-ID" className={`${plusJakartaSans.variable} ${spaceGrotesk.variable}`} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('app_theme')||localStorage.getItem('theme')||'light';var d=t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);var r=document.documentElement;r.classList.toggle('dark',d);r.classList.toggle('light',!d);r.style.colorScheme=d?'dark':'light';}catch(e){}})();`,
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body className="font-body antialiased bg-background text-foreground overflow-x-hidden">
        <ThemeSync />
        <GoogleTranslateSync />
        <FirebaseClientProvider>
          <DeviceSessionTracker />
          <MaintenanceGuard>
            {children}
            <Toaster />
            <MarketBottomNav />
          </MaintenanceGuard>
        </FirebaseClientProvider>
        <Script
          src="https://accounts.google.com/gsi/client"
          strategy="beforeInteractive"
        />
      </body>
    </html>
  );
}
