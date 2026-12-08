import { config } from 'dotenv';
import path from 'node:path';
import type { NextConfig } from 'next';

// Share the repository-root .env (DATABASE_URL, API_BASE_URL) with the web app in development.
config({ path: path.resolve(__dirname, '../../.env'), quiet: true });

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self)' },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // PRD 4.2–4.7 URLs end in a slash.
  trailingSlash: true,
  transpilePackages: ['@doctordm/ui'],
  serverExternalPackages: ['@doctordm/database', 'pg', '@prisma/adapter-pg'],
  // The browser talks to the API through the web origin, so the session cookie is first-party
  // and same-site, and no CORS is needed.
  async rewrites() {
    const api = process.env.API_BASE_URL ?? 'http://localhost:4000/api/v1';
    return [{ source: '/api/v1/:path*', destination: `${api}/:path*` }];
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
