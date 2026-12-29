import Image from "next/image";
import type { CSSProperties } from "react";
import type { Img, Person, Review, SiteContent } from "@/content/types";
import type { Join } from "@/server/store";
import { JoinLinks } from "./JoinLinks";
import { Words } from "./Words";

/** A photograph that floats in the 3D scene. far: its distance in metres. drift: how fast it passes. */
export function Float({ img, sizes, cue, far, drift, className = "", round = false }: { img: Img; sizes: string; cue: string; far: number; drift?: number; className?: string; round?: boolean }) {
  if (!img?.src) return null;
  return <figure className={`float ${round ? "is-round " : ""}${className}`} data-ink="photo" data-round={round ? "" : undefined} data-cue={cue} data-far={far} data-drift={drift}><Image src={img.src} alt={img.alt} fill sizes={sizes} /></figure>;
}
/** Text i of n: each has the same part of the scroll, the first comes a little earlier, the last stays a little longer. */
const turn = (i: number, n: number) => `${i ? (i / n).toFixed(3) : "-0.28s"} ${i === n - 1 ? "0.25s" : ((i + 1) / n).toFixed(3)}`;
/** One thought at night: big words, a few small ones, and an ember picture over the house. */
function Say({ title, text, shape }: { title: string; text: string; shape: string }) {
  return <section className="scene say" data-stop="sky" data-shapes={shape}><div className="hold beside"><i className="shade" data-veil="0.7" data-cue="-0.5s 0.3s" aria-hidden /><h2 data-ink data-cue="-0.3s 0.25s" data-far="5.4">{title}</h2><p data-cue="-0.24s 0.3s"><Words text={text} /></p></div></section>;
}
export function Mission({ data }: { data: SiteContent["mission"] }) {
  return (
    <>
      {data.main.title && <section className="scene claim" data-stop="sky" data-shapes="stream"><div className="hold claim-in">
        <Float img={data.main.photoOne} sizes="(max-width: 859px) 62vw, 34vw" cue="-0.6s 0.4s" far={15} drift={0.9} className="float-a" />
        <Float img={data.main.photoTwo} sizes="(max-width: 859px) 56vw, 28vw" cue="-0.5s 0.5s" far={14} drift={1.5} className="float-b" />
        <h2 data-ink data-cue="-0.3s 0.25s" data-far="7.9">{data.main.title}</h2>
        <Float img={data.main.photoThree} sizes="(max-width: 859px) 50vw, 24vw" cue="-0.4s 0.6s" far={8} drift={2.3} className="float-c" />
      </div></section>}
      <Say title={data.mission.title} text={data.mission.text} shape={data.mission.shape} />
      <Say title={data.vision.title} text={data.vision.text} shape={data.vision.shape} />
    </>
  );
}
export function Why({ data }: { data: SiteContent["mission"] }) {
  const { items, shapes, title } = data.why, n = items.length; if (!n) return null; const list = items.map((_, i) => shapes[i % Math.max(1, shapes.length)] ?? "heart");
  return (
    <section className="scene why" data-stop="sky" data-shapes={list.join(" ")} style={{ "--n": n } as CSSProperties}><div className="hold beside why-in"><i className="shade" data-veil="0.7" data-cue="-0.5s 0.3s" aria-hidden />
      <h2 data-cue="-0.3s 0.25s"><Words text={title} /></h2>
      <ul data-one="">{items.map((x, i) => <li key={x}><span data-ink data-far="5.4" data-cue={turn(i, n)}>{x}</span></li>)}</ul>
    </div></section>
  );
}
export function Team({ title, people }: { title: string; people: Person[] }) {
  if (!people.length) return null;
  return (
    <section className="scene team" data-stop="team"><div className="team-in"><h2 data-ink data-cue="view" data-far="14">{title}</h2>
      <ul>{people.map((p) => <li key={p.id}>{p.photo.src && <figure className="float is-round" data-ink="photo" data-round="" data-cue="view" data-far="9"><Image src={p.photo.src} alt={p.photo.alt || p.name} fill sizes="(max-width: 859px) 60vw, 300px" /></figure>}<div data-cue="view"><h3><Words text={p.name} /></h3>{p.role && <p><Words text={p.role} from={3} /></p>}{p.bio && <p className="person-bio"><Words text={p.bio} from={4} /></p>}</div></li>)}</ul>
    </div></section>
  );
}
export function Reviews({ title, reviews }: { title: string; reviews: Review[] }) {
  const n = reviews.length; if (!n) return null;
  return (
    <section className="scene why reviews" data-stop="sky" data-shapes="flower" style={{ "--n": n } as CSSProperties}><div className="hold beside why-in"><i className="shade" data-veil="0.7" data-cue="-0.5s 0.3s" aria-hidden /><h2 data-cue="-0.3s 0.25s"><Words text={title} /></h2>
      <ul data-one="">{reviews.map((r, i) => <li key={r.id} data-cue={turn(i, n)}><blockquote><Words text={r.quote} /></blockquote><p><b>{r.name}</b>{r.relation && <span>{r.relation}</span>}</p></li>)}</ul>
    </div></section>
  );
}
/** Last scene: the embers become the phoenix, and the next sun rises over the field. */
export function Closing({ data, joins, book }: { data: SiteContent["home"]["closing"]; joins: Join[]; book: string }) {
  return (
    <section className="scene closing" data-stop="sunrise"><div className="hold titled"><i className="shade is-low" data-veil="0.88" data-low="1" data-cue="-0.2s 9" aria-hidden />
      <h2 data-ink data-cue="-0.12s 9" data-far="9">{data.title}</h2>
      <div className="low" data-cue="-0.04s 9"><p><Words text={data.text} /></p><JoinLinks joins={joins} title={book} contact={data.button} /></div>
    </div></section>
  );
}
