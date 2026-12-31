import Link from "next/link";
import { notFound } from "next/navigation";
import { showDay, showShort, showTime, zoneName } from "@/forms/time";
import { mustBeAdmin } from "@/server/auth";
import { getPlan, getRequest } from "@/server/store";
import { RequestForm } from "./RequestForm";

export const metadata = { title: "Request" };
export default async function RequestPage({ params }: { params: Promise<{ id: string }> }) {
  await mustBeAdmin(); const r = (await getRequest((await params).id)); if (!r) notFound(); const { zone } = (await getPlan()), answer = (type: string, v: string) => (type === "phone" ? <a href={`tel:${v.replace(/[^\d+]/g, "")}`}>{v}</a> : type === "email" ? <a href={`mailto:${v}`}>{v}</a> : v);
  return (<>
    <p><Link href="/admin">Back to all requests</Link></p><h1>{r.name}</h1>
    <p className="a-lead">{r.kind === "nurse" ? "Nurse" : "Patient"} form, received {showShort(r.created, zone)}</p>
    <div className="a-two"><section><h2>{r.callAt ? `Call on ${showDay(r.callAt, zone)} at ${showTime(r.callAt, zone)}` : "No call time chosen"}</h2>{r.callAt && <p>{r.callMins} minutes, {zoneName(zone)}</p>}
      <dl className="a-answers">{r.answers.map((a) => <div key={a.id}><dt>{a.label}</dt><dd>{Array.isArray(a.value) ? a.value.join(", ") : answer(a.type, a.value)}</dd></div>)}</dl></section>
      <section><h2>For the office</h2><RequestForm id={r.id} name={r.name} status={r.status} note={r.note} /></section></div>
  </>);
}
