import Image from "next/image";
import Link from "next/link";
import type { SiteContent } from "@/content/types";
import type { Join } from "@/server/store";

export function Footer({ site, joins }: { site: SiteContent["site"]; joins: Join[] }) {
  const { company, contact, menu } = site, tel = contact.phone.replace(/[^\d+]/g, "");
  return (
    <footer className="foot">
      {company.logo.src && <Image className="foot-logo" src={company.logo.src} alt={company.logo.alt || company.legalName} width={900} height={916} sizes="(max-width: 860px) 70vw, 380px" />}
      <div className="foot-main">
        <p className="foot-tag">{company.tagline}</p>
        {contact.email && <a className="foot-mail" href={`mailto:${contact.email}`}>{contact.email}</a>}
        {tel && <a className="foot-mail" href={`tel:${tel}`}>{contact.phone}</a>}
        {(contact.address || contact.serviceArea || contact.hours) && <div className="foot-info">{contact.address && <address>{contact.address}</address>}{contact.serviceArea && <p>{contact.serviceArea}</p>}{contact.hours && <p>{contact.hours}</p>}</div>}
        <nav aria-label="Footer"><ul>{menu.links.map((l) => <li key={l.href + l.label}><Link href={l.href}>{l.label}</Link></li>)}{joins.map((j) => <li key={j.kind}><Link href={`/join/${j.kind}`}>{j.label}</Link></li>)}</ul></nav>
        <p className="foot-legal">© {new Date().getFullYear()} {(company.legalName || company.name).replace(/\.$/, "")}. {company.rights}</p>
      </div>
    </footer>
  );
}
