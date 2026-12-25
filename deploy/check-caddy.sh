#!/usr/bin/env bash
set -euo pipefail

version=2.11.9
archive="caddy_${version}_linux_amd64.tar.gz"
checksum=5b8cb7faf8726a2028ad96a66e54e6e81e8f361bc6175e5d22bbd997cc5177fb
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
curl --fail --silent --show-error --location --retry 2 \
  "https://github.com/caddyserver/caddy/releases/download/v$version/$archive" -o "$tmp/$archive"
(cd "$tmp" && printf '%s  %s\n' "$checksum" "$archive" | sha256sum --check)
tar -xzf "$tmp/$archive" -C "$tmp" caddy
sed 's/PUBLIC_IPV4/192.0.2.1/g' deploy/Caddyfile.ip > "$tmp/Caddyfile"
"$tmp/caddy" validate --config "$tmp/Caddyfile" --adapter caddyfile
