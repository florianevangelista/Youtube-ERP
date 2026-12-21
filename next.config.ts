import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Authenticated, per-brand app: every screen is rendered per request.
  // Cache Components / Partial Prefetching are left off on purpose.
  cacheComponents: false,
  partialPrefetching: false,
  // Prompt files are read from disk at runtime by runPrompt().
  outputFileTracingIncludes: {
    "/**": ["./prompts/**/*.md"],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "25mb",
    },
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "i.ytimg.com" },
      { protocol: "https", hostname: "*.cdninstagram.com" },
      { protocol: "https", hostname: "*.tiktokcdn.com" },
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
