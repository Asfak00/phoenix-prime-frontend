import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JoinForm } from "@/components/JoinForm";
import { Words } from "@/components/Words";
import { getContent } from "@/content/source";
import { isKind, KINDS } from "@/forms/types";
import { getForm } from "@/server/store";

type Props = { params: Promise<{ kind: string }> };
export const dynamicParams = false;
export const generateStaticParams = () => KINDS.map((kind) => ({ kind }));
export async function generateMetadata({ params }: Props): Promise<Metadata> { const { kind } = await params; if (!isKind(kind)) return {}; const f = (await getForm(kind)); return { title: f.title, description: f.text || undefined, alternates: { canonical: `/join/${kind}` } }; }
export default async function JoinPage({ params }: Props) {
  const { kind } = await params; if (!isKind(kind)) notFound(); const def = (await getForm(kind)), { site } = await getContent(), { email } = site.contact;
  return (
    <section className="scene contact" data-stop="contact"><i className="shade is-side" data-veil="0.93" data-cue="-9 9" aria-hidden />
      <div className="contact-in is-join">
        <h1 data-cue="view">{def.title}</h1>
        {def.on ? <>{def.text && <p className="contact-text" data-cue="view"><Words text={def.text} /></p>}<JoinForm key={kind} kind={kind} def={def} mail={email} /></> : <p className="contact-text">{def.closedText} {email && <a href={`mailto:${email}`}>{email}</a>}</p>}
      </div>
    </section>
  );
}
