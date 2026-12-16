import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.join(__dirname),
  serverExternalPackages: ["playwright", "pngjs", "cheerio", "fflate", "jpeg-js"],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
