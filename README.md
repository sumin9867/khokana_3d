# Khokana 3D

A detailed 3D map of Khokana (Lalitpur Ward 21, Nepal): 4,597 homes, the Rudrayani temple and square, Dey Pukhu, Shikali, lanes, terraces and hills.

**Open it:** serve this folder (for example VS Code *Go Live*) and open `index.html`. There is no build step.
`node build.mjs` packs everything into one file, `dist/khokana3d.html`.

## What is real and what is estimated
- Real: home outlines and positions, roads, water and terrain.
- Matched by eye to drone videos and photos: the temple square, Dey Pukhu, and about 30 homes around them (`known.js`).
- Estimated: height, colour and details of all other homes. Google Street View has no imagery in Khokana (checked at five points, December 2026).
- The fish pond north-west of the village is placed by eye.

To correct a home, add its number to `known.js`. The numbers come from `data.js`, so running `tools/bake.py` with different input data changes them.

## Files
| File | What it does |
|---|---|
| `data.js` | Map data, made by `tools/bake.py` |
| `known.js` | Homes whose real look is known |
| `village.js`, `homes.js` | Build and draw homes, fields, trees, walls |
| `landmarks.js` | Temples, ponds and other hand-made models |
| `app.js`, `track.js` | Map, seasons, search; GPS walking and driving |
| `quality.js` | High, medium, low and 2D modes for weaker phones |
| `embed.js` | Control from another app (`Khokana3D.send`) |

## Data credits
© OpenStreetMap contributors (ODbL) · Google Open Buildings and Microsoft footprints via VIDA (ODbL) · Letters: OpenFreeMap · Terrain: Mapzen/AWS · Weather: Open-Meteo
