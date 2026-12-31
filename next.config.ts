import type { NextConfig } from "next";

/** Set CONTENT_IMAGE_HOST when your REST API sends pictures from another address, for example cdn.example.com */
const imageHost = process.env.CONTENT_IMAGE_HOST;

const config: NextConfig = {
  async rewrites() { return [{ source: "/api/:path*", destination: (process.env.PHP_API_URL || "http://127.0.0.1:8000") + "/api/:path*" }]; },
  poweredByHeader: false,
  devIndicators: false,
  images: { formats: ["image/avif", "image/webp"], localPatterns: [{ pathname: "/photos/**" }, { pathname: "/brand/**" }], remotePatterns: imageHost ? [{ protocol: "https", hostname: imageHost }] : [] },
  async headers() {
    return [
      { source: "/(.*)", headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ] },
      { source: "/world/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    ];
  },
};
export default config;
