import { z } from "zod";
/** The shape of all website content. Files in /content follow it, and so must the answers of your REST API. */
const text = z.string(), lines = z.array(z.string()).default([]), img = z.object({ src: z.string().default(""), alt: z.string().default("") });
const link = z.object({ label: z.string(), href: z.string().refine((v) => /^(\/(?!\/)|https:\/\/|mailto:|tel:|#)/.test(v), "Links start with / or https://") });
export const ROOMS = ["bath", "kitchen", "medicine", "laundry", "skills", "door", "living", "bedroom"] as const;

/** Pictures the embers can form. */
export const SHAPES = ["heart", "home", "mind", "phoenix", "plan", "key", "people", "shield", "flower"] as const;
const shape = z.enum(SHAPES);

export const pages = {
  site: z.object({
    company: z.object({ name: text, legalName: text, tagline: text, logo: img, rights: text }),
    contact: z.object({ email: text, phone: text, address: text, serviceArea: text, hours: text }),
    menu: z.object({ links: z.array(link), contactButton: text, callButton: text, /** Stands above the two buttons to the forms. */ bookTitle: z.string().default("Book a call with us") }),
    seo: z.object({ title: text, description: text, shareImage: img }),
    /** The logo animation. on: show it at all. hours: how long until the same visitor sees it again, 0 for every visit. */
    opening: z.object({ on: z.boolean().default(true), hours: z.number().min(0).default(0), skip: z.string().default("Skip") }).default({ on: true, hours: 0, skip: "Skip" }),
  }),
  home: z.object({
    hero: z.object({ title: text, lead: text, text: text, button: text, hint: text }), intro: z.object({ title: text, text: text }), services: z.object({ title: text, button: text, hint: z.string().default(""), light: z.string().default("") }),
    agency: z.object({ title: text, text: lines, button: text }), reviews: z.object({ title: text }), closing: z.object({ title: text, text: text, button: text }),
  }),
  mission: z.object({ main: z.object({ title: text, photoOne: img, photoTwo: img, photoThree: img }), mission: z.object({ title: text, text: text, shape: shape.default("heart") }), vision: z.object({ title: text, text: text, shape: shape.default("home") }), /** shapes: the ember picture for each point, in the same order. */ why: z.object({ title: text, items: lines, shapes: z.array(shape).default(["mind", "phoenix", "plan", "key", "people", "shield"]) }) }),
  about: z.object({ hero: z.object({ title: text, text: lines, button: text, photo: img }), team: z.object({ title: text }) }),
  services: z.object({ hero: z.object({ title: text, text: text, button: text }) }),
  contact: z.object({
    hero: z.object({ title: text, infoTitle: text, text: text }),
    form: z.object({ title: text, name: text, email: text, phone: text, message: text, button: text, sending: text, privacy: text, thanksTitle: text, thanksText: text, mailTitle: text, mailText: text, needName: text, needReply: text, badEmail: text, needMessage: text, failed: text }),
  }),
};
export const lists = {
  /** play: what a click in the room does, shown as a button. room: which room of the 3D home. time: 24 hour clock, sets the light and the clock on the page. */
  services: z.array(z.object({ id: text, title: text, text: text, points: lines, play: z.string().default(""), room: z.enum(ROOMS), time: z.string().regex(/^\d{2}:\d{2}$/) })),
  team: z.array(z.object({ id: text, name: text, role: text, photo: img, bio: text })),
  testimonials: z.array(z.object({ id: text, quote: text, name: text, relation: text })),
};
export type SiteContent = { [K in keyof typeof pages]: z.infer<(typeof pages)[K]> };
export type Img = z.infer<typeof img>;
export type Service = z.infer<typeof lists.services>[number];
export type Person = z.infer<typeof lists.team>[number];
export type Review = z.infer<typeof lists.testimonials>[number];
