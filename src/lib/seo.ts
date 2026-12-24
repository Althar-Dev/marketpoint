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

/**
 * WhatsApp's og:image crawler strictly rejects images > 300 KB.
 * For product/shop images hosted on our CDN/R2, route through Next.js's built-in
 * image optimizer at w=640&q=75 so multi-MB PNGs become ~100–170 KB (< 300 KB).
 */
export function buildWhatsAppSafeOgImageUrl(rawUrl?: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return DEFAULT_OG_IMAGE_URL;

  const absolute = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `${SITE_URL}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;

  if (absolute === DEFAULT_OG_IMAGE_URL || absolute.includes('/_next/image?')) {
    return absolute;
  }

  try {
    const parsed = new URL(absolute);
    const host = parsed.hostname.toLowerCase();
    const isOptimizableHost =
      host === 'marketpoint.id' ||
      host.endsWith('.marketpoint.id') ||
      host.endsWith('.r2.dev') ||
      host.endsWith('.r2.cloudflarestorage.com');

    if (isOptimizableHost) {
      return `${SITE_URL}/_next/image?url=${encodeURIComponent(absolute)}&w=640&q=75`;
    }
  } catch {
    return DEFAULT_OG_IMAGE_URL;
  }

  return absolute;
}
