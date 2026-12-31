import { notFound } from "next/navigation";
import { isKind } from "@/forms/types";
import { mustBeAdmin } from "@/server/auth";
import { getForm } from "@/server/store";
import { FormEditor } from "./FormEditor";
export async function generateMetadata({ params }: { params: Promise<{ kind: string }> }) { return { title: (await params).kind === "nurse" ? "Nurse form" : "Patient form" }; }
export default async function EditForm({ params }: { params: Promise<{ kind: string }> }) { await mustBeAdmin(); const { kind } = await params; if (!isKind(kind)) notFound(); return <FormEditor key={kind} kind={kind} start={(await getForm(kind))} />; }
