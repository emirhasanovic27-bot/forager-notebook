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
