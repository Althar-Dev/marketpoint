import type { Metadata } from 'next';
import { TopUpClientWrapper } from './topup-client-wrapper';
import { SITE_NAME, SITE_URL, DEFAULT_OG_IMAGES, DEFAULT_OG_IMAGE_URL } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'Top Up & Tagihan',
  description: 'Layanan top up game murah, pulsa all operator, token listrik PLN, e-wallet, dan pembayaran tagihan digital instan di MarketPointID.',
  alternates: {
    canonical: `${SITE_URL}/topup`,
  },
  openGraph: {
    title: 'Top Up & Tagihan | MarketPointID',
    description: 'Top up game, pulsa, dan tagihan digital termurah dengan proses otomatis 24 jam.',
    url: `${SITE_URL}/topup`,
    siteName: SITE_NAME,
    locale: 'id_ID',
    type: 'website',
    images: DEFAULT_OG_IMAGES,
  },
  twitter: {
    card: 'summary',
    title: 'Top Up & Tagihan | MarketPointID',
    description: 'Top up game, pulsa, dan tagihan digital termurah dengan proses otomatis 24 jam.',
    images: [DEFAULT_OG_IMAGE_URL],
  },
};

export default function TopUpLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <TopUpClientWrapper>{children}</TopUpClientWrapper>;
}
