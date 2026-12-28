#!/bin/bash
# Build the game: concatenate sources into one ES module, write index.html.
# ./build2.sh [test]  -> test build uses the local three.js copy instead of the CDN
set -e
cd "$(dirname "$0")"
OUT=game; mkdir -p $OUT/js
if [ "$1" = "test" ]; then TH="/vendor/package"; else TH="https://cdn.jsdelivr.net/npm/three@0.187.0"; fi
{
  cat src/00_head.js
  echo '{'
  cat src/01_assets.js src/01b_util.js src/02_render.js src/03_trees.js src/04_world.js src/05_mushrooms.js src/species.js src/recipes.js src/gear.js src/regions.js src/055_init.js src/06_game.js src/07_cabin.js src/08_gear.js src/09_map.js src/10_home.js src/11_room.js
  echo '}'
} > $OUT/js/forager.js
{
  cat src/shell.html
  echo "<script type=\"importmap\">{\"imports\":{\"three\":\"$TH/build/three.module.js\",\"three/addons/\":\"$TH/examples/jsm/\"}}</script>"
  echo '<script type="module" src="js/forager.js"></script>'
  echo '</body></html>'
} > $OUT/index.html
echo built $(wc -c < $OUT/js/forager.js) bytes
# The artifact host does not serve .glb/.hdr, so ship them as base64 text (decoded in binURL()).
for f in game/assets/models/*.glb game/assets/env/*.hdr; do [ -f "$f" ] && base64 -w0 "$f" > "$f.b64.txt"; done
