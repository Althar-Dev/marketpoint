import type { Metadata } from 'next';

const rawEnvUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();

// Pastikan URL produksi tidak pernah jatuh ke localhost saat build/SSR produksi
export const SITE_URL =
  rawEnvUrl &&
  !(process.env.NODE_ENV === 'production' && /localhost|127\.0\.0\.1/i.test(rawEnvUrl))
    ? rawEnvUrl.replace(/\/+$/, '')
    : 'https://marketpoint.id';

export const SITE_NAME = 'MarketPointID';

export const DEFAULT_OG_IMAGE_URL = `${SITE_URL}/assets/img/icon-og.jpg`;

export const DEFAULT_OG_IMAGES: NonNullable<Metadata['openGraph']>['images'] = [
  {
    url: DEFAULT_OG_IMAGE_URL,
    secureUrl: DEFAULT_OG_IMAGE_URL,
    width: 800,
    height: 800,
    type: 'image/jpeg',
    alt: 'MarketPointID - Marketplace Produk Digital Terpercaya di Indonesia',
  },
];
