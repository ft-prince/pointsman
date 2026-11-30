#!/bin/sh
# Renders og-image.svg to og-image.png (1200x630) with headless Chrome, using Overpass from Google Fonts.
# Run from anywhere: sh marketing/render-og.sh
set -e
dir="$(cd "$(dirname "$0")" && pwd)"
html="$dir/og-image.html"
chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

{
  echo '<!doctype html><html><head><meta charset="utf-8">'
  echo '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Overpass:wght@400;800&family=Overpass+Mono:wght@400;700&display=block">'
  echo '<style>html,body{margin:0;padding:0;background:#f5f4f1}svg{display:block}</style></head><body>'
  cat "$dir/og-image.svg"
  echo '</body></html>'
} > "$html"

"$chrome" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
  --virtual-time-budget=8000 --window-size=1200,630 \
  --screenshot="$dir/og-image.png" "file://$html"
rm -f "$html"
echo "wrote $dir/og-image.png"
