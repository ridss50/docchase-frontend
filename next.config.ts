import path from 'node:path';
import type { NextConfig } from 'next';

// Next.js reads NEXT_PUBLIC_API_URL from docchase-frontend/.env.local by itself.

const config: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR ?? '.next',
  transpilePackages: ['@docchase/shared', '@docchase/validation'],
  // This folder is the workspace root: the shared code lives in ./packages.
  turbopack: { root: path.resolve(process.cwd()) },
  devIndicators: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
  // Portal links carry a one-time secret in the path, so they are kept out of the development log.
  logging: { incomingRequests: { ignore: [/\/portal\/request\//] } },
  env: { NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1' },
  async rewrites() {
  return [
      {
        source: '/api/v1/:path*',
        destination:
          'https://docchase-backend.onrender.com/api/v1/:path*',
      },
    ];
  },
  async headers() {
    return [
      { source: '/:path*', headers: [{ key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'X-Frame-Options', value: 'DENY' }, { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' }] },
      { source: '/portal/:path*', headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }, { key: 'X-Robots-Tag', value: 'noindex' }] },
    ];
  },
};
export default config;
