import type { Metadata } from 'next';
import { SITE_NAME, SITE_URL, DEFAULT_OG_IMAGES, DEFAULT_OG_IMAGE_URL } from '@/lib/seo';

export const metadata: Metadata = {
  title: {
    absolute: 'About MarketPointID',
  },
  description: 'Mengenal MarketPointID lebih dekat. Platform marketplace produk digital, software original, lisensi resmi, source code developer, dan top up digital terpercaya oleh StarVale Technology Solution.',
  alternates: {
    canonical: `${SITE_URL}/about`,
  },
  openGraph: {
    title: 'About MarketPointID | Marketplace Produk Digital Indonesia',
    description: 'Pelajari visi, misi, dan ekosistem transaksi produk digital aman di MarketPointID.',
    url: `${SITE_URL}/about`,
    siteName: SITE_NAME,
    locale: 'id_ID',
    type: 'website',
    images: DEFAULT_OG_IMAGES,
  },
  twitter: {
    card: 'summary',
    title: 'About MarketPointID | Marketplace Produk Digital Indonesia',
    description: 'Platform marketplace produk digital, lisensi resmi, dan source code terpercaya di Indonesia.',
    images: [DEFAULT_OG_IMAGE_URL],
  },
};

export default function AboutLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
