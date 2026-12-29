import type { MetadataRoute } from "next";
export default function robots(): MetadataRoute.Robots { const b = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3140"; return { rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api"] }, sitemap: `${b}/sitemap.xml` }; }
