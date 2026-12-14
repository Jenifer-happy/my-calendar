#!/bin/bash
set -eu
id="$1"
[[ "$id" =~ ^[a-zA-Z0-9_-]+$ ]] || exit 1
p="content/photos/$id.jpg"
test ! -s "$p" || exit 0
curl -fsSL --max-time 18 --retry 1 --retry-delay 1 -o "$p.part" "https://cn.bing.com/th?id=OHR.${id}_1080x1920.jpg" && file "$p.part" | grep -q 'JPEG image data' && mv "$p.part" "$p"
