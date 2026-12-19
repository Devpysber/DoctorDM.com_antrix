import { config } from 'dotenv';
import path from 'node:path';
import type { NextConfig } from 'next';

// When the native SWC binary cannot load (e.g. hosts with an old glibc), Next compiles this
// file as an ES module, where __dirname does not exist. `next build` runs from apps/web.
const appDir = typeof __dirname === 'undefined' ? process.cwd() : __dirname;

// Share the repository-root .env (DATABASE_URL, API_BASE_URL) with the web app in development.
config({ path: path.resolve(appDir, '../../.env'), quiet: true });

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
  // NEXT_OUTPUT=standalone produces a self-contained server bundle (used by the staging preview build).
  ...(process.env.NEXT_OUTPUT === 'standalone'
    ? { output: 'standalone' as const, outputFileTracingRoot: path.resolve(appDir, '../..') }
    : {}),
  serverExternalPackages: ['@doctordm/database', 'pg', '@prisma/adapter-pg'],
  // The browser talks to the API through the web origin, so the session cookie is first-party
  // and same-site, and no CORS is needed.
  // Short, easy-to-say addresses for posters, WhatsApp messages and ads.
  async redirects() {
    return [
      { source: '/for-doctors', destination: '/professionals/', permanent: true },
      { source: '/doctors', destination: '/professionals/', permanent: true },
      { source: '/get-listed', destination: '/claim-profile/new/', permanent: true },
      { source: '/register', destination: '/signup/', permanent: true },
      { source: '/for-clinics', destination: '/institutions/', permanent: true },
      { source: '/for-hospitals', destination: '/institutions/', permanent: true },
      { source: '/claim', destination: '/claim-profile/', permanent: true },
      { source: '/invite', destination: '/account/invite/', permanent: true },
      // Emails say "manage it from your dashboard": the account page links the right one.
      { source: '/dashboard', destination: '/account/', permanent: false },
    ];
  },
  async rewrites() {
    const api = process.env.API_BASE_URL ?? 'http://localhost:4000/api/v1';
    return [{ source: '/api/v1/:path*', destination: `${api}/:path*` }];
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
