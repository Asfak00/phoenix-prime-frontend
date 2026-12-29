import { getPlan, freeDays } from "@/server/store";
/** The free call times. The forms ask for them when they open, so nobody sees a time that is already gone. */
export const dynamic = "force-dynamic";
export function GET() { return Response.json({ zone: getPlan().zone, days: freeDays() }, { headers: { "Cache-Control": "no-store" } }); }
