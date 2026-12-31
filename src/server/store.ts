import "server-only";
import { FORMS } from "@/forms/defaults";
import { KINDS, type FormDef, type Kept, type Kind, type Plan, type Status } from "@/forms/types";
import { API, php } from "./php";

export type Request = { id: string; kind: Kind; created: string; name: string; phone: string; answers: Kept[]; callAt: string | null; callMins: number | null; status: Status; note: string };
export async function getForm(kind: Kind): Promise<FormDef> {
  try { const r = await fetch(`${API}/api/forms/${kind}`, { cache: "no-store" }); if (r.ok) return await r.json(); } catch {}
  return FORMS[kind];
}
export const saveForm = (kind: Kind, value: FormDef) => php("saveForm", { kind, value });
export const getPlan = () => php<Plan>("getPlan");
export const savePlan = (value: Plan) => php("savePlan", { value });
export type Join = { kind: Kind; label: string; books: boolean };
export const getJoins = async (): Promise<Join[]> => (await Promise.all(KINDS.map(async (kind) => ({ kind, f: await getForm(kind) })))).filter((x) => x.f.on).map(({ kind, f }) => ({ kind, label: f.link, books: f.booking !== "off" }));
export const PAGE = 40;
export const listRequests = (q: { kind?: Kind; status?: Status; page?: number }) => php<{ total: number; rows: Request[] }>("list", q);
export const nextCalls = () => php<Request[]>("next");
export const allRequests = (kind: Kind) => php<Request[]>("all", { kind });
export const getRequest = (id: string) => php<Request | null>("get", { id });
export const updateRequest = (id: string, status: Status, note: string) => php<boolean>("update", { id, status, note });
export const deleteRequest = (id: string) => php("delete", { id });
