import Link from "next/link";
import { showShort, zoneName } from "@/forms/time";
import { isKind, STATUS, type Status } from "@/forms/types";
import { mustBeAdmin } from "@/server/auth";
import { getPlan, listRequests, nextCalls, PAGE, type Request } from "@/server/store";

export const metadata = { title: "Requests" };
const KIND = { nurse: "Nurse", patient: "Patient" };
function Rows({ list, zone, now }: { list: Request[]; zone: string; now: number }) {
  return (
    <div className="a-scroll"><table className="a-table"><thead><tr><th>Name</th><th>Form</th><th>Call</th><th>Phone</th><th>Status</th><th>Received</th></tr></thead>
      <tbody>{list.map((r) => <tr key={r.id}><td><Link href={`/admin/requests/${r.id}`}>{r.name}</Link></td><td>{KIND[r.kind]}</td><td>{r.callAt ? <>{showShort(r.callAt, zone)}{r.status === "new" && Date.parse(r.callAt) < now && <b className="a-late"> Time has passed</b>}</> : "No time chosen"}</td><td>{r.phone ? <a href={`tel:${r.phone.replace(/[^\d+]/g, "")}`}>{r.phone}</a> : ""}</td><td><span className={`a-tag is-${r.status}`}>{STATUS[r.status]}</span></td><td>{showShort(r.created, zone)}</td></tr>)}</tbody></table></div>
  );
}
export default async function Requests({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await mustBeAdmin(); const q = await searchParams, one = (k: string) => (typeof q[k] === "string" ? (q[k] as string) : ""), kind = isKind(one("form")) ? (one("form") as "nurse" | "patient") : undefined, status = Object.hasOwn(STATUS, one("status")) ? (one("status") as Status) : undefined, page = Math.min(9999, Math.max(1, Math.floor(Number(one("page"))) || 1));
  const { zone } = (await getPlan()), next = (await nextCalls()), { rows, total } = (await listRequests({ kind, status, page })), pages = Math.ceil(total / PAGE), now = Date.now();
  const to = (x: { form?: string; status?: string; page?: number }) => { const p = new URLSearchParams(), a = { form: kind, status, ...x }; if (a.form) p.set("form", a.form); if (a.status) p.set("status", a.status); if (a.page && a.page > 1) p.set("page", String(a.page)); const s = p.toString(); return s ? `/admin?${s}` : "/admin"; };
  return (<>
    <h1>Requests</h1><p className="a-lead">All times are {zoneName(zone)}.</p>
    <section><h2>Calls to make ({next.length})</h2>{next.length ? <Rows list={next} zone={zone} now={now} /> : <p className="a-empty">No calls are waiting. A booked call shows here at once.</p>}</section>
    <section><h2>All requests ({total})</h2>
      <div className="a-filter"><nav aria-label="Form">{([[undefined, "Both forms"], ["nurse", "Nurses"], ["patient", "Patients"]] as const).map(([k, t]) => <Link key={t} href={to({ form: k })} aria-current={kind === k ? "true" : undefined}>{t}</Link>)}</nav><nav aria-label="Status">{([[undefined, "Every status"], ...Object.entries(STATUS)] as [string | undefined, string][]).map(([k, t]) => <Link key={t} href={to({ status: k })} aria-current={status === k ? "true" : undefined}>{t}</Link>)}</nav>
        <span className="a-files">Download for Excel: <a href="/admin/export?form=nurse">nurses</a>, <a href="/admin/export?form=patient">patients</a></span></div>
      {rows.length ? <Rows list={rows} zone={zone} now={now} /> : <p className="a-empty">Nothing here yet.</p>}
      {pages > 1 && <p className="a-pages">{page > 1 && <Link href={to({ page: page - 1 })}>Newer</Link>} Page {page} of {pages} {page < pages && <Link href={to({ page: page + 1 })}>Older</Link>}</p>}</section>
  </>);
}
