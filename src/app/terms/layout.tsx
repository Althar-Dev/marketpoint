import type { Metadata } from 'next';
import { SITE_NAME, SITE_URL, DEFAULT_OG_IMAGES, DEFAULT_OG_IMAGE_URL } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'Terms Of Service',
  description: 'Pedoman lengkap Ketentuan Layanan (Terms of Service), aturan transaksi produk digital, dan kebijakan perlindungan pengguna di MarketPointID.',
  alternates: {
    canonical: `${SITE_URL}/terms`,
  },
  openGraph: {
    title: 'Terms Of Service | MarketPointID',
    description: 'Panduan transparansi transaksi, aturan merchant, dan FAQ platform MarketPointID.',
    url: `${SITE_URL}/terms`,
    siteName: SITE_NAME,
    locale: 'id_ID',
    type: 'website',
    images: DEFAULT_OG_IMAGES,
  },
  twitter: {
    card: 'summary',
    title: 'Terms Of Service | MarketPointID',
    description: 'Panduan transparansi transaksi, aturan merchant, dan FAQ platform MarketPointID.',
    images: [DEFAULT_OG_IMAGE_URL],
  },
};

export default function TermsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
