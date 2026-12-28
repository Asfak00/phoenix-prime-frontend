import type { Metadata } from "next";
import Link from "next/link";
import { Closing, Mission, Photo, Team, Why } from "@/components/Sections";
import { getContent, getTeam } from "@/content/source";

export async function generateMetadata(): Promise<Metadata> { const { about } = await getContent(); return { title: about.hero.title, description: about.hero.text[0]?.slice(0, 160), alternates: { canonical: "/about" } }; }
export default async function About() {
  const [{ about, mission, home }, team] = await Promise.all([getContent(), getTeam()]), [lead, ...more] = about.hero.text;
  return (
    <>
      <section className="open-hero is-about" data-stop="about"><div className="open-in"><h1>{about.hero.title}</h1><div className="slab"><p>{lead}</p><Link href="/contact" className="btn btn-ember">{about.hero.button}</Link></div></div></section>
      {more.length > 0 && <section className="intro" data-band><div className="intro-text">{more.map((p) => <p key={p} data-reveal="fill">{p}</p>)}</div><Photo img={about.hero.photo} sizes="(max-width: 859px) 100vw, 46vw" from="right" className="intro-photo" /></section>}
      <Mission data={mission} />
      <Why data={mission} />
      <Team title={about.team.title} people={team} />
      <Closing data={home.closing} />
    </>
  );
}
