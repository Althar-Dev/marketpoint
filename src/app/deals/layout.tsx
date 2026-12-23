import type { Metadata } from 'next';
import { SITE_NAME, SITE_URL, DEFAULT_OG_IMAGES, DEFAULT_OG_IMAGE_URL } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'MarketPoint Deals',
  description: 'Serbu penawaran flash sale dan kode voucher produk digital terbaik dengan diskon eksklusif dan kuota terbatas dari merchant resmi MarketPointID.',
  alternates: {
    canonical: `${SITE_URL}/deals`,
  },
  openGraph: {
    title: 'MarketPoint Deals | Flash Sale & Voucher Diskon',
    description: 'Diskon kilat dan voucher hemat produk digital pilihan setiap hari dengan kuota terbatas.',
    url: `${SITE_URL}/deals`,
    siteName: SITE_NAME,
    locale: 'id_ID',
    type: 'website',
    images: DEFAULT_OG_IMAGES,
  },
  twitter: {
    card: 'summary',
    title: 'MarketPoint Deals | Flash Sale & Voucher Diskon',
    description: 'Diskon kilat dan voucher hemat produk digital pilihan setiap hari dengan kuota terbatas.',
    images: [DEFAULT_OG_IMAGE_URL],
  },
};

export default function DealsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
