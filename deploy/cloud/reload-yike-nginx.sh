#!/usr/bin/env sh
set -eu
[ "${RENEWED_LINEAGE:-}" = /etc/letsencrypt/live/yike-auth-ip ] || exit 0
cd /opt/YikeAI/deploy/cloud
docker compose exec -T gateway nginx -t
docker compose exec -T gateway nginx -s reload
