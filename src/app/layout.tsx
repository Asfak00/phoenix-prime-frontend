import type { Metadata, Viewport } from "next";
import { Archivo, Atkinson_Hyperlegible_Next } from "next/font/google";
import { getContent } from "@/content/source";
import "./globals.css";

const display = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-display", display: "swap" });
const text = Atkinson_Hyperlegible_Next({ subsets: ["latin"], variable: "--font-text", display: "swap", adjustFontFallback: false });

/** Pages are ready-made files. When someone visits, they are made again in the background, at most once a minute, so new content from the API shows by itself. */
export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const { site } = await getContent(), base = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3140", image = site.seo.shareImage.src;
  return { metadataBase: new URL(base), title: { default: site.seo.title, template: `%s | ${site.company.name}` }, description: site.seo.description, icons: { icon: "/brand/icon.png", apple: "/brand/icon.png" }, openGraph: { type: "website", siteName: site.company.name, title: site.seo.title, description: site.seo.description, images: image ? [image] : undefined } };
}
export const viewport: Viewport = { themeColor: "#2e0a3a", width: "device-width", initialScale: 1 };
export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="en" suppressHydrationWarning className={`${display.variable} ${text.variable}`}><body>{children}</body></html>;
}
