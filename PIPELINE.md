# Forager's Notebook v2: visual and asset pipeline

Reusable for future three.js games.

## Layout
- `src/` game source, split into numbered files. `build2.sh` joins them into `game/js/forager.js` and writes `game/index.html` (three.js r187 from jsDelivr; `./build2.sh test` uses a local copy in `vendor/`).
- `pipeline/assets.json` lists the assets to use (Poly Haven id or ambientCG id, target size, simplify ratio).
- `pipeline/fetch.py` downloads from the Poly Haven and ambientCG APIs into `pipeline/raw/` and writes `provenance.json` (licence, authors, URLs).
- `pipeline/build.mjs` (gltf-transform + sharp) welds, simplifies, dedups and prunes meshes, converts textures to WebP, merges separate alpha maps, compresses with meshopt, packs ground/bark texture sets (diff/nor/arm), finds leaf rectangles in atlases and writes `game/assets/credits.json`.
- `tools/shot.mjs`, `shots.mjs`, `sheet.mjs` take headless Chrome screenshots (serve the folder on 127.0.0.1:8765 first).

## Hosting quirk
The Claude artifact host does not serve `.glb` or `.hdr`. `build2.sh` writes `*.b64.txt` copies and `binURL()` in `01_assets.js` decodes them. Publish only the `.b64.txt` files; the raw files stay for other engines.

## Rendering
- Quality tiers low / medium / high (Graphics menu, saved in localStorage). Touch devices start on medium, low-memory devices on low. Dynamic resolution aims for about 22 ms a frame.
- Post chain: HDR render target with depth, height fog + sun inscatter + light shafts, depth of field (high only), bloom, ACES tone mapping, SMAA or FXAA. Low tier skips post.
- Terrain blends 4 photo-scanned ground sets with height blending, anti-tiling and wetness. Trees are procedural with real leaf atlases and 2 LODs; plants and props are instanced and refilled by distance.

## Network
The cloud environment's allowlist includes api.polyhaven.com, dl.polyhaven.org, ambientcg.com and acg-download.struffelproductions.com for the fetch step.

## Species models from a reference image
Pilot: the chanterelle (`game/assets/models/sp_chanterelle.glb`). The plan is to make every species this way.
No account, API key or GPU is needed: everything runs in Node with the pipeline's own packages.

### What you need per species
1. **One image** in `pipeline/ref/<id>.webp` (lossless WebP or PNG; lossy files add noise to the textures). Rules:
   - the whole mushroom, side view, camera a little above (about 15 to 30 degrees), cap rim clearly visible as an ellipse;
   - plain background that differs from the mushroom (grey or white), no other objects, nothing cut off;
   - the stem base with its soil, if you want soil and roots on the model;
   - even, soft light (hard shadows end up in the textures).
   Record where the image came from (own photo, AI generator and which one, or a licensed source).
2. **A spec** `pipeline/refmodels/<id>.json`. Copy `chanterelle.json` and change:
   - `source`: origin of the image (goes into the in-game credits);
   - `rows`: four image rows: `rimTop` (top of the rim ellipse), `rimFront` (bottom of the rim ellipse, front edge), `base` (where the stem enters the soil), `soilBottom`;
   - `size.capRadiusM`: real cap radius in metres (from `species.js`);
   - `cap` (funnel depth and flesh thickness), `lobes` (how wavy the rim is), `surfaces` (normal-map strength, de-lighting, furrow flattening), `grade` (albedo gain and saturation), `lods`.
3. Run `cd pipeline && node refmodel.mjs refmodels/<id>.json`, then add the id to `SPECIES_MODELS` in `src/01_assets.js` and run `./build2.sh`.

### What the script does
1. Finds the mushroom: saturated or very dark pixels, largest connected piece, small holes closed.
2. Reads the silhouette row by row: half-width = radius, mid-point = a bent stem axis. The rim ellipse gives the camera tilt.
3. Revolves that profile around the bent axis into one closed surface (stem, ridged underside, rolled margin, funnel top), with seeded waves on the rim.
4. Bakes the textures by projecting every texel back into the image. The camera sees about a quarter of the way round, so that strip is repeated four times, cross-faded at the joins. The inside of the funnel is taken from the far wall, which is the part you can see.
5. De-lights the colour (removes the photo's soft shading), pulls furrow shadows part-way out, grades it to an albedo in linear light, and makes a normal map from the fine detail.
6. Adds a soil clump with roots (vertex colours), writes two LODs (`lod0` about 21k triangles for the inspect view, `lod1` about 3k for the forest), meshopt-compressed, WebP textures. About 390 KB.
7. Writes `pipeline/raw/refmodels/<id>/overlay.png` (outline, key rows and profile drawn on the image: check this first when tuning `rows`), `albedo.png`, `normal.png` and `provenance.json`, and updates the species entry in `game/assets/credits.json`.

Check the result: serve the repo root on 127.0.0.1:8765 and run
`NODE_PATH=pipeline/node_modules:$(npm root -g) node tools/modelshot.mjs out.png "m=sp_<id>&lod=0&yaw=0" "m=sp_<id>&lod=0&yaw=120" "m=sp_<id>&lod=1"` (needs `./build2.sh test`'s `vendor/` copy of three.js).

In the game, `buildMushroom()` uses the model when `ASSET.species[id]` exists (with a random turn, size and slight squash per find) and falls back to the procedural builder otherwise.

### Cap-and-stem species: `refmodel-cap.mjs`
For a domed, conical or flat cap with gills or pores underneath (porcini first; parasol, fly agaric, russulas, boletes...).
Run `cd pipeline && node refmodel-cap.mjs refmodels/<id>.json`. Shared helpers live in `pipeline/reflib.mjs`.
- **Image**: a side view, camera about level, ideally a cut-out PNG with an alpha channel (the mask then comes from alpha; otherwise from colour as above).
- **Profile** in three parts, all read straight from the silhouette: stem (from `rows.base` up to `rows.stemTop`, a ring is just part of it), underside (from the stem top out to `rows.margin`) and cap top (from `rows.margin` over the widest row to `rows.capTop`). `rows.margin` is the lowest row of the cap's side that the photo shows; below it the surface turns under.
- **Underside** (`under`): its colour is the median of the `under.sample` box in the image. `kind: "pores"` draws jittered pits (`cellPx`, `poreFrac`, `pitDark`, `pitTint`); `kind: "gills"` draws radial gills (`count`) and, in lod0, adds real gill blades between the flesh and the silhouette's lower edge (`depth`, `freeGap` for free gills). It uses its own planar texture (`tex.under`).
- **Apex and foot** (`apex.patch`, `foot.patch`): where the four strip copies meet, a flat patch of the photo (a box `[x0,y0,x1,y1]` on a camera-facing part) is laid on and colour-matched, so no star shows. `apex.blend` is the radius it covers, as a fraction of the cap radius.
- **Surfaces** take `spread` (below 1 keeps the projection away from the silhouette's grazing edges; 0.7 suits a domed cap) besides `normal`, `delight`, `flatten`.
- Debug images in `pipeline/raw/refmodels/<id>/`: `overlay.png` (outline, key rows, profile, sample box), `albedo.png`, `normal.png`, `under_albedo.png`, `under_normal.png`.

### Limits and next steps
- The profile builder assumes a funnel or cup cap whose underside shows in a side view from above (chanterelle, horn of plenty, trumpet). Species with gills or pores under a domed cap (porcini, fly agaric, parasol) need a second view from below for the underside. Planned: a `views` list in the spec, one profile/texture source per surface.
- The far side of the mushroom is a repeat of the visible side. Fine for natural shapes; not for one-off marks.
- AI-generated reference images can get species details wrong. Check each one against a field guide before using it (ridge forking, gill spacing, ring, volva, colours).
- Image-to-3D services (Tripo, Meshy, Hunyuan3D) are an alternative route: they need an account, guess the hidden side, and produce heavy meshes that would need cleaning (simplify, re-bake, LODs) before use.

Hand colour overrides in a cap-and-stem spec: `under.colour` (gills or pores) and `ring.colour` (ring albedo, applied after de-lighting so the image's detail stays). Use them when that part is in shadow in the image, as with the parasol.

### White-background references (Nano Banana prompts, Dec 2026)
The 19 species added on 2026-12-21 come from JPEG side views on plain white, made with the prompts in the project doc "Nano Banana promptovi za gljive".
- `mask: { "white": 244, "erode": 1 }` (both builders): background = near-white pixels connected to the image border; white highlights inside the mushroom stay. `erode` trims the bright JPEG halo.
- `cap.edgeRow` (refmodel-cap.mjs): the camera sits slightly below the cap, so between the cap's front edge and its widest row the photo shows gills or pores. Cap-top texels below `edgeRow` are mirrored back up onto the cap skin.
- Funnel species (false chanterelle, saffron and woolly milkcaps, hedgehog) use `refmodel.mjs`; all others use `refmodel-cap.mjs` (morels as a cap with almost no underside).
- Stump species with `cluster` in `species.js` (woodtuft, funeral bell) are placed as a tuft of model copies by `buildFromModel()`.
