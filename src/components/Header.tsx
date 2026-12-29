"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import type { SiteContent } from "@/content/types";
import type { Join } from "@/server/store";
import { NavSun, pieces } from "./navSun";
import { goTo, goToRoom, stage } from "./Stage";

export function Header({ site, joins }: { site: SiteContent["site"]; joins: Join[] }) {
  const path = usePathname(), [open, setOpen] = useState(false), nav = useRef<HTMLDivElement>(null), burger = useRef<HTMLButtonElement>(null), box = useRef<HTMLDivElement>(null), paper = useRef<HTMLCanvasElement>(null), sun = useRef<NavSun | null>(null), { company, contact, menu } = site, [first, ...rest] = (company.name || "").split(" "), tel = contact.phone.replace(/[^\d+]/g, "");
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    document.documentElement.classList.toggle("menu-open", open);
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); burger.current?.focus(); } };
    addEventListener("keydown", key); nav.current?.querySelector("a")?.focus();
    return () => removeEventListener("keydown", key);
  }, [open]);
  /* The marker: a small sun with real weight, see navSun.ts. It lies on the page you are on and jumps to the word you point at. */
  useEffect(() => {
    const el = box.current!, s = (sun.current = new NavSun(el, paper.current!, matchMedia("(prefers-reduced-motion: reduce)").matches)), root = document.documentElement, spot = (e: Event) => (e.target as Element).closest<HTMLElement>("[data-spot]"), home = () => s.go(null);
    const over = (e: Event) => { const a = spot(e); if (a) s.go(a); }, move = (e: PointerEvent) => s.pointer(e.pointerType === "mouse" ? e.clientX : null), out = () => { s.pointer(null); home(); }, hit = (e: Event) => { const a = spot(e); if (a) s.go(a, true); }, again = () => s.measure();
    s.measure(); s.setHome(el.querySelector<HTMLElement>('[data-spot][aria-current="page"]')); document.fonts?.ready.then(again); addEventListener("resize", again); el.addEventListener("pointerover", over); el.addEventListener("pointermove", move); el.addEventListener("pointerleave", out); el.addEventListener("focusin", over); el.addEventListener("focusout", home); el.addEventListener("click", hit); const roll = (y: number) => s.scroll(y); stage.onScroll.add(roll);
    /* it falls into the header when the opening is over */
    let t = 0; const wait = () => { if (root.classList.contains("opening-on") && !root.classList.contains("opening-out")) t = window.setTimeout(wait, 120); else t = window.setTimeout(() => s.drop(), 350); }; wait();
    return () => { clearTimeout(t); removeEventListener("resize", again); el.removeEventListener("pointerover", over); el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", out); el.removeEventListener("focusin", over); el.removeEventListener("focusout", home); el.removeEventListener("click", hit); stage.onScroll.delete(roll); s.dispose(); sun.current = null; };
  }, []);
  useEffect(() => { sun.current?.setHome(box.current?.querySelector<HTMLElement>('[data-spot][aria-current="page"]') ?? null); }, [path]);
  /* On phones the menu opens over the whole screen, and the sun falls onto the page you are on. */
  useEffect(() => { if (!open) return; const s = sun.current; s?.again(); s?.measure(); s?.setHome(box.current?.querySelector<HTMLElement>('[data-spot][aria-current="page"]') ?? null); const t = setTimeout(() => { s?.measure(); s?.drop(); }, 420), u = setTimeout(() => s?.measure(), 1000); return () => { clearTimeout(t); clearTimeout(u); }; }, [open]);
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
      <div className={`menu${open ? " is-open" : ""}`} id="menu" ref={box}>
        <nav ref={nav} aria-label="Main">
          {menu.links.filter((l) => joins.length || l.href !== "/contact").map((l) => <Link key={l.href + l.label} href={l.href} onClick={go(l.href)} className="nav-link" data-spot="word" aria-label={l.label} aria-current={here(l.href) ? "page" : undefined}><span aria-hidden>{pieces(l.label).map((t, i) => <span className="key" key={i}>{t}</span>)}</span></Link>)}
        </nav>
        {tel && <a className="btn btn-sun" href={`tel:${tel}`}>{menu.callButton} {contact.phone}</a>}
        {joins.map((j) => <Link key={j.kind} href={`/join/${j.kind}`} onClick={go(`/join/${j.kind}`)} className={`btn ${j.kind === "nurse" ? "btn-sun" : "btn-ember"}`} data-spot="solid" aria-current={here(`/join/${j.kind}`) ? "page" : undefined}>{j.label}</Link>)}
        {!joins.length && <Link href="/contact" onClick={go("/contact")} className="btn btn-ember" data-spot="solid" aria-current={here("/contact") ? "page" : undefined}>{menu.contactButton}</Link>}
        <canvas className="nav-sun" ref={paper} aria-hidden />
      </div>
      <button className="burger" ref={burger} aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}><span className="sr">{open ? "Close menu" : "Open menu"}</span><i /><i /></button>
    </header>
  );
}
