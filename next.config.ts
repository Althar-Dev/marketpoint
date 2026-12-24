import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  /* config options here */
  poweredByHeader: false,
  async redirects() {
    return [
      {
        source: '/:path*',
        has: [
          {
            type: 'host',
            value: 'www.marketpoint.id',
          },
        ],
        destination: 'https://marketpoint.id/:path*',
        permanent: true,
      },
    ];
  },
  serverExternalPackages: ['eltherpro', 'ws', 'bufferutil', 'utf-8-validate', 'pino'],
  experimental: {
    webpackMemoryOptimizations: true,
  },
  webpack: (config, { dev, isServer }) => {
    if (dev) {
      // Prevent bloated .next/cache/*.pack.gz Gunzip ArrayBuffer allocation crashes on 8GB RAM Windows
      config.cache = false;
    }
    if (isServer) {
      const prevExternals = Array.isArray(config.externals)
        ? config.externals
        : config.externals
        ? [config.externals]
        : [];
      config.externals = [...prevExternals, 'bufferutil', 'utf-8-validate', 'ws', 'eltherpro'];
    }
    return config;
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'placehold.co',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'picsum.photos',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: '*.r2.dev',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: '*.r2.cloudflarestorage.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: '*.marketpoint.id',
        port: '',
        pathname: '/**',
      }
    ],
  },
};

export default nextConfig;
