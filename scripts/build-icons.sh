#!/bin/zsh
# Regenerate app icons from the vector mark. macOS follows the Big Sur dock grid (824px body on a
# 1024 canvas + soft shadow) so the icon sits at the same visual size as other apps. Windows .ico
# renders every size straight from the vector so 16/24/32px stay crisp.
set -euo pipefail
cd "$(dirname "$0")/.."
out=build/icons; mkdir -p $out; tmp=$(mktemp -d)
glyph='<path d="M11 16h12l11 15-7.5 9.5L11 19z" fill="#8DD9C5"/><path d="M41 16h12v3L35 42H22l19-26Z" fill="#F6F9FE"/><path d="m31 46 10-13v15h-10v-2Z" fill="#9EBAE7"/>'
cat > $tmp/mac.svg <<SVG
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
 <defs><filter id="s" x="-15%" y="-15%" width="130%" height="135%"><feDropShadow dx="0" dy=".8" stdDeviation=".9" flood-color="#000" flood-opacity=".3"/></filter>
 <linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2A4874"/><stop offset="1" stop-color="#1E3556"/></linearGradient></defs>
 <g transform="translate(100 100) scale(12.875)"><rect width="64" height="64" rx="14.4" fill="url(#g)" filter="url(#s)"/>$glyph</g>
</svg>
SVG
cat > $tmp/win.svg <<SVG
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect x="2" y="2" width="60" height="60" rx="13" fill="#233C61"/>$glyph</svg>
SVG
rsvg-convert -w 1024 -h 1024 $tmp/mac.svg -o $out/yike-mac-1024.png
set=$tmp/yike.iconset; mkdir -p $set
for s in 16 32 128 256 512; do
 rsvg-convert -w $s -h $s $tmp/mac.svg -o $set/icon_${s}x${s}.png
 rsvg-convert -w $((s*2)) -h $((s*2)) $tmp/mac.svg -o $set/icon_${s}x${s}@2x.png
done
iconutil -c icns $set -o $out/yike.icns
for s in 16 20 24 32 40 48 64 128 256; do rsvg-convert -w $s -h $s $tmp/win.svg -o $tmp/w$s.png; done
magick $tmp/w16.png $tmp/w20.png $tmp/w24.png $tmp/w32.png $tmp/w40.png $tmp/w48.png $tmp/w64.png $tmp/w128.png $tmp/w256.png $out/yike.ico
cp $tmp/w256.png $out/yike-win-256.png
rm -rf $tmp; ls -la $out
