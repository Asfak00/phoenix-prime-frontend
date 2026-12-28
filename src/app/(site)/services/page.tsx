import type { Metadata } from "next";
import Link from "next/link";
import { DayWalk } from "@/components/DayWalk";
import { Closing, Team, Why } from "@/components/Sections";
import { getContent, getServices, getTeam } from "@/content/source";

export async function generateMetadata(): Promise<Metadata> { const { services, home } = await getContent(); return { title: home.services.title, description: services.hero.text, alternates: { canonical: "/services" } }; }
export default async function Services() {
  const [{ services, mission, home, about }, list, team] = await Promise.all([getContent(), getServices(), getTeam()]);
  return (
    <>
      <section className="open-hero" data-stop="open"><div className="open-in"><h1>{services.hero.title}</h1><div className="slab"><p>{services.hero.text}</p><ul className="quick" aria-label={home.services.title}>{list.map((s) => <li key={s.id}><a href={`#${s.room}`}>{s.title}</a></li>)}</ul><Link href="/contact" className="btn btn-ember">{services.hero.button}</Link></div></div></section>
      {list.length > 0 && <DayWalk title={home.services.title} services={list} button={services.hero.button} light={home.services.light} short heading="h2" />}
      <Why data={mission} />
      <Team title={about.team.title} people={team} />
      <Closing data={home.closing} />
    </>
  );
}
