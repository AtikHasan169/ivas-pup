import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 👇 Stop the build from failing on Linting errors
  eslint: {
    ignoreDuringBuilds: true,
  },
  // 👇 Stop the build from failing on TypeScript errors
  typescript: {
    ignoreBuildErrors: true,
  },
  // 👇 Allow external packages if needed
  serverExternalPackages: ["puppeteer-core", "@sparticuz/chromium-min"],
};

export default nextConfig;
