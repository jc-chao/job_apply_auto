#!/usr/bin/env bash
# Zips extension/ into dist/form-autofill-<version>.zip, ready to upload in
# the Chrome Web Store developer dashboard (manifest.json at the zip root).
set -euo pipefail
cd "$(dirname "$0")/.."

version=$(node -p 'require("./extension/manifest.json").version')
out="dist/form-autofill-${version}.zip"

for size in 16 32 48 128; do
  [[ -f "extension/icons/icon-${size}.png" ]] || { echo "Missing icons; run: npm run assets" >&2; exit 1; }
done

mkdir -p dist
rm -f "$out"
(cd extension && zip -qr "../$out" . -x "README.md" -x ".*" -x "*/.*")
echo "$out"
unzip -l "$out"
