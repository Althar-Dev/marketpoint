import type { Metadata } from 'next';
import { SITE_NAME, SITE_URL, DEFAULT_OG_IMAGES, DEFAULT_OG_IMAGE_URL } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'Promo & Voucher',
  description: 'Pusat promo hemat, kupon diskon, voucher pengguna baru, dan penawaran spesial produk digital di MarketPointID.',
  alternates: {
    canonical: `${SITE_URL}/promo`,
  },
  openGraph: {
    title: 'Promo & Voucher | MarketPointID',
    description: 'Temukan kode voucher diskon dan penawaran hemat produk digital di MarketPointID.',
    url: `${SITE_URL}/promo`,
    siteName: SITE_NAME,
    locale: 'id_ID',
    type: 'website',
    images: DEFAULT_OG_IMAGES,
  },
  twitter: {
    card: 'summary',
    title: 'Promo & Voucher | MarketPointID',
    description: 'Temukan kode voucher diskon dan penawaran hemat produk digital di MarketPointID.',
    images: [DEFAULT_OG_IMAGE_URL],
  },
};

export default function PromoLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
