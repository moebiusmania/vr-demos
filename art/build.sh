#!/usr/bin/env bash
# Rebuild every asset in public/ from the Blender scripts.
# Needs Blender 5.2+ and ImageMagick; a GPU helps a lot. Pass task names to build only those.
set -euo pipefail
cd "$(dirname "$0")/.."

run() { echo "· $1"; blender -b --factory-startup --python-exit-code 1 -P art/build.py -- "$1" >"art/.render/$1.log" 2>&1 || { tail -20 "art/.render/$1.log"; exit 1; }; }
webp() { magick "art/.render/$1.png" ${4:-} -quality "$3" -define webp:method=6 "public/$2.webp"; }

ALL="models kit robots-toys hub-proxies cube-proxies hub-env cube-env labyrinth-env train-env robots-env train-track mat card title icon
     hub-set cube-set hub-room cube-room labyrinth-room train robots-level hero-portrait hero-landscape"
mkdir -p art/.render public/world public/launch
for task in ${*:-$ALL}; do
  run "$task"
  case "$task" in
    train) webp train-room world/train-room 84 ;;
    robots-level)
      webp robots-level world/robots-level 84
      webp robots-around world/robots-around 84 ;;
    train-track) webp train-track world/train-track 86 ;;
    mat) webp labyrinth-mat world/labyrinth-mat 86 ;;
    hub-set | cube-set) webp "$task" "world/$task" 88 ;;
    *-room) webp "$task" "world/$task" 84 ;;
    card) webp card world/card 90 ;;
    title) webp title launch/title 90 "-trim +repage" ;;
    hero-*) webp "$task" "launch/$task" 84 ;;
    icon)
      magick art/.render/icon.png public/icon-512.png
      magick art/.render/icon.png -resize 192x192 public/icon-192.png
      magick art/.render/icon.png -resize 180x180 public/apple-touch-icon.png ;;
  esac
done
