import type { Metadata } from 'next';
import { SITE_NAME, SITE_URL, DEFAULT_OG_IMAGES, DEFAULT_OG_IMAGE_URL } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'Pusat Edukasi Seller',
  description: 'Panduan lengkap dan akademi resmi penjual MarketPointID. Pelajari cara membuka toko, upload produk digital, otomasi lisensi, strategi penjualan, dan manajemen payout.',
  alternates: {
    canonical: `${SITE_URL}/seller-edu`,
  },
  openGraph: {
    title: 'Pusat Edukasi Seller | MarketPointID',
    description: 'Tingkatkan omset toko produk digital Anda dengan panduan dan strategi resmi dari MarketPointID.',
    url: `${SITE_URL}/seller-edu`,
    siteName: SITE_NAME,
    locale: 'id_ID',
    type: 'website',
    images: DEFAULT_OG_IMAGES,
  },
  twitter: {
    card: 'summary',
    title: 'Pusat Edukasi Seller | MarketPointID',
    description: 'Tingkatkan omset toko produk digital Anda dengan panduan dan strategi resmi dari MarketPointID.',
    images: [DEFAULT_OG_IMAGE_URL],
  },
};

export default function SellerEduLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
