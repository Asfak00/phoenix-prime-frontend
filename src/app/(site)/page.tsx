import Link from "next/link";
import { DayWalk } from "@/components/DayWalk";
import { Closing, Mission, Reviews, Team, Why } from "@/components/Sections";
import { getContent, getReviews, getServices, getTeam } from "@/content/source";

export default async function Home() {
  const [{ home, mission, about }, services, reviews, team] = await Promise.all([getContent(), getServices(), getReviews(), getTeam()]);
  return (
    <>
      <section className="hero" data-stop="hero"><div className="hero-in">
        <h1>{home.hero.title}</h1>
        <div className="slab">{home.hero.lead && <p className="slab-lead">{home.hero.lead}</p>}<p>{home.hero.text}</p><div className="slab-row"><Link href="/contact" className="btn btn-ember">{home.hero.button}</Link>{home.hero.hint && <span className="hint" aria-hidden><i />{home.hero.hint}</span>}</div></div>
      </div></section>
      <section className="flight" data-stop="flight"><div className="flight-in"><h2 data-reveal="lines">{home.intro.title}</h2><p className="slab">{home.intro.text}</p></div></section>
      <section className="arrive" data-stop="arrive"><div className="arrive-in"><div className="slab"><h2 data-reveal="lines">{home.services.title}</h2>{home.services.hint && <p>{home.services.hint}</p>}</div></div></section>
      {services.length > 0 && <DayWalk title={home.services.title} services={services} button={home.services.button} light={home.services.light} />}
      <section className="night" data-stop="night"><div className="night-in">
        <h2 data-reveal="lines">{home.agency.title}</h2>{home.agency.text.map((p) => <p key={p}>{p}</p>)}{home.agency.button && <Link href="/about" className="btn btn-sun">{home.agency.button}</Link>}
      </div></section>
      <Mission data={mission} />
      <Why data={mission} />
      <Reviews title={home.reviews.title} reviews={reviews} />
      <Team title={about.team.title} people={team} />
      <Closing data={home.closing} />
    </>
  );
}
