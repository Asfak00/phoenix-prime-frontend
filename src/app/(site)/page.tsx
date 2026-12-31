import Link from "next/link";
import { DayWalk } from "@/components/DayWalk";
import { JoinLinks } from "@/components/JoinLinks";
import { Closing, Mission, Reviews, Team, Why } from "@/components/Sections";
import { Words } from "@/components/Words";
import { getContent, getReviews, getServices, getTeam } from "@/content/source";
import { getJoins } from "@/server/store";

export default async function Home() {
  const joins = (await getJoins()), [{ home, mission, about, site }, services, reviews, team] = await Promise.all([getContent(), getServices(), getReviews(), getTeam()]);
  return (
    <>
      <section className="scene hero" data-stop="hero"><div className="hold titled"><i className="shade is-low" data-veil="0.9" data-low="1" data-high="0.7" data-cue="-9 0.3s" aria-hidden />
        <h1 data-cue="-9 0.25s"><Words text={home.hero.title} /></h1>
        <div className="low" data-cue="-9 0.2s">{home.hero.lead && <p className="lead"><Words text={home.hero.lead} /></p>}<p><Words text={home.hero.text} from={3} /></p><JoinLinks joins={joins} title={site.menu.bookTitle} contact={home.hero.button}>{home.hero.hint && <span className="hint" aria-hidden><i />{home.hero.hint}</span>}</JoinLinks></div>
      </div></section>
      <section className="scene flight" data-stop="flight"><div className="hold titled"><i className="shade is-low" data-veil="0.9" data-low="1" data-high="0.78" data-cue="0.04 0.14s" aria-hidden />
        <h2 data-cue="0.13 0.97"><Words text={home.intro.title} /></h2><div className="low" data-cue="0.1 0.12s"><p><Words text={home.intro.text} /></p></div>
      </div></section>
      <section className="scene arrive" data-stop="arrive"><div className="hold arrive-in"><i className="shade is-top" data-veil="0.78" data-top="1" data-cue="-0.3s 0.55" aria-hidden />
        <h2 data-cue="-0.25s 0.52"><Words text={home.services.title} /></h2>{home.services.hint && <p className="arrive-hint" data-cue="0.6 0.1s"><Words text={home.services.hint} /></p>}
      </div></section>
      {services.length > 0 && <DayWalk title={home.services.title} services={services} button={home.services.button} light={home.services.light} />}
      <section className="scene night" data-stop="night"><div className="hold beside"><i className="shade" data-veil="0.86" data-cue="-0.45s 0.3s" aria-hidden />
        <h2 data-cue="-0.3s 0.25s"><Words text={home.agency.title} /></h2><div data-cue="-0.24s 0.3s">{home.agency.text.map((p, i) => <p key={p}><Words text={p} from={i * 14} /></p>)}{home.agency.button && <Link href="/about" className="btn btn-ember">{home.agency.button}</Link>}</div>
      </div></section>
      <Mission data={mission} />
      <Why data={mission} />
      <Reviews title={home.reviews.title} reviews={reviews} />
      <Team title={about.team.title} people={team} />
      <Closing data={home.closing} joins={joins} book={site.menu.bookTitle} />
    </>
  );
}
