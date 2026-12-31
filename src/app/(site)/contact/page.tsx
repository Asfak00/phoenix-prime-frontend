import type { Metadata } from "next";
import { ContactForm } from "@/components/ContactForm";
import { JoinLinks } from "@/components/JoinLinks";
import { Words } from "@/components/Words";
import { getContent } from "@/content/source";
import { getJoins } from "@/server/store";

export async function generateMetadata(): Promise<Metadata> { const { contact } = await getContent(); return { title: contact.hero.title, description: contact.hero.text, alternates: { canonical: "/contact" } }; }
export default async function Contact() {
  const { contact, site } = await getContent(), c = site.contact, tel = c.phone.replace(/[^\d+]/g, ""), joins = (await getJoins());
  return (
    <section className="scene contact" data-stop="contact"><i className="shade is-side" data-veil="0.93" data-cue="-9 9" aria-hidden />
      <div className="contact-in">
        <h1 data-cue="view">{contact.hero.title}</h1>
        <p className="contact-text" data-cue="view"><Words text={contact.hero.text} /></p>
        {joins.length > 0 && <div className="contact-joins" data-cue="view"><JoinLinks joins={joins} title={site.menu.bookTitle} contact="" /></div>}
        <div className="contact-info" data-cue="view"><h2>{contact.hero.infoTitle}</h2>
          <ul>{tel && <li><a href={`tel:${tel}`}>{c.phone}</a></li>}{c.email && <li><a href={`mailto:${c.email}`}>{c.email}</a></li>}{c.address && <li><a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.address.replace(/\s*\n\s*/g, ", "))}`} rel="noreferrer" target="_blank" className="address">{c.address}</a></li>}{c.serviceArea && <li>{c.serviceArea}</li>}{c.hours && <li>{c.hours}</li>}</ul>
        </div>
        <ContactForm text={contact.form} mailTo={c.email} subject={`Message for ${site.company.name}`} />
      </div>
    </section>
  );
}
