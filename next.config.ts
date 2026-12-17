import type { NextConfig } from "next";

// Every screen in Beauty CRM is personal (it depends on who is logged in), so the
// app renders on each request. Cache Components stay off for the prototype.
const nextConfig: NextConfig = {
  cacheComponents: false,
  // Photos are shrunk on the phone to about 250 KB; leave room for the thumbnail.
  experimental: {
    serverActions: { bodySizeLimit: "3mb" },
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
