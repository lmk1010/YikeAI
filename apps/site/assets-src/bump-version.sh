#!/bin/sh
# 官网资源版本号：改了 assets/site.css、site.js、config.js 后运行，给页面里的引用加 ?v=<内容摘要>，
# 避免浏览器继续用缓存的旧样式（/assets/ 缓存 1 天）。用法：sh apps/site/assets-src/bump-version.sh
cd "$(dirname "$0")/.." || exit 1
V=$(cat assets/site.css assets/site.js assets/config.js | shasum | cut -c1-8)
for f in index.html */index.html; do
  sed -i.bak -E "s#(assets/(site\.css|site\.js|config\.js))(\?v=[0-9a-f]+)?\"#\1?v=$V\"#g" "$f" && rm -f "$f.bak"
done
echo "资源版本 $V"
