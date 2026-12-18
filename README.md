# Khokana 3D

A detailed 3D map of Khokana (Lalitpur Ward 21, Nepal): 4,597 homes, the Rudrayani temple and square, Dey Pukhu, Shikali, lanes, terraces and hills.

**Open it:** serve this folder (for example VS Code *Go Live*) and open `index.html`. There is no build step.
After changing `data.js`, `known.js`, `village.js`, `models.js` or `landmarks.js`, run `node build.mjs`: it bakes `ground.js` again (about 20 s) when it is out of date.

## Put it online
1. Run `node build.mjs` (Node 18 or newer). It writes `dist/`: one self-contained `index.html` (3.8 MB, about 1.2 MB as sent),
   an `.htaccess` and the two library licences.
2. In cPanel's File Manager, upload everything in `dist/` to the site's folder, for example `public_html/` or a subfolder.
   Turn on *Show hidden files* to see `.htaccess`. No Node app, PHP or database is needed: it is a plain static page.
3. The site needs https for the GPS button: phones only share position with secure pages.

The `.htaccess` zips the page on the way out and makes browsers check for a new version on each visit, so an upload shows at once.
`?controls=0` after the address shows the map without buttons, for a picture frame on another site.

## What is real and what is estimated
- Real: home outlines and positions, roads, water and terrain.
- Matched by eye to drone videos and photos: the temple square, Dey Pukhu, and about 30 homes around them (`known.js`).
- Estimated: height, colour and details of all other homes, following what the 2019 drone scan and street photos show:
  brick between concrete frames, fronts painted towards the street, top rooms behind open roof terraces, washing, tanks and rice drying on the roofs.
- The fish pond north-west of the village is placed by eye.

To correct a home, add its number to `known.js`. The numbers come from `data.js`, so running `tools/bake.py` with different input data changes them.

## Files
| File | What it does |
|---|---|
| `data.js` | Map data, made by `tools/bake.py` |
| `ground.js` | Rice fields and terrace edges, worked out once by `tools/bake_ground.mjs` so the page does not spend seconds on them |
| `known.js` | Homes whose real look is known |
| `village.js`, `homes.js` | Build and draw homes, fields, trees, walls |
| `landmarks.js` | Temples, ponds and other hand-made models |
| `app.js`, `track.js` | Map, seasons, search; GPS walking and driving |
| `walk.js` | Walk around yourself: arrow keys or W A S D (Shift runs), or the round pad on phones |
| `quality.js` | High, medium, low and 2D modes for weaker phones |
| `build.mjs`, `tools/htaccess` | Pack the upload in `dist/` |

## Data credits
© OpenStreetMap contributors (ODbL) · Google Open Buildings and Microsoft footprints via VIDA (ODbL) · Letters: OpenFreeMap · Terrain: Mapzen/AWS · Weather: Open-Meteo
