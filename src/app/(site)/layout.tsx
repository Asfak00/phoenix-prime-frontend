import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { Opening } from "@/components/Opening";
import { Stage } from "@/components/Stage";
import { getContent } from "@/content/source";
import { getJoins } from "@/server/store";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const { site } = await getContent(), { company, contact, opening } = site, joins = (await getJoins());
  const org = { "@context": "https://schema.org", "@type": "Organization", name: company.legalName || company.name, logo: company.logo.src || undefined, email: contact.email || undefined, telephone: contact.phone || undefined, address: contact.address.replace(/\s*\n\s*/g, ", ") || undefined, areaServed: contact.serviceArea || undefined, slogan: company.tagline || undefined, url: process.env.NEXT_PUBLIC_SITE_URL };
  return (
    <>
      {opening.on && <Opening hours={opening.hours} skip={opening.skip} />}
      <a className="skip" href="#main">Skip to content</a>
      <Stage />
      <Header site={site} joins={joins} />
      <main id="main">{children}</main>
      <Footer site={site} joins={joins} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(org).replace(/</g, "\\u003c") }} />
    </>
  );
}
