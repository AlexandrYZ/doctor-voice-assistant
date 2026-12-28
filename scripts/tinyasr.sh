#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
dest=public/tinyasr
mkdir -p "$dest"
revision=39021c5372df3d311c9968583c60331e03ab097b
base=https://raw.githubusercontent.com/dkaraush/tinyasr/$revision
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT

asset() {
  path=$1
  digest=$2
  name=${path##*/}
  if [ -s "$dest/$name" ] && echo "$digest  $dest/$name" | shasum -a 256 -c - >/dev/null; then return; fi
  curl -fLsS --retry 3 "$base/$path" -o "$temp/$name"
  echo "$digest  $temp/$name" | shasum -a 256 -c -
  mv "$temp/$name" "$dest/$name"
}

asset web/tinyasr.wasm feaf674f85b66ff80243397f3c10f103d5eef92ffae277490601ea45af2eb0e7
asset models/silero_vad.onnx.gz 4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13
asset models/en-ru-uk.tzf.gz 5215d4e6c90b9c119f1267862d83833ba5b6ea9c28c5df4ebefe4265e26f2f53
