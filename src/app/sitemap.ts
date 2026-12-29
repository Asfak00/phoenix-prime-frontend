import type { MetadataRoute } from "next";
export default function sitemap(): MetadataRoute.Sitemap { const b = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3140"; return ["", "/about", "/services", "/contact", "/join/nurse", "/join/patient"].map((p) => ({ url: b + p, priority: p ? 0.8 : 1 })); }
