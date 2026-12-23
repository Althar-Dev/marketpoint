import type { Metadata } from 'next';
import { SITE_NAME, SITE_URL, DEFAULT_OG_IMAGES, DEFAULT_OG_IMAGE_URL } from '@/lib/seo';

export const metadata: Metadata = {
  title: {
    absolute: 'Login MarketPointID',
  },
  description: 'Masuk ke akun MarketPointID Anda untuk mengakses dashboard toko, mengelola lisensi produk, dan transaksi digital dengan aman.',
  alternates: {
    canonical: `${SITE_URL}/login`,
  },
  openGraph: {
    title: 'Login MarketPointID | Akses Akun & Toko Digital',
    description: 'Masuk ke akun MarketPointID Anda untuk mengelola transaksi, pesanan, dan toko digital.',
    url: `${SITE_URL}/login`,
    siteName: SITE_NAME,
    locale: 'id_ID',
    type: 'website',
    images: DEFAULT_OG_IMAGES,
  },
  twitter: {
    card: 'summary',
    title: 'Login MarketPointID | Akses Akun & Toko Digital',
    description: 'Masuk ke akun MarketPointID Anda untuk mengelola transaksi, pesanan, dan toko digital.',
    images: [DEFAULT_OG_IMAGE_URL],
  },
};

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
