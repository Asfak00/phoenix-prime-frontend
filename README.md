# Phoenix Prime website

Next.js, GSAP and Three.js, with a small dashboard for the two forms and the booked calls (SQLite, built into Node 22.13 or newer).

| Command | What it does |
|---|---|
| `npm install` | once, after copying the project |
| `npm run dev` | work on the site at http://localhost:3140 |
| `npm run build` then `npm start` | the fast, final version, at the same address |

## The dashboard, the forms and the calls

`/join/nurse` and `/join/patient` are the two forms. A visitor picks a time for a call and answers the questions. Everything about them is changed at `/admin`:

- **Requests**: the calls to make, all requests, status, private note, delete, download for Excel
- **Nurse form, Patient form**: every field (type, answers, order, rules, error messages, "show only when"), all texts, the button on the website, and if a call must be booked
- **Call times**: weekly hours, length, days off, time zone. The hours in the code (Monday to Friday, 9 to 5) are only a start

First set a password: `npm run admin:password`. The same command changes it and signs everybody out.

All of this is kept in one file, `data/phoenix.db` (or in `DATA_DIR`). So the site needs a server with a disk that stays, such as a VPS. On hosts that throw files away after each start (Vercel, Netlify) requests would get lost. Build and start with the same `DATA_DIR`, run one copy of the site, and back up the folder: it holds personal data. Behind a proxy, let the proxy set `X-Forwarded-For`, the limit against robots uses it. No emails are sent: new requests are only seen in the dashboard.

| File | What it is |
|---|---|
| `src/forms` | the shape of a form, its rules (the same in the browser and on the server), call times, the forms before the first change |
| `src/server` | database, requests, login |
| `src/app/admin`, `src/app/api` | the dashboard, and the addresses the forms send to |

## Where the content is

Every text and picture address is in `/content`. Nothing is written inside the pages.

| File | Shown on |
|---|---|
| `pages/site.json` | name, logo, phone, email, address, hours, menu, Google text |
| `pages/home.json`, `about.json`, `services.json`, `contact.json` | that page |
| `pages/mission.json` | mission, vision and reasons, on Home, About and Services |
| `lists/services.json`, `team.json`, `testimonials.json` | the services, people and reviews |

An empty phone, address or hours is hidden. The reviews part appears with the first review.
In `lists/services.json`, `room` is the room of the 3D home (bath, kitchen, medicine, laundry, skills, door, living, bedroom) and `time` (24 hour, like `08:30`) sets the light and the clock. `play` is the text of the small action in that room ("Turn the tap on or off"); leave it empty to hide the button.

**The opening** is in `pages/site.json` under `opening`: `on` (true or false), `hours` (how long before the same visitor sees it again; 0 now, so it plays on every page load) and `skip` (the text of the skip button). The logo coin uses `public/brand/opening-ring.webp` and `public/brand/opening-picture.webp`; if the logo changes, change these too.

## Connecting your REST API

Copy `.env.example` to `.env.local` and set `CONTENT_API_URL`. The site then asks for the same shapes as the files:

- `GET {CONTENT_API_URL}/pages/site` (also `home`, `mission`, `about`, `services`, `contact`)
- `GET {CONTENT_API_URL}/lists/services` (also `team`, `testimonials`)

An answer may be the plain JSON or `{ "data": ... }`. New content shows after about a minute. If the API is down or an answer has a wrong shape, the file is used and the reason is written to the server log. The exact shapes are in `src/content/types.ts`, the reading in `src/content/source.ts`.

`NEXT_PUBLIC_CONTACT_API_URL` receives the contact form as `POST` JSON: `name`, `email`, `phone`, `message`. Until it is set, the form opens the visitor's email app with the message ready.

## The 3D world

| File in `src/world` | What it is |
|---|---|
| `world.ts` | the camera path over the scroll (`setStops`), clicks, drawing |
| `story.ts` | the opening: seed, flowers, home, people, phoenix, with its own clock in seconds |
| `cast.ts`, `people.ts` | the five people, what they do in every room and outside, and the big things in the clouds |
| `house.ts` | the home, the wall that opens in pieces, what moves in the rooms |
| `phoenix.ts`, `guide.ts`, `land.ts`, `sky.ts` | the bird, the feather, the field, the sky |
| `shapes.ts` | the pictures made of sparks (hands, heart, shield and so on) |
| `ink.ts` | the photos that float in the scene (any figure with `data-ink`) and the dark shade behind texts (`data-veil`) |
| `post.ts`, `env.ts` | glow, blur and colour of the final picture, and reflections |

Devices without 3D, and visitors who ask for less movement, get still pictures or a calm version (`public/world/still`).

**When a text shows.** `data-cue="from to"` on an element says at which part of its scene it is there. The rules are at the top of `src/components/cues.ts`. A text that has begun to arrive always finishes and stays a moment, also when someone scrolls fast. `data-far` says how many metres in front of the camera a photo stands; nearer things cover it. All titles are normal page text in front of the 3D picture, with no glow and no blur, because the client wants them as clear as the small texts. If a title stands on something bright, darken the picture behind it with `data-veil`, never with light around the letters.

**The five people** (Maya, Sam, Rose, Walter, Leo) are invented figures. Their source is `../people-3d` (`people.py` makes the people, `props.py` the things they hold). They need Python with numpy, not Blender: `python people.py <new folder>` and `python props.py <same folder>`, then in `site`: `node scripts/prepare-people.mjs <new folder>`.

`../house-3d` holds the Blender source of the house. After a change there, use a new empty folder for the bake (about an hour):

1. `run_bake.sh <blender.exe> <bake folder>` bakes the light. It can be started again after a stop and goes on where it was.
2. `python fill.py <bake folder> ground-day ground-night upper-day upper-night outside-day outside-night` repairs spots where surfaces touch.
3. `blender -b -P clean.py -- <bake folder>` with the same six names takes out the grain.
4. `python textures.py <bake folder> <site>/public/world` makes the web pictures.
5. In `site`: `node scripts/prepare-world.mjs <bake folder>` packs the model.
6. `node scripts/prepare-pieces.mjs` cuts the front wall into boards, windows and shutters that can move, and gives the files a new version, so browsers load them again. Always run it after step 5.

The model that belongs to the current light is kept in `../house-3d/baked`. Made with Blender 5.3.

**Clicks.** People wave, big things spin away, the house wall answers a knock, a click in a room moves something there, a click on the lamp switches it, a room in the open house takes you inside, and the phoenix, the sunflowers, the sparks and the photos answer too. This is in `src/world/world.ts` (`pick`, `tap`), `cast.ts` (`greet`) and `house.ts` (`play`, `knock`). A link like `/services#kitchen` opens the page inside that room.
