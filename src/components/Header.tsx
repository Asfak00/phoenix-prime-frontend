"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import type { SiteContent } from "@/content/types";
import { goTo, goToRoom, stage } from "./Stage";

export function Header({ site }: { site: SiteContent["site"] }) {
  const path = usePathname(), [open, setOpen] = useState(false), nav = useRef<HTMLDivElement>(null), mark = useRef<HTMLSpanElement>(null), { company, contact, menu } = site, [first, ...rest] = (company.name || "").split(" "), tel = contact.phone.replace(/[^\d+]/g, "");
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    document.documentElement.classList.toggle("menu-open", open);
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    addEventListener("keydown", key); nav.current?.querySelector("a")?.focus();
    return () => removeEventListener("keydown", key);
  }, [open]);
  /* The marker slides to the page you are on, and follows the pointer while you choose. */
  useEffect(() => {
    const box = nav.current, m = mark.current; if (!box || !m) return;
    const go = (a: Element | null) => { if (!a) { m.style.opacity = "0"; return; } const r = a.getBoundingClientRect(), b = box.getBoundingClientRect(); m.style.opacity = "1"; m.style.transform = `translateX(${r.left - b.left}px) scaleX(${r.width / 100})`; };
    const home = () => go(box.querySelector('[aria-current="page"]')), over = (e: Event) => { const a = (e.target as Element).closest("a.nav-link"); if (a) go(a); };
    home(); document.fonts?.ready.then(home); addEventListener("resize", home); box.addEventListener("pointerover", over); box.addEventListener("pointerleave", home); box.addEventListener("focusin", over); box.addEventListener("focusout", home);
    return () => { removeEventListener("resize", home); box.removeEventListener("pointerover", over); box.removeEventListener("pointerleave", home); box.removeEventListener("focusin", over); box.removeEventListener("focusout", home); };
  }, [path]);
  /* A link to the page you are already on takes you back to its beginning. Every click gives an answer. */
  const go = (href: string) => (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; setOpen(false); const [to, hash] = href.split("#"); if ((to || path) !== path) return;
    e.preventDefault(); if (hash && goToRoom(hash)) return; if (location.hash) history.replaceState(history.state, "", path); if (scrollY < 40) stage.world?.greet(); else goTo(0);
  };
  const here = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  return (
    <header className="head">
      <Link href="/" onClick={go("/")} className="brand" aria-label={`${company.name}, home`}>
        <Image src="/brand/mark.webp" alt="" width={56} height={56} priority />
        <span className="brand-name"><b>{first} {rest[0]}</b><span>{rest.slice(1).join(" ") || company.name}</span></span>
      </Link>
      <div className={`menu${open ? " is-open" : ""}`} id="menu">
        <nav ref={nav} aria-label="Main">
          <span className="nav-mark" ref={mark} aria-hidden />
          {menu.links.filter((l) => l.href !== "/contact").map((l) => <Link key={l.href + l.label} href={l.href} onClick={go(l.href)} className="nav-link" aria-current={here(l.href) ? "page" : undefined}>{l.label}</Link>)}
        </nav>
        {tel && <a className="btn btn-sun" href={`tel:${tel}`}>{menu.callButton} {contact.phone}</a>}
        <Link href="/contact" onClick={go("/contact")} className="btn btn-ember" aria-current={here("/contact") ? "page" : undefined}>{menu.contactButton}</Link>
      </div>
      <button className="burger" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}><span className="sr">{open ? "Close menu" : "Open menu"}</span><i /><i /></button>
    </header>
  );
}
