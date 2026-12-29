import { checkForm } from "@/forms/check";
import { todayIn } from "@/forms/time";
import { isKind, type Answers } from "@/forms/types";
import { addressOf, tooMany } from "@/server/limit";
import { addRequest, freeDays, getForm, getPlan } from "@/server/store";

/** Receives a form: { answers, call, website }. Every rule is checked again here, because anybody can send anything to this address. */
export async function POST(req: Request, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params, say = (status: number, body: object = {}) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } }); if (!isKind(kind)) return say(404);
  if (!req.headers.get("content-type")?.startsWith("application/json")) return say(415); if (tooMany("join", addressOf(req.headers), 8, 10)) return say(429);
  const def = getForm(kind), plan = getPlan(); if (!def.on) return say(403); if (Number(req.headers.get("content-length") ?? 0) > 200_000) return say(413);
  let body: { answers?: unknown; call?: unknown; website?: unknown }; try { const t = await req.text(); if (t.length > 200_000) return say(413); body = JSON.parse(t); } catch { return say(400); }
  if (!body || typeof body !== "object" || !body.answers || typeof body.answers !== "object" || Array.isArray(body.answers)) return say(400); if (body.website) return say(200, { call: null }); /* only robots fill this one */
  const { errors, kept } = checkForm(def, body.answers as Answers, todayIn(plan.zone)), days = freeDays(), call = def.booking !== "off" && typeof body.call === "string" ? body.call : null;
  if (def.booking === "must" && !call && days.length) errors.call = "Please choose a time for your call"; if (Object.keys(errors).length) return say(422, { errors });
  const made = addRequest(kind, kept, call); if (made === "taken") return say(409, { days: freeDays() }); return say(200, { call: made.callAt, phone: made.phone });
}
