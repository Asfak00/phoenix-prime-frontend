import { cache } from "react";
import type { z } from "zod";
import about from "../../content/pages/about.json";
import contact from "../../content/pages/contact.json";
import home from "../../content/pages/home.json";
import mission from "../../content/pages/mission.json";
import services from "../../content/pages/services.json";
import site from "../../content/pages/site.json";
import serviceList from "../../content/lists/services.json";
import team from "../../content/lists/team.json";
import testimonials from "../../content/lists/testimonials.json";
import { lists, pages, type SiteContent } from "./types";

/**
 * The only place where content enters the website.
 * Without CONTENT_API_URL it reads the files in /content. With it, it reads the same shapes from your REST API:
 *   GET {CONTENT_API_URL}/pages/{site|home|mission|about|services|contact}
 *   GET {CONTENT_API_URL}/lists/{services|team|testimonials}
 * If the API is down or an answer does not fit, the file is used, so the website never breaks.
 */
const API = process.env.CONTENT_API_URL?.replace(/\/$/, "");

async function read<S extends z.ZodType>(path: string, schema: S, file: unknown): Promise<z.infer<S>> {
  if (API) {
    try {
      const r = await fetch(`${API}/${path}`, { next: { revalidate: 60 }, signal: AbortSignal.timeout(6000) }); if (!r.ok) throw new Error(`status ${r.status}`);
      const j = await r.json(), found = schema.safeParse(j && typeof j === "object" && "data" in j ? j.data : j); if (found.success) return found.data;
      throw new Error(found.error.issues.slice(0, 3).map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
    } catch (e) { console.error(`Content "${path}" could not be read from the API, using the file instead.`, (e as Error).message); }
  }
  return schema.parse(file);
}
const files = { site, home, mission, about, services, contact };
export const getContent = cache(async (): Promise<SiteContent> => {
  const keys = Object.keys(pages) as (keyof typeof pages)[], all = await Promise.all(keys.map((k) => read(`pages/${k}`, pages[k], files[k])));
  return Object.fromEntries(keys.map((k, i) => [k, all[i]])) as SiteContent;
});
export const getServices = cache(() => read("lists/services", lists.services, serviceList));
export const getTeam = cache(() => read("lists/team", lists.team, team));
export const getReviews = cache(() => read("lists/testimonials", lists.testimonials, testimonials));
