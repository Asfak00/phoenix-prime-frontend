import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";

/** Scroll movement for ordinary page parts. Marked in the HTML with data-reveal, all cleaned up when the page changes. */
export function reveals(root: HTMLElement) {
  const mm = gsap.matchMedia(root); const all = <T extends Element = HTMLElement>(q: string) => gsap.utils.toArray<T>(q, root);
  mm.add("(prefers-reduced-motion: no-preference)", () => {
    const splits: SplitText[] = [];
    /* Titles rise line by line out of their own baseline: quick start, soft landing. */
    all("[data-reveal=lines]").forEach((el) => {
      splits.push(SplitText.create(el, { type: "lines", mask: "lines", linesClass: "line", autoSplit: true, onSplit: (s) => { el.style.visibility = "visible"; return gsap.from(s.lines, { yPercent: 108, duration: 1.15, ease: "expo.out", stagger: 0.085, delay: Number(el.dataset.delay ?? 0), scrollTrigger: { trigger: el, start: "top 88%", once: true } }); } }));
    });
    /* Long statement: each word fills with ink as it is read. */
    all("[data-reveal=fill]").forEach((el) => { const s = SplitText.create(el, { type: "words" }); splits.push(s); el.style.visibility = "visible"; gsap.fromTo(s.words, { opacity: 0.22 }, { opacity: 1, stagger: 0.06, duration: 0.2, ease: "none", scrollTrigger: { trigger: el, start: "top 78%", end: "bottom 52%", scrub: 0.5 } }); });
    /* Photographs open like a window and keep moving a little slower than the page. */
    all("[data-reveal=photo]").forEach((el) => {
      const img = el.querySelector("img"); if (!img) return; const from = el.dataset.from === "right" ? "inset(0 0 0 100%)" : el.dataset.from === "left" ? "inset(0 100% 0 0)" : "inset(100% 0 0 0)";
      gsap.fromTo(el, { clipPath: from }, { clipPath: "inset(0 0 0 0)", duration: 1.5, ease: "expo.inOut", scrollTrigger: { trigger: el, start: "top 80%", once: true } }); gsap.fromTo(img, { yPercent: -7, scale: 1.16 }, { yPercent: 7, scale: 1.16, ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "bottom top", scrub: true } });
    });
    /* Reasons: the one being read is bright, and the sun climbs behind the photo. */
    all("[data-why]").forEach((el) => {
      const li = gsap.utils.toArray<HTMLElement>("li", el); li.forEach((x) => gsap.fromTo(x, { "--on": 0 }, { "--on": 1, ease: "none", scrollTrigger: { trigger: x, start: "top 82%", end: "top 56%", scrub: 0.4 } }));
      gsap.fromTo(el.querySelector(".why-sun"), { yPercent: 62, xPercent: -20 }, { yPercent: -26, xPercent: 24, ease: "none", scrollTrigger: { trigger: el, start: "top 70%", end: "bottom bottom", scrub: 0.6 } }); gsap.fromTo(el.querySelector(".why-photo"), { clipPath: "circle(0% at 50% 50%)" }, { clipPath: "circle(50% at 50% 50%)", duration: 1.4, ease: "expo.out", scrollTrigger: { trigger: el, start: "top 60%", once: true } });
    });
    all("[data-people]").forEach((el) => { gsap.from(el.querySelectorAll(".person-photo"), { clipPath: "circle(0% at 50% 50%)", duration: 1.2, ease: "expo.out", stagger: 0.12, scrollTrigger: { trigger: el, start: "top 80%", once: true } }); });
    /* Bands of colour slide over the 3D scene with a sun-shaped edge that flattens as it arrives. */
    all("[data-band]").forEach((el) => gsap.fromTo(el, { "--curve": 1 }, { "--curve": 0, ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "top 18%", scrub: true } }));
    ScrollTrigger.refresh(); return () => splits.forEach((s) => s.revert());
  });
  return () => mm.revert();
}
