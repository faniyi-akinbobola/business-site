import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Hide the Next.js "N" dev-tools indicator that floats in the corner of
  // localhost during `next dev`. It is development-only UI and never ships
  // in production builds; disabling it keeps local screenshots/reviews clean.
  devIndicators: false,
};

export default nextConfig;
