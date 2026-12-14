#!/bin/bash
set -u
cd "$(dirname "$0")/.."
mkdir -p .build
for year in {2020..2027}; do
 (curl -fsSL --max-time 18 -o ".build/$year.json" "https://cdn.jsdelivr.net/gh/NateScarlet/holiday-cn@master/$year.json" || curl -fsSL --max-time 15 -o ".build/$year.json" "https://raw.githubusercontent.com/NateScarlet/holiday-cn/master/$year.json") &
done
curl -fsSL --max-time 22 -o .build/archive.md 'https://cdn.jsdelivr.net/gh/niumoo/bing-wallpaper@main/zh-cn/bing-wallpaper.md' &
wait
ls -lh .build/*; head -c 240 .build/2027.json
