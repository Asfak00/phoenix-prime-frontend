import type { Metadata } from "next";
import { DayWalk } from "@/components/DayWalk";
import { JoinLinks } from "@/components/JoinLinks";
import { Closing, Team, Why } from "@/components/Sections";
import { Words } from "@/components/Words";
import { getContent, getServices, getTeam } from "@/content/source";
import { getJoins } from "@/server/store";

export async function generateMetadata(): Promise<Metadata> { const { services, home } = await getContent(); return { title: home.services.title, description: services.hero.text, alternates: { canonical: "/services" } }; }
export default async function Services() {
  const joins = (await getJoins()), [{ services, mission, home, about, site }, list, team] = await Promise.all([getContent(), getServices(), getTeam()]);
  return (
    <>
      <section className="scene open-hero" data-stop="open"><div className="hold titled"><i className="shade is-low" data-veil="0.95" data-low="1" data-high="0.8" data-cue="-9 0.9" aria-hidden />
        <h1 data-cue="-9 0.84"><Words text={services.hero.title} /></h1>
        <div className="low is-wide" data-cue="-9 0.84"><div><p><Words text={services.hero.text} /></p><JoinLinks joins={joins} title={site.menu.bookTitle} contact={services.hero.button} /></div><ul className="quick" aria-label={home.services.title}>{list.map((s) => <li key={s.id}><a href={`#${s.room}`} data-show={s.room}>{s.title}</a></li>)}</ul></div>
      </div></section>
      {list.length > 0 && <DayWalk title={home.services.title} services={list} button={services.hero.button} light={home.services.light} short heading="h2" />}
      <Why data={mission} />
      <Team title={about.team.title} people={team} />
      <Closing data={home.closing} joins={joins} book={site.menu.bookTitle} />
    </>
  );
}
