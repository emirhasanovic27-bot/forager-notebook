# Forager's Notebook

A 3D browser game about learning real European forest mushrooms. Walk an open forest, pick mushrooms, inspect them (cap, gills, ring, volva, smell, spore print), and sort them into edible, poisonous or "not sure". Rare finds score more, mildly poisonous mistakes cost points, and a deadly misidentification wipes your score. A journal records every species you have learned, and the mentor Vesna explains what you got wrong.

Every day starts and ends inside your cabin on the forest edge, a 3D room you walk around in. Edible finds go to the pantry shelves or the fridge, where they lose value each day (half as fast in the cold). Cook real European dishes on the wood stove (porcini risotto, morels in cream, kulajda, salted saffron milkcaps and more), dry mushrooms on a string or in an electric dryer so they keep, look through your photo album, and sell at the village market, where prices fall if you flood it and one item is in demand each day. Knowledge and coins are separate: knowledge comes from correct identification, coins from the market.

The cabin has running costs: electricity (light, fridge, dryer) is billed every 4 days and is cut if a bill stays unpaid, and every cooked dish burns a log of firewood. Coins also buy cabin upgrades: a bigger and colder fridge, a better stove and more pantry shelves, two steps each. Food that does not fit on the shelves stands in a crate on the floor and goes bad twice as fast.

Coins buy gear in four tiers (Basic, Medium, High, Premium): knife, basket, loupe, brush, compass, boots, raincoat and camera. Medium needs 100 knowledge, High needs 400 knowledge and 12 species, and each Premium item has its own challenge and is sold only by a travelling merchant every 7 days. The knife goes dull and is sharpened at the cabin. The knife and basket are visible in first person, and the basket fills as you pick. The camera takes photos that a nature magazine buys.

**Play it:** https://emirhasanovic27-bot.github.io/forager-notebook/ (first beta: [/beta/](https://emirhasanovic27-bot.github.io/forager-notebook/beta/))

Built with [three.js](https://threejs.org) r187, no bundler, no framework.

> **Not a foraging guide.** Species facts were checked against First Nature and Wikipedia but have not yet been reviewed by a mycologist. Never eat a wild mushroom based on a game.

## Run it

```bash
./build2.sh                      # joins src/ into game/js/forager.js and writes game/index.html
python3 -m http.server 8765      # any static server works
# open http://127.0.0.1:8765/game/index.html
```

`./build2.sh test` points the import map at a local three.js copy in `vendor/package/` (unpack the `three@0.187.0` npm tarball there) instead of the jsDelivr CDN.

The build also writes base64 `*.b64.txt` copies of the `.glb` and `.hdr` files, because the Claude artifact host does not serve those types. The game loads the `.b64.txt` versions, so always run the build before serving. Those copies are build output and are not committed.

Controls: WASD or arrow keys and mouse on desktop, on-screen stick and buttons on touch devices. Graphics quality (low, medium, high) is in the menu.

## Deploying

Every push to `main` runs `.github/workflows/pages.yml`, which builds the game and the beta and publishes them to GitHub Pages.

## Layout

| Path | What it is |
|---|---|
| `src/` | Game source in numbered files, concatenated in order by `build2.sh` |
| `src/species.js` | The 22 real species: traits, edibility, look-alikes, rarity |
| `src/recipes.js` | Market prices, shelf life, the 17 real European recipes, and the electricity and firewood costs |
| `src/07_cabin.js` | Cabin panels: pantry, stove and market |
| `src/gear.js` | Gear data: 8 items × 4 tiers, unlock rules, premium challenges, loupe close-ups |
| `src/08_gear.js` | Gear tab, merchant cart, gear in hand, compass and map, photos |
| `src/10_home.js` | Electricity, firewood, fridge, drying, cabin upgrades and the photo album |
| `src/11_room.js` | The walk-in cabin interior: room, furniture, stations, light and window views |
| `game/assets/` | Processed assets: models (`.glb`, meshopt), HDR skies, WebP textures, leaf atlases, `credits.json` |
| `pipeline/` | Asset pipeline: `fetch.py` downloads from Poly Haven and ambientCG, `build.mjs` optimises them |
| `tools/` | Headless Chrome screenshot scripts for visual checks |
| `beta/` | The first playable beta (single-file build, procedural art only), kept for reference |
| `PIPELINE.md` | How the asset and render pipeline works, meant to be reused for other three.js games |
| `CREDITS.md` | Every third-party asset, its author and licence |

## Rebuilding assets

```bash
cd pipeline
npm install
python3 fetch.py        # downloads into pipeline/raw/ and writes provenance.json
node build.mjs assets.json raw   # writes optimised files into game/assets/
# cabin furniture and wall textures:
python3 fetch.py cabin_candidates.json raw && node build.mjs cabin.json raw
```

Details are in [PIPELINE.md](PIPELINE.md).

## Licences

All third-party assets are CC0 1.0 from [Poly Haven](https://polyhaven.com) and [ambientCG](https://ambientcg.com); see [CREDITS.md](CREDITS.md). The mushrooms, trees, sky, grass, weather and cabin are generated in code. three.js is MIT. No licence has been chosen yet for the game code itself.

## Repository size

Processed assets are about 22 MB, with no single file over 2 MB, so they are stored as normal git files rather than Git LFS. If larger source assets (raw downloads, 4K textures) are ever committed, move `*.glb`, `*.hdr` and large textures to LFS first.

**Map and Mushroom Stars:** the title screen has a Map of six forests. Hollowmere Wood is home; the others show "?" until opened. Each forest has 10 Mushroom Stars (src/regions.js); 6 stars plus enough total knowledge open the next forest. The new forests themselves are not built yet.
