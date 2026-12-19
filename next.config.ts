import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained server build for the Cloud Run container (see Dockerfile).
  output: "standalone",
  // PGlite (local dev database) ships WASM; keep it out of the server bundle.
  serverExternalPackages: ["@electric-sql/pglite"],
  // Ship PGlite in the container: restore tests run in a throwaway in-memory database.
  outputFileTracingIncludes: {
    "/**": ["./node_modules/@electric-sql/pglite/**/*"],
  },
  // imor.co.uk is served through a Cloudflare Worker that forwards to Cloud Run
  // (see cloudflare/proxy-worker.js), so trust it for form submissions.
  experimental: {
    serverActions: {
      allowedOrigins: ["imor.co.uk", "www.imor.co.uk"],
    },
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
