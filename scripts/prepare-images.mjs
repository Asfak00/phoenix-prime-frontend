/* Makes web-ready copies of the client's own photos and logo from ../source-assets. Run again after replacing a source file. */
import sharp from "sharp";
import path from "node:path";
const SRC = path.resolve("../source-assets"), out = (f) => path.resolve("public", f);
const photos = {
  "garden-portrait": "old-man-woman-caregiver-and-portrait-with-retirem-2026-01-09-09-12-56-utc-scaled.jpg",
  "ukulele": "young-man-in-a-wheelchair-smiling-while-playing-uk-2026-01-09-10-13-06-utc-scaled.jpg",
  "holding-hands": "side-view-portrait-of-middle-age-daughter-holding-2026-01-06-10-25-48-utc-scaled.jpg",
  "wheelchair-visit": "medical-staff-taking-and-caregiver-senior-woman-in-2026-03-24-11-38-43-utc-scaled.jpg",
  "carer-and-woman": "nurse-looking-at-elder-woman-PXVJ4FA.jpg",
  "two-friends": "front-view-of-two-happy-geriatric-women-talking-KBTSGJ9.jpg",
  "reading-together": "happy-nurse-reading-a-funny-book-to-her-elderly-ZPKCERN.jpg",
  "serving-cake": "nurse-serving-cake-for-pensioner-PVD6QNS-1024x683-1.jpg",
  "smiling-carer": "smiling-carer-with-senior-in-rest-home-PC34NGJ.jpg",
  "george-mason": "team-12-370x370-1.jpg", "sarah-anderson": "team-11-370x370-1.jpg", "shina-william": "team-9-370x370-1.jpg",
};
for (const [name, file] of Object.entries(photos)) {
  const r = await sharp(path.join(SRC, file)).rotate().resize({ width: 2000, withoutEnlargement: true }).webp({ quality: 84 }).toFile(out(`photos/${name}.webp`));
  console.log(name, r.width, r.height, Math.round(r.size / 1024) + " KB");
}
const logo = await sharp(path.join(SRC, "Phoenix-Prime-6.png")).trim({ threshold: 8 }).toBuffer({ resolveWithObject: true });
console.log("logo", logo.info.width, logo.info.height);
await sharp(logo.data).resize({ width: 900 }).webp({ quality: 90 }).toFile(out("brand/logo.webp"));
/* The round picture inside the logo, for the header and the browser tab. */
const k = logo.info.width / 902, cx = Math.round(447 * k), cy = Math.round(449 * k), r = Math.round(358 * k), ring = Buffer.from(`<svg width="${r * 2}" height="${r * 2}"><circle cx="${r}" cy="${r}" r="${r}"/></svg>`);
const mark = await sharp(logo.data).extract({ left: cx - r, top: cy - r, width: r * 2, height: r * 2 }).composite([{ input: ring, blend: "dest-in" }]).png().toBuffer();
await sharp(mark).resize(224).webp({ quality: 88 }).toFile(out("brand/mark.webp")); await sharp(mark).resize(180).png({ palette: true }).toFile(out("brand/icon.png"));
