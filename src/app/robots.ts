import { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/seo';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: [
          '/',
          '/topup',
          '/promo',
          '/login',
          '/about',
          '/support',
          '/terms',
          '/privacy',
          '/deals',
          '/official',
          '/search',
          '/blog',
          '/seller-edu',
          '/documentations',
          '/products/*',
        ],
        disallow: [
          '/api/',
          '/admin/',
          '/my-shop/',
          '/checkout/',
          '/wallet/',
          '/settings/',
          '/transactions/',
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
