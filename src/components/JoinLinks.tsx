import Link from "next/link";
import type { Join } from "@/server/store";
/** "Book a call with us" and one button for each open form. When both forms are closed, the button to the contact page stands here. */
export function JoinLinks({ joins, title, contact, children }: { joins: Join[]; title?: string; contact: string; children?: React.ReactNode }) {
  if (!joins.length) return <div className="row"><Link href="/contact" className="btn btn-ember">{contact}</Link>{children}</div>;
  return (
    <div className="joins">{title && joins.some((j) => j.books) && <p className="joins-title">{title}</p>}
      <div className="row">{joins.map((j) => <Link key={j.kind} href={`/join/${j.kind}`} className={`btn ${j.kind === "nurse" ? "btn-sun" : "btn-ember"}`}>{j.label}</Link>)}{children}</div></div>
  );
}
