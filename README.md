# Phoenix Prime website

Frontend only. Next.js, GSAP and Three.js.

| Command | What it does |
|---|---|
| `npm install` | once, after copying the project |
| `npm run dev` | work on the site at http://localhost:3140 |
| `npm run build` then `npm start` | the fast, final version, at the same address |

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

**The logo opening** is in `pages/site.json` under `opening`: `on` (true or false), `hours` (how long before the same visitor sees it again, 24 now) and `skip` (the text of the skip button). Its two pictures are `public/brand/opening-ring.webp` and `public/brand/opening-picture.webp`; if the logo changes, change these too.

## Connecting your REST API

Copy `.env.example` to `.env.local` and set `CONTENT_API_URL`. The site then asks for the same shapes as the files:

- `GET {CONTENT_API_URL}/pages/site` (also `home`, `mission`, `about`, `services`, `contact`)
- `GET {CONTENT_API_URL}/lists/services` (also `team`, `testimonials`)

An answer may be the plain JSON or `{ "data": ... }`. New content shows after about a minute. If the API is down or an answer has a wrong shape, the file is used and the reason is written to the server log. The exact shapes are in `src/content/types.ts`, the reading in `src/content/source.ts`.

`NEXT_PUBLIC_CONTACT_API_URL` receives the contact form as `POST` JSON: `name`, `email`, `phone`, `message`. Until it is set, the form opens the visitor's email app with the message ready.

## The 3D world

`src/world` holds the scene: `phoenix`, `land` (field), `sky`, `house`, `guide` (the feather), and `world` (camera and scroll). Devices without 3D get the still pictures in `public/world/still`.

`../house-3d` holds the Blender source of the house. After a change there, use a new empty folder for the bake (about an hour):

1. `run_bake.sh <blender.exe> <bake folder>` bakes the light. It can be started again after a stop and goes on where it was.
2. `python fill.py <bake folder> ground-day ground-night upper-day upper-night outside-day outside-night` repairs spots where surfaces touch.
3. `blender -b -P clean.py -- <bake folder>` with the same six names takes out the grain.
4. `python textures.py <bake folder> <site>/public/world` makes the web pictures.
5. In `site`: `node scripts/prepare-world.mjs <bake folder>` packs the model and gives it a new version, so browsers load the new files.

The model that belongs to the current light is kept in `../house-3d/baked`. Made with Blender 5.3.

**Clicks.** A click in a room moves something there, a click on the lamp switches it, a room in the open house takes you inside, and the phoenix, the sunflowers and the house front answer too. This is in `src/world/world.ts` (`pick`, `tap`) and the movements are in `src/world/house.ts` (`play`). A link like `/services#kitchen` opens the page inside that room.
