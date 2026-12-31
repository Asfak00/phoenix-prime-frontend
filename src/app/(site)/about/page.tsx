import type { Metadata } from "next";
import { JoinLinks } from "@/components/JoinLinks";
import { Closing, Float, Mission, Team, Why } from "@/components/Sections";
import { Words } from "@/components/Words";
import { getContent, getTeam } from "@/content/source";
import { getJoins } from "@/server/store";

export async function generateMetadata(): Promise<Metadata> { const { about } = await getContent(); return { title: about.hero.title, description: about.hero.text[0]?.slice(0, 160), alternates: { canonical: "/about" } }; }
export default async function About() {
  const joins = (await getJoins()), [{ about, mission, home, site }, team] = await Promise.all([getContent(), getTeam()]), [lead, ...more] = about.hero.text;
  return (
    <>
      <section className="scene about" data-stop="about" style={{ height: more.length ? undefined : "200svh" }}><div className="hold titled"><i className="shade is-low" data-veil="0.92" data-low="1" data-high="0.66" data-cue="-9 0.35s" aria-hidden />
        <h1 data-cue="-9 0.42"><Words text={about.hero.title} /></h1><div className="low" data-cue="-9 0.42"><p><Words text={lead ?? ""} /></p><JoinLinks joins={joins} title={site.menu.bookTitle} contact={about.hero.button} /></div>
        {more.length > 0 && <div className="more"><Float img={about.hero.photo} sizes="(max-width: 859px) 80vw, 40vw" cue="0.42 0.5s" far={9} drift={0.5} className="float-more" /><div className="more-text" data-cue="0.48 0.4s">{more.map((p, i) => <p key={p}><Words text={p} from={i * 12} /></p>)}</div></div>}
      </div></section>
      <Mission data={mission} />
      <Why data={mission} />
      <Team title={about.team.title} people={team} />
      <Closing data={home.closing} joins={joins} book={site.menu.bookTitle} />
    </>
  );
}
