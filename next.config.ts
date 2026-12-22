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
  experimental: {
    agentUpgrade: false,
    // The /api/v1 rewrite buffers request bodies and cuts them off at 10 MB by default.
    // Uploads go up to 25 MB, plus the multipart envelope and form fields.
    proxyClientMaxBodySize: '30mb',
    // Proxied requests time out after 30 s by default. A 25 MB upload on a slow connection,
    // a large ZIP export or a backend waking from sleep on Render can each take longer.
    proxyTimeout: 120_000,
  },
  // Portal links carry a one-time secret in the path, so they are kept out of the development log.
  logging: { incomingRequests: { ignore: [/\/portal\/request\//] } },
  env: { NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1' },
  // The browser calls /api/v1 on this site and Next.js forwards it, so the session cookie stays first-party.
  // BACKEND_ORIGIN is read on the server only and never reaches the browser.
  async rewrites() {
    const backend = (process.env.BACKEND_ORIGIN ?? 'https://docchase-backend.onrender.com').replace(/\/+$/, '');
    return [{ source: '/api/v1/:path*', destination: `${backend}/api/v1/:path*` }];
  },
  async headers() {
    return [
      { source: '/:path*', headers: [{ key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'X-Frame-Options', value: 'DENY' }, { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' }] },
      { source: '/portal/:path*', headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }, { key: 'X-Robots-Tag', value: 'noindex' }] },
    ];
  },
};
export default config;
