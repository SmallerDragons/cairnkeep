#!/usr/bin/env sh
# Builds dist/cairnkeep-<version>.zip containing only the extension's runtime files,
# ready to upload to the Chrome Web Store. Run from the repository root:  sh scripts/build-zip.sh
set -e
cd "$(dirname "$0")/.."
VERSION=$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' extension/manifest.json | head -n1)
mkdir -p dist
OUT="dist/cairnkeep-$VERSION.zip"
rm -f "$OUT"
( cd extension && zip -r -X -q "../$OUT" . -x '.*' -x '*/.*' -x '*.md' )
echo "Built $OUT"
unzip -l "$OUT"
