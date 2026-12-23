#!/usr/bin/env sh
# On the target Ubuntu host, as root. Creates only missing secrets; never prints or replaces them.
set -eu
[ "$(id -u)" = 0 ] || { echo '请以 root 执行。' >&2; exit 1; }
umask 077
dir=/etc/yike-cloud/secrets
install -d -m 0700 /etc/yike-cloud "$dir"
# internal_admin_token：auth 内网管理接口与 brain（易客后台）之间的共享密钥
for name in mysql_app_password mysql_root_password internal_admin_token; do
  [ ! -e "$dir/$name" ] || continue
  tmp=$(mktemp "$dir/.new.XXXXXX")
  trap 'rm -f -- "$tmp"' EXIT HUP INT TERM
  openssl rand -hex 32 > "$tmp"
  chmod 0444 "$tmp"
  ln "$tmp" "$dir/$name"
  rm -f -- "$tmp"
  trap - EXIT HUP INT TERM
done
