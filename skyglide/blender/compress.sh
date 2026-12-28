#!/bin/sh
# meshopt-compress every exported model (needs @gltf-transform/cli on PATH or in $GT)
cd "$(dirname "$0")/../public/assets"
for f in props_forest.glb props_island.glb props_city.glb plane.glb tree/*.glb; do ${GT:-gltf-transform} meshopt "$f" "$f" --level medium --quantize-position 16 --quantize-texcoord 14 > /dev/null || echo "FAILED $f"; done
