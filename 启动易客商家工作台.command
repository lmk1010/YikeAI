#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
platform="${1:-pdd}"
case "$platform" in pdd|douyin) ;; *) printf '支持 pdd（拼多多）或 douyin（抖店）。\n'; exit 2 ;; esac
if [ ! -x node_modules/.bin/electron ]; then
  if ! command -v npm >/dev/null; then printf '请先安装 Node.js 和 npm。\n'; exit 1; fi
  npm ci
fi
# prod：默认连线上账号服务（src/main/account-session.js PROD_ORIGIN）。与离线演示、local 联调分开。
exec env -u SHOP_PILOT_MOCK -u YIKE_LOCAL_DEV -u YIKE_USER_DATA -u YIKE_TEST_BACKGROUND -u YIKE_PREVIEW_INACTIVE -u YIKE_PUBLIC_LOAD_CHECK YIKE_OPEN_OFFICIAL="$platform" node_modules/.bin/electron .
