import type { Metadata } from 'next';
import { SITE_NAME, SITE_URL, DEFAULT_OG_IMAGES, DEFAULT_OG_IMAGE_URL } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'Blog',
  description: 'Artikel, panduan jualan produk digital, update teknologi, dan tips seputar software serta lisensi resmi di MarketPointID.',
  alternates: {
    canonical: `${SITE_URL}/blog`,
  },
  openGraph: {
    title: 'Blog | MarketPointID',
    description: 'Wawasan terkini seputar produk digital, teknologi developer, dan panduan seller.',
    url: `${SITE_URL}/blog`,
    siteName: SITE_NAME,
    locale: 'id_ID',
    type: 'website',
    images: DEFAULT_OG_IMAGES,
  },
  twitter: {
    card: 'summary',
    title: 'Blog | MarketPointID',
    description: 'Wawasan terkini seputar produk digital, teknologi developer, dan panduan seller.',
    images: [DEFAULT_OG_IMAGE_URL],
  },
};

export default function BlogLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
