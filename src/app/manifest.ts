import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'MarketPointID',
    short_name: 'MarketPointID',
    description:
      'Platform marketplace produk digital terpercaya di Indonesia. Beli software original, lisensi lifetime, source code aplikasi, hosting VPS, dan top up digital.',
    start_url: '/',
    display: 'standalone',
    background_color: '#0A0A0A',
    theme_color: '#00AA5B',
    icons: [
      {
        src: '/assets/img/search-icon-48.png',
        sizes: '48x48',
        type: 'image/png',
      },
      {
        src: '/assets/img/search-icon-96.png',
        sizes: '96x96',
        type: 'image/png',
      },
      {
        src: '/assets/img/search-icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/favicon.ico',
        sizes: '256x256',
        type: 'image/x-icon',
      },
    ],
  };
}
