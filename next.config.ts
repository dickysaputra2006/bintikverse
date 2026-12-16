import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  // Di GitHub Pages situs ada di subfolder /nama-repo; di lokal kosong.
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || "",
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
