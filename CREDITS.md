# Forager's Notebook v2: asset credits and licences

Every third-party asset is CC0 1.0 (public domain). Attribution is not required, but we credit the authors anyway. The in-game Credits button shows the same list (from `assets/credits.json`). Source pages and download URLs for each file are in `pipeline/raw/provenance.json` when the pipeline is run.

| Asset | Source | Authors | Licence | Our edits |
|---|---|---|---|---|
| [Fern 02](https://polyhaven.com/a/fern_02) | Poly Haven | Rob Tuytel, Rico Cilliers | CC0 1.0 | simplified to 100%, textures WebP 512px, alpha merged |
| [Shrub 03](https://polyhaven.com/a/shrub_03) | Poly Haven | Rico Cilliers | CC0 1.0 | simplified to 60%, textures WebP 512px, alpha merged |
| [Nettle Plant](https://polyhaven.com/a/nettle_plant) | Poly Haven | Rob Tuytel, Rico Cilliers | CC0 1.0 | simplified to 50%, textures WebP 512px, alpha merged |
| [Dandelion 01](https://polyhaven.com/a/dandelion_01) | Poly Haven | Rob Tuytel, Rico Cilliers | CC0 1.0 | simplified to 30%, textures WebP 512px, alpha merged |
| [Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01) | Poly Haven | Kless Gyzen | CC0 1.0 | simplified to 12%, textures WebP 1024px |
| [Rock Moss Set 02](https://polyhaven.com/a/rock_moss_set_02) | Poly Haven | Kless Gyzen | CC0 1.0 | simplified to 12%, textures WebP 1024px |
| [Tree Stump 01](https://polyhaven.com/a/tree_stump_01) | Poly Haven | Rob Tuytel | CC0 1.0 | simplified to 6%, textures WebP 512px |
| [Tree Stump 02](https://polyhaven.com/a/tree_stump_02) | Poly Haven | Rob Tuytel | CC0 1.0 | simplified to 5%, textures WebP 512px |
| [Dead Tree Trunk](https://polyhaven.com/a/dead_tree_trunk) | Poly Haven | Rob Tuytel | CC0 1.0 | simplified to 4%, textures WebP 1024px |
| [Dry Branches Medium 01](https://polyhaven.com/a/dry_branches_medium_01) | Poly Haven | Rico Cilliers | CC0 1.0 | simplified to 15%, textures WebP 512px |
| [Forest Ground 01](https://polyhaven.com/a/forrest_ground_01) | Poly Haven | Rob Tuytel | CC0 1.0 | WebP 1024px |
| [Forest Leaves 02](https://polyhaven.com/a/forest_leaves_02) | Poly Haven | Rob Tuytel | CC0 1.0 | WebP 1024px |
| [Forest Ground 04](https://polyhaven.com/a/forest_ground_04) | Poly Haven | Rob Tuytel, Rico Cilliers | CC0 1.0 | WebP 1024px |
| [Brown Mud Leaves 01](https://polyhaven.com/a/brown_mud_leaves_01) | Poly Haven | Rob Tuytel | CC0 1.0 | WebP 1024px |
| [Pine Bark](https://polyhaven.com/a/pine_bark) | Poly Haven | Dimitrios Savva | CC0 1.0 | WebP 512px |
| [Bark Brown 02](https://polyhaven.com/a/bark_brown_02) | Poly Haven | Rob Tuytel | CC0 1.0 | WebP 512px |
| [LeafSet019](https://ambientcg.com/view?id=LeafSet019) | ambientCG | ambientCG (Lennart Demes) | CC0 1.0 | colour + opacity merged to WebP, leaf rectangles detected |
| [LeafSet016](https://ambientcg.com/view?id=LeafSet016) | ambientCG | ambientCG (Lennart Demes) | CC0 1.0 | colour + opacity merged to WebP, leaf rectangles detected |
| [LeafSet012](https://ambientcg.com/view?id=LeafSet012) | ambientCG | ambientCG (Lennart Demes) | CC0 1.0 | colour + opacity merged to WebP, leaf rectangles detected |
| [LeafSet014](https://ambientcg.com/view?id=LeafSet014) | ambientCG | ambientCG (Lennart Demes) | CC0 1.0 | colour + opacity merged to WebP, leaf rectangles detected |
| [LeafSet007](https://ambientcg.com/view?id=LeafSet007) | ambientCG | ambientCG (Lennart Demes) | CC0 1.0 | colour + opacity merged to WebP, leaf rectangles detected |
| [LeafSet023](https://ambientcg.com/view?id=LeafSet023) | ambientCG | ambientCG (Lennart Demes) | CC0 1.0 | colour + opacity merged to WebP, leaf rectangles detected |
| [Forest Grove](https://polyhaven.com/a/forest_grove) | Poly Haven | Dimitrios Savva, Jarod Guest | CC0 1.0 | none |
| [Hochsal Forest](https://polyhaven.com/a/hochsal_forest) | Poly Haven | Adrian Kubasa | CC0 1.0 | none |
| [Generic hand, left and right](https://github.com/immersive-web/webxr-input-profiles) | WebXR Input Profiles (npm `@webxr-input-profiles/assets` 1.0.20) | Amazon.com, Inc. and contributors | MIT | posed into a grip in code, skin material replaced |

Made in code (no external assets): all 22 mushroom models and their textures, tree trunks and branches, birch bark, the sky, grass, weather effects and the cabin.

Library: three.js r187 (MIT), loaded from the jsDelivr CDN.

## Species models

| Asset | Source | By | Licence | Our edits |
|---|---|---|---|---|
| Chanterelle (Cantharellus cibarius) model | Reference image made with Google Nano Banana 3 (Gemini image model), `pipeline/ref/chanterelle.webp` | emirhasanovic27-bot | Project asset, AI-generated reference | 3D model and textures built from the image by `pipeline/refmodel.mjs` |
| Porcini (Boletus edulis) model | Reference image made with Google Nano Banana (Gemini image model), `pipeline/ref/porcini.webp` | emirhasanovic27-bot | Project asset, AI-generated reference | 3D model and textures built from the image by `pipeline/refmodel-cap.mjs`; pore surface procedural |
| Parasol (Macrolepiota procera) model | Reference image made with Google Nano Banana (Gemini image model), `pipeline/ref/parasol.webp` | emirhasanovic27-bot | Project asset, AI-generated reference | 3D model and textures built from the image by `pipeline/refmodel-cap.mjs`; gills procedural in a fixed cream colour |
