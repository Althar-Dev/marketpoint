import type { Metadata } from 'next';
import { SITE_NAME, SITE_URL, DEFAULT_OG_IMAGES, DEFAULT_OG_IMAGE_URL } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'Contact Support',
  description: 'Pusat bantuan resmi MarketPointID Care. Dapatkan solusi kendala transaksi, panduan aktivasi lisensi, bantuan pengembalian dana, dan hubungi tim support kami.',
  alternates: {
    canonical: `${SITE_URL}/support`,
  },
  openGraph: {
    title: 'Contact Support | MarketPointID Care',
    description: 'Solusi cepat untuk kendala transaksi digital, aktivasi lisensi, dan panduan toko di MarketPointID.',
    url: `${SITE_URL}/support`,
    siteName: SITE_NAME,
    locale: 'id_ID',
    type: 'website',
    images: DEFAULT_OG_IMAGES,
  },
  twitter: {
    card: 'summary',
    title: 'Contact Support | MarketPointID Care',
    description: 'Solusi cepat untuk kendala transaksi digital, aktivasi lisensi, dan panduan toko di MarketPointID.',
    images: [DEFAULT_OG_IMAGE_URL],
  },
};

export default function SupportLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
