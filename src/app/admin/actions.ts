"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { z } from "zod";
import { formSchema, isKind, planSchema, STATUS, type Status } from "@/forms/types";
import { isAdmin, mustBeAdmin, signIn, signOut } from "@/server/auth";
import { addressOf, tooMany } from "@/server/limit";
import { deleteRequest, saveForm, savePlan, updateRequest } from "@/server/store";

/** What a save answers. errors: the place in the form ("fields.2.label") and what is wrong there. */
export type Saved = { ok: boolean; message?: string; errors?: Record<string, string> };
const OUT: Saved = { ok: false, message: "You are signed out. Sign in again in another tab, then come back and save. Your changes are still here." };
const wrong = (e: z.ZodError): Saved => ({ ok: false, message: "Not saved. Please correct the marked places.", errors: Object.fromEntries([...e.issues].reverse().map((i) => [i.path.join("."), i.message])) });

export async function login(_: string, data: FormData): Promise<string> {
  if (tooMany("login", addressOf(await headers()), 8, 15)) return "Too many tries. Please wait 15 minutes."; const p = data.get("password"); if (typeof p !== "string" || !p || p.length > 500 || !(await signIn(p))) return "This password is not right."; redirect("/admin");
}
export async function logout() { await signOut(); redirect("/admin/login"); }
export async function storeForm(kind: string, def: unknown): Promise<Saved> {
  if (!(await isAdmin())) return OUT; if (!isKind(kind)) return { ok: false, message: "This form does not exist." }; const r = formSchema.safeParse(def); if (!r.success) return wrong(r.error); (await saveForm(kind, r.data)); revalidatePath("/", "layout"); return { ok: true };
}
export async function storePlan(plan: unknown): Promise<Saved> { if (!(await isAdmin())) return OUT; const r = planSchema.safeParse(plan); if (!r.success) return wrong(r.error); (await savePlan(r.data)); revalidatePath("/admin", "layout"); return { ok: true }; }
export async function storeRequest(_: Saved | null, data: FormData): Promise<Saved> {
  if (!(await isAdmin())) return OUT; const status = String(data.get("status")); if (!Object.hasOwn(STATUS, status)) return { ok: false, message: "Unknown status." };
  if (!(await updateRequest(String(data.get("id")), status as Status, String(data.get("note") ?? "").slice(0, 5000)))) return { ok: false, message: "This call cannot come back: its time has been given to somebody else." }; revalidatePath("/admin", "layout"); return { ok: true, message: "Saved." };
}
export async function removeRequest(data: FormData) { await mustBeAdmin(); (await deleteRequest(String(data.get("id")))); revalidatePath("/admin", "layout"); redirect("/admin"); }
