#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p public
name=vosk-model-small-ru-0.22
archive=public/$name.tar.gz
if [ -s "$archive" ]; then exit 0; fi
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
zip="$temp/model.zip"
if [ -n "${1:-}" ]; then cp "$1" "$zip"
else curl -fL --retry 3 "https://alphacephei.com/vosk/models/$name.zip" -o "$zip"; fi
echo "961d5ff98a17f4aa6de69864d0aa71fa5bac682301d2b5d17a3f24c5c99a46d4  $zip" | shasum -a 256 -c -
unzip -q "$zip" -d "$temp"
mv "$temp/$name" "$temp/model"
COPYFILE_DISABLE=1 tar czf "$temp/model.tar.gz" -C "$temp" model
mv "$temp/model.tar.gz" "$archive"
