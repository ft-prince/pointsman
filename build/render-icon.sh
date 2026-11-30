#!/bin/sh
# Renders assets/logo.svg into the app icon: build/icon.png (1024, macOS inset and corner), build/icon.icns,
# resources/icon.png (window/tray). Uses headless Chrome. Run from the repo root: sh build/render-icon.sh
set -e
chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
tmp="$(mktemp -d)"
# macOS icon grid: 824px tile centred in 1024 with a soft shadow, transparent around it
{
  echo '<!doctype html><html><body style="margin:0;background:transparent">'
  echo '<div style="width:1024px;height:1024px;display:grid;place-items:center">'
  echo '<div style="width:824px;height:824px;border-radius:185px;overflow:hidden;box-shadow:0 10px 24px rgba(0,0,0,.28)">'
  sed 's/width="64" height="64"/width="824" height="824"/; s/rx="14"/rx="0"/' assets/logo.svg
  echo '</div></div></body></html>'
} > "$tmp/icon.html"
"$chrome" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
  --default-background-color=00000000 --window-size=1024,1024 \
  --screenshot="$tmp/icon.png" "file://$tmp/icon.html" 2>/dev/null
cp "$tmp/icon.png" build/icon.png
cp "$tmp/icon.png" resources/icon.png
set_dir="$tmp/icon.iconset"
mkdir "$set_dir"
for s in 16 32 64 128 256 512; do
  sips -z $s $s "$tmp/icon.png" --out "$set_dir/icon_${s}x${s}.png" >/dev/null
  d=$((s * 2))
  sips -z $d $d "$tmp/icon.png" --out "$set_dir/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$set_dir" -o build/icon.icns
rm -rf "$tmp"
echo "icon: build/icon.png build/icon.icns resources/icon.png"
