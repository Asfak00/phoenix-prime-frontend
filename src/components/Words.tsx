import type { CSSProperties } from "react";
/** Text that arrives word by word, out of a soft blur. The words stay normal text for search engines and screen readers. */
export function Words({ text, from = 0 }: { text: string; from?: number }) {
  return <>{text.split(/\s+/).filter(Boolean).map((w, i) => [i ? " " : "", <span className="w" key={i} style={{ "--i": from + i } as CSSProperties}>{w}</span>])}</>;
}
