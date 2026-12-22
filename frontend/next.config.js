// NEXT_LOW_MEMORY_BUILD=1 (set on Render, whose build machine has 8 GB) trades
// build speed for memory: one static-generation worker, webpack's memory
// optimizations, and no in-build typecheck (run `npm run type-check` instead).
const lowMemoryBuild = process.env.NEXT_LOW_MEMORY_BUILD === '1';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Emit a self-contained server (.next/standalone/server.js) so the Docker
  // runtime image stays small and boots with a few hundred MB — the heavy part
  // is the build (~7GB), which runs in CI, not on the Render runtime box.
  output: 'standalone',
  images: {
    remotePatterns: [{ protocol: 'http', hostname: 'localhost' }],
  },
  env: {
    // Domain (NestJS) backend base URL, including the /api/v1 global prefix.
    // With API_PROXY_TARGET set, point this at the frontend's own origin
    // (e.g. https://app.acme.com/api/v1) so the browser never leaves it.
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1',
  },
  // Same-origin API: when API_PROXY_TARGET (the backend's base URL, without
  // /api/v1) is set at build time, /api/v1/* on this server is proxied to
  // the backend. The auth cookies are then first-party on the frontend's
  // host, which works on every hosting layout, including two hosts on
  // different sites (Render's *.onrender.com) where browsers refuse
  // third-party cookies. See backend/src/modules/auth/auth-cookies.ts.
  async rewrites() {
    const target = (process.env.API_PROXY_TARGET || '').trim().replace(/\/+$/, '');
    if (!target) return [];
    if (!/^https?:\/\//.test(target)) {
      throw new Error(`API_PROXY_TARGET must be an http(s) URL, got "${target}"`);
    }
    return [{ source: '/api/v1/:path*', destination: `${target}/api/v1/:path*` }];
  },
  experimental: {
    // Load each page's server code on first request, not all ~1,700 at boot:
    // preloading them needs more heap than a 512 MB instance has.
    preloadEntriesOnStart: false,
    // Proxied API calls (API_PROXY_TARGET) are cut after this; Next's own
    // default is 30 s, too short for reports and exports.
    proxyTimeout: Number(process.env.API_PROXY_TIMEOUT_MS) || 120000,
    ...(lowMemoryBuild ? { cpus: 1, webpackMemoryOptimizations: true } : {}),
  },
  eslint: {
    // ESLint is run separately; keep it out of the production build to avoid
    // failing on style-only lint rules. Typecheck IS enforced (below).
    ignoreDuringBuilds: true,
  },
  typescript: {
    // Typecheck is now clean (npx tsc --noEmit → 0 errors); enforce it in the build.
    // Skipped only in a low-memory build.
    ignoreBuildErrors: lowMemoryBuild,
  },
}

module.exports = nextConfig
