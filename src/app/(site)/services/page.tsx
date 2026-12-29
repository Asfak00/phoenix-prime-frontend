import type { Metadata } from "next";
import Link from "next/link";
import { DayWalk } from "@/components/DayWalk";
import { Closing, Team, Why } from "@/components/Sections";
import { Words } from "@/components/Words";
import { getContent, getServices, getTeam } from "@/content/source";

export async function generateMetadata(): Promise<Metadata> { const { services, home } = await getContent(); return { title: home.services.title, description: services.hero.text, alternates: { canonical: "/services" } }; }
export default async function Services() {
  const [{ services, mission, home, about }, list, team] = await Promise.all([getContent(), getServices(), getTeam()]);
  return (
    <>
      <section className="scene open-hero" data-stop="open"><div className="hold titled"><i className="shade is-low" data-veil="0.95" data-low="1" data-cue="-9 0.9" aria-hidden />
        <h1 data-ink data-cue="-9 0.84" data-far="10">{services.hero.title}</h1>
        <div className="low is-wide" data-cue="-9 0.84"><div><p><Words text={services.hero.text} /></p><Link href="/contact" className="btn btn-ember">{services.hero.button}</Link></div><ul className="quick" aria-label={home.services.title}>{list.map((s) => <li key={s.id}><a href={`#${s.room}`} data-show={s.room}>{s.title}</a></li>)}</ul></div>
      </div></section>
      {list.length > 0 && <DayWalk title={home.services.title} services={list} button={services.hero.button} light={home.services.light} short heading="h2" />}
      <Why data={mission} />
      <Team title={about.team.title} people={team} />
      <Closing data={home.closing} />
    </>
  );
}
