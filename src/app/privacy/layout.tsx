import type { Metadata } from 'next';
import { SITE_NAME, SITE_URL, DEFAULT_OG_IMAGES, DEFAULT_OG_IMAGE_URL } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'Kebijakan Privasi dan Perlindungan Data Pribadi MarketPointID. Pelajari bagaimana kami mengumpulkan, mengamankan, dan memproses data Anda sesuai UU PDP.',
  alternates: {
    canonical: `${SITE_URL}/privacy`,
  },
  openGraph: {
    title: 'Privacy Policy | MarketPointID',
    description: 'Komitmen perlindungan data pribadi pengguna, pembeli, dan mitra merchant di ekosistem MarketPointID.',
    url: `${SITE_URL}/privacy`,
    siteName: SITE_NAME,
    locale: 'id_ID',
    type: 'website',
    images: DEFAULT_OG_IMAGES,
  },
  twitter: {
    card: 'summary',
    title: 'Privacy Policy | MarketPointID',
    description: 'Komitmen perlindungan data pribadi pengguna, pembeli, dan mitra merchant di ekosistem MarketPointID.',
    images: [DEFAULT_OG_IMAGE_URL],
  },
};

export default function PrivacyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
