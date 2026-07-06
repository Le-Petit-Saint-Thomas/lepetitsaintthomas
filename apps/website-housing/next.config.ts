import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  output: "standalone",
  // Hide the dev indicator overlay (also avoids a devtools pointer-capture bug)
  devIndicators: false,
  // Allow any host on the local network to load dev resources (e.g. phone testing over Wi-Fi)
  allowedDevOrigins: ["192.168.1.*"],
};

export default withNextIntl(nextConfig);
