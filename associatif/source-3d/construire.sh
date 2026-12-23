#!/usr/bin/env bash
# Régénère associatif/galaxie3d.js (la galaxie en 3D) à partir de source-3d/galaxie3d.js.
# Three.js et esbuild ne sont installés que le temps du calcul : le fichier produit est versionné,
# car la page est servie telle quelle avec une politique de sécurité qui n'autorise que ses propres scripts.
#   bash associatif/source-3d/construire.sh
set -euo pipefail
cd "$(dirname "$0")/.."
VERSION_THREE="0.188.0"
TMP="$(mktemp -d)"
trap 'cd /; find "$TMP" -delete' EXIT
(cd "$TMP" && npm init -y >/dev/null && npm install --silent "three@$VERSION_THREE" esbuild)
"$TMP/node_modules/.bin/esbuild" source-3d/galaxie3d.js \
  --bundle --minify --format=esm --target=es2020 --legal-comments=none \
  --alias:three="$TMP/node_modules/three/build/three.module.js" \
  --outfile=galaxie3d.js
echo "OK : associatif/galaxie3d.js ($(wc -c < galaxie3d.js) octets, Three.js $VERSION_THREE)"
