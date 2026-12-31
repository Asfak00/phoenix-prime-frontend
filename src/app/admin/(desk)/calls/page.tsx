import { mustBeAdmin } from "@/server/auth";
import { getPlan } from "@/server/store";
import { PlanEditor } from "./PlanEditor";
export const metadata = { title: "Call times" };
export default async function Calls() { await mustBeAdmin(); return <PlanEditor start={(await getPlan())} />; }
