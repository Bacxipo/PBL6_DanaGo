import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Vercel tự quản lý output serverless; chỉ bật standalone khi build Docker
  output: process.env.VERCEL ? undefined : "standalone",
  allowedDevOrigins: ["192.168.205.1", "localhost:3000"],
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**",
      },
    ],
  },
};

export default nextConfig;
