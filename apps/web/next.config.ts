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
  // NEXT_OUTPUT=standalone produces a self-contained server bundle (used by the staging preview build).
  ...(process.env.NEXT_OUTPUT === 'standalone'
    ? { output: 'standalone' as const, outputFileTracingRoot: path.resolve(__dirname, '../..') }
    : {}),
  serverExternalPackages: ['@doctordm/database', 'pg', '@prisma/adapter-pg'],
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
