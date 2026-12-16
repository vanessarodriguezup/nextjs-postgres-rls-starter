import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // `pg` is a Node-only driver; keep it out of the server bundle.
  serverExternalPackages: ['pg'],
  // ESLint runs as its own CI step (pnpm lint) with a flat config.
  eslint: { ignoreDuringBuilds: true },
};

export default nextConfig;
