import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained server build for the Cloud Run container (see Dockerfile).
  output: "standalone",
  // PGlite (local dev database) ships WASM; keep it out of the server bundle.
  serverExternalPackages: ["@electric-sql/pglite"],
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
