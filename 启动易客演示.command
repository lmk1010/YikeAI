#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
if ! command -v npm >/dev/null; then
  printf '请先安装 Node.js 和 npm。\n'
  exit 1
fi
if [ ! -x node_modules/.bin/electron ]; then npm ci; fi
exec npm run start:mock
