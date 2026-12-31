import { showShort } from "@/forms/time";
import { isKind, STATUS } from "@/forms/types";
import { isAdmin } from "@/server/auth";
import { allRequests, getPlan } from "@/server/store";
/** Text that begins like a formula gets a ' in front, so Excel never runs something a visitor typed. */
const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
export async function GET(req: Request) {
  if (!(await isAdmin())) return new Response("Please sign in.", { status: 401 }); const kind = new URL(req.url).searchParams.get("form") ?? ""; if (!isKind(kind)) return new Response("Unknown form.", { status: 404 });
  const { zone } = (await getPlan()), list = (await allRequests(kind)), heads = new Map<string, string>(); for (const r of list) for (const a of r.answers) if (!heads.has(a.id)) heads.set(a.id, a.label);
  const rows = [["Received", "Call", "Status", ...heads.values(), "Note"], ...list.map((r) => [showShort(r.created, zone), r.callAt ? showShort(r.callAt, zone) : "", STATUS[r.status], ...[...heads.keys()].map((k) => { const v = r.answers.find((a) => a.id === k)?.value ?? ""; return Array.isArray(v) ? v.join(", ") : v; }), r.note])];
  return new Response(`\uFEFF${rows.map((r) => r.map(cell).join(",")).join("\r\n")}`, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${kind}-requests.csv"`, "Cache-Control": "no-store" } });
}
