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

### Limits and next steps
- The profile builder assumes a funnel or cup cap whose underside shows in a side view from above (chanterelle, horn of plenty, trumpet). Species with gills or pores under a domed cap (porcini, fly agaric, parasol) need a second view from below for the underside. Planned: a `views` list in the spec, one profile/texture source per surface.
- The far side of the mushroom is a repeat of the visible side. Fine for natural shapes; not for one-off marks.
- AI-generated reference images can get species details wrong. Check each one against a field guide before using it (ridge forking, gill spacing, ring, volva, colours).
- Image-to-3D services (Tripo, Meshy, Hunyuan3D) are an alternative route: they need an account, guess the hidden side, and produce heavy meshes that would need cleaning (simplify, re-bake, LODs) before use.


## Gilled species without a usable photo: `pipeline/gillmodel.mjs`
First species: the parasol (`game/assets/models/sp_parasol.glb`). Use it when the reference photos have a busy background (grass, leaves) or an unknown licence.
The photos are only looked at: proportions and colours are measured by hand and written into `pipeline/refmodels/<id>.json` (`source.measured`, `size`, `cap`, `gills`, `ring`, `palette`). **No photo pixels go into the model and the photos are not committed.**

What it builds, all procedural:
- cap top with planar UVs: pale woolly felt with radial fibres, a brown centre that breaks into torn scales (large and crowded inside, small and sparse at the margin), dark umbo, ragged margin;
- cap underside textured with radial gill lines, plus real two-sided gill blades in `lod0` (full gills free of the stem, 1 to 2 shorter ones between);
- stem with a bulbous base, a slight lean and a snakeskin pattern (broken zig-zag bands of scales, smoother above the ring);
- a thick, slightly tilted double ring that sits loose on the stem; a small soil clump.

Run `cd pipeline && node gillmodel.mjs refmodels/<id>.json`, then add the id to `SPECIES_MODELS`. Debug textures go to `pipeline/raw/refmodels/<id>/`. About 760 KB; `lod0` about 37k triangles, `lod1` about 3k.
To make another gilled species (fly agaric, dapperling, field mushroom), copy `parasol.json` and change sizes, palette and pattern settings; a new surface pattern needs a new branch in `texCapTop()` or `texStem()`.
