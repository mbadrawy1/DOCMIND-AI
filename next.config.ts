import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: '20mb',
    },
  },
  // Keep pdf-parse and pdfjs-dist out of the server bundle. They use
  // dynamic require() calls and ship binary assets that break when
  // bundled by webpack/turbopack (this is what caused "Failed to parse PDF"
  // in production on Netlify).
  serverExternalPackages: ['pdf-parse', 'pdfjs-dist'],
  // Empty turbopack config to silence webpack migration warning
  turbopack: {},
};

export default nextConfig;
