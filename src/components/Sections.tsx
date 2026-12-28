import Image from "next/image";
import Link from "next/link";
import type { Img, Person, Review, SiteContent } from "@/content/types";

export function Photo({ img, sizes, from, className = "", ratio }: { img: Img; sizes: string; from?: "left" | "right"; className?: string; ratio?: string }) {
  if (!img?.src) return null;
  return <div className={`photo ${className}`} data-reveal="photo" data-from={from} style={ratio ? { aspectRatio: ratio } : undefined}><Image src={img.src} alt={img.alt} fill sizes={sizes} /></div>;
}
export function Mission({ data }: { data: SiteContent["mission"] }) {
  return (
    <>
      {data.main.title && <section className="claim" data-band><h2 data-reveal="fill">{data.main.title}</h2></section>}
      <section className="duo">
        <Photo img={data.main.photoOne} sizes="(max-width: 859px) 100vw, 58vw" from="left" className="duo-photo" />
        <div className="duo-text"><h2 data-reveal="lines">{data.mission.title}</h2><p data-reveal="lines">{data.mission.text}</p></div>
      </section>
      <section className="duo is-flipped">
        <Photo img={data.main.photoTwo} sizes="(max-width: 859px) 100vw, 58vw" from="right" className="duo-photo" />
        <div className="duo-text"><h2 data-reveal="lines">{data.vision.title}</h2><p data-reveal="lines">{data.vision.text}</p></div>
      </section>
    </>
  );
}
export function Why({ data }: { data: SiteContent["mission"] }) {
  if (!data.why.items.length) return null;
  return (
    <section className="why" data-why>
      <div className="why-side"><h2 data-reveal="lines">{data.why.title}</h2>{data.main.photoThree.src && <div className="why-disc"><span className="why-sun" aria-hidden /><div className="why-photo"><Image src={data.main.photoThree.src} alt={data.main.photoThree.alt} fill sizes="(max-width: 859px) 80vw, 34vw" /></div></div>}</div>
      <ul>{data.why.items.map((x) => <li key={x}>{x}</li>)}</ul>
    </section>
  );
}
export function Team({ title, people }: { title: string; people: Person[] }) {
  if (!people.length) return null;
  return (
    <section className="team"><h2 data-reveal="lines">{title}</h2>
      <ul data-people>{people.map((p) => <li key={p.id}>{p.photo.src && <div className="person-photo"><Image src={p.photo.src} alt={p.photo.alt || p.name} fill sizes="(max-width: 859px) 60vw, 300px" /></div>}<h3>{p.name}</h3>{p.role && <p>{p.role}</p>}{p.bio && <p className="person-bio">{p.bio}</p>}</li>)}</ul>
    </section>
  );
}
export function Reviews({ title, reviews }: { title: string; reviews: Review[] }) {
  if (!reviews.length) return null;
  return <section className="reviews"><h2 data-reveal="lines">{title}</h2><ul>{reviews.map((r) => <li key={r.id}><blockquote data-reveal="lines">{r.quote}</blockquote><p><b>{r.name}</b>{r.relation && <span>{r.relation}</span>}</p></li>)}</ul></section>;
}
/** Last scene: the next sunrise over the field. */
export function Closing({ data }: { data: SiteContent["home"]["closing"] }) {
  return (
    <section className="closing" data-stop="sunrise"><div className="closing-in">
      <h2 data-reveal="lines">{data.title}</h2>
      <div className="slab"><p>{data.text}</p><Link href="/contact" className="btn btn-ember">{data.button}</Link></div>
    </div></section>
  );
}
