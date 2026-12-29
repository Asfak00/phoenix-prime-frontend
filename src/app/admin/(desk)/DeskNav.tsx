"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
const LINKS = [["/admin", "Requests"], ["/admin/forms/nurse", "Nurse form"], ["/admin/forms/patient", "Patient form"], ["/admin/calls", "Call times"]] as const;
export function DeskNav() { const p = usePathname(); return <nav aria-label="Dashboard">{LINKS.map(([h, t]) => <Link key={h} href={h} aria-current={(h === "/admin" ? p === h || p.startsWith("/admin/requests") : p.startsWith(h)) ? "page" : undefined}>{t}</Link>)}</nav>; }
