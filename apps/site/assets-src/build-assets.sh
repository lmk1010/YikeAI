#!/bin/sh
# 从 assets-src 生成站点用的 webp（截图源为 2x：2240×1440 = 1120×720 CSS 像素）。依赖 ImageMagick 7 与 cwebp。
# 输出图片按「CSS 宽 = 源宽 / 2」展示，保证截图内文字是原始大小、看得清。
set -e
cd "$(dirname "$0")"; S=shots; O=../assets/img
rm -f $O/*.webp
w(){ magick "$1" $2 PNG32:/tmp/_site.png; cwebp -quiet -q ${3:-80} /tmp/_site.png -o "$O/$4.webp"; }
# 整窗
w $S/inbox-chat.png "" 82 inbox
# 局部（去掉左侧导航，只留会话列表 + 对话）
w $S/inbox-chat.png "-crop 1632x1368+608+72 +repage" 82 inbox-main
w $S/inbox-evidence.png "-crop 918x547+661+447 +repage" 85 evidence
w $S/ticket.png "-crop 1632x1290+608+72 +repage" 82 ticket-main
w $S/settings-reply.png "-crop 1580x1340+580+100 +repage" 84 settings-reply-panel
w $S/settings-channels.png "-crop 1632x760+520+100 +repage" 84 channels-panel
w $S/admin-overview.png "-crop 2384x1626+416+0 +repage" 82 admin-overview
w $S/admin-usage.png "-crop 2384x1626+416+0 +repage" 82 admin-usage
w $S/00-auth.png "-crop 1300x660+710+540 +repage" 82 login-card
# 照片
w raw/night-warehouse.png "-resize 1920x" 55 photo-warehouse
# 图标（生成的 3×3 图标表，slice-sheet.py 切开后在 icons/）
mkdir -p ../assets/icons
for f in icons/*.png; do n=$(basename "$f" .png); magick "$f" -resize 144x144 -background none -gravity center -extent 144x144 PNG32:/tmp/_i.png; cwebp -quiet -q 88 -alpha_q 95 /tmp/_i.png -o ../assets/icons/$n.webp; done
# 平台图标与品牌
P=../../../src/renderer/assets
for n in douyin jd kuaishou taobao wechat xhs; do magick $P/channels/$n.png -resize 96x96 PNG32:/tmp/_p.png; cwebp -quiet -q 90 -alpha_q 95 /tmp/_p.png -o ../assets/platforms/$n.webp; done
magick $P/pinduoduo-channel.png -resize 96x96 PNG32:/tmp/_p.png; cwebp -quiet -q 90 -alpha_q 95 /tmp/_p.png -o ../assets/platforms/pdd.webp
cp $P/yike-mark.svg ../assets/yike-mark.svg
magick ../../../build/icons/yike-win-256.png -resize 64x64 PNG32:/tmp/_p.png; cwebp -quiet -q 90 /tmp/_p.png -o ../assets/favicon.webp
magick ../../../build/icons/yike-win-256.png -resize 32x32 ../favicon.ico
# 手机版：窄窗截图去掉左侧导航，按原始字号展示
magick \( $S/n-chat.png -crop 636x760+244+72 +repage \) \( $S/n-chat.png -crop 636x400+244+1320 +repage \) -append PNG32:/tmp/_site.png; cwebp -quiet -q 84 /tmp/_site.png -o $O/m-chat.webp
w $S/n-inbox.png "-crop 636x1400+244+72 +repage" 84 m-inbox
