#!/usr/bin/env bash
set -euo pipefail

tmp=$(mktemp -d)
trap 'sudo rm -rf "$tmp"' EXIT
mkdir -p "$tmp"/{bin,caddy,app/releases}
cp -R release "$tmp/app/staging"
sed -e "s|/opt/slamcraft|$tmp/app|g" \
    -e "s|/etc/caddy|$tmp/caddy|g" \
    -e "s|/etc/slamcraft.env|$tmp/slamcraft.env|g" deploy/ssm-release.sh > "$tmp/deploy"
printf 'SLAMCRAFT_ORIGIN=https://192.0.2.1\n' > "$tmp/slamcraft.env"
sed 's/PUBLIC_IPV4/192.0.2.1/g' deploy/Caddyfile.ip > "$tmp/caddy/Caddyfile"

cat > "$tmp/bin/systemctl" <<'MOCK'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$FIXTURE/commands"
MOCK
cat > "$tmp/bin/runuser" <<'MOCK'
#!/usr/bin/env bash
exit 0
MOCK
cat > "$tmp/bin/curl" <<'MOCK'
#!/usr/bin/env bash
case "${*: -1}" in
  http://127.0.0.1:8787/api/rooms/status) printf '{"online":true}\n' ;;
  https://192.0.2.1/) grep -q 'broken proxy' "$FIXTURE/caddy/Caddyfile" && exit 22
                     printf '<body data-multiplayer="true">\n' ;;
  https://192.0.2.1/api/rooms/status) printf 404 ;;
  https://192.0.2.1/api/rooms/socket) printf 101; exit 28 ;;
esac
MOCK
chmod +x "$tmp/bin/"*
deploy() { sudo env "FIXTURE=$tmp" "PATH=$tmp/bin:$PATH" bash "$tmp/deploy"; }
stage() { printf '%040d\n' "$1" > "$tmp/app/staging/.revision"; }

touch "$tmp/commands"
stage 1
deploy
test "$(cat "$tmp/commands")" = 'restart slamcraft.service'
: > "$tmp/commands"

stage 2
printf '\n# proxy-only change\n' >> "$tmp/app/staging/Caddyfile.ip"
deploy
test "$(cat "$tmp/commands")" = 'reload caddy.service'
: > "$tmp/commands"

stage 3
printf '\n<!-- game change -->\n' >> "$tmp/app/staging/index.html"
deploy
test "$(cat "$tmp/commands")" = 'restart slamcraft.service'
: > "$tmp/commands"

stage 4
printf '\n<!-- another game change -->\n' >> "$tmp/app/staging/index.html"
printf '\n# broken proxy\n' >> "$tmp/app/staging/Caddyfile.ip"
if deploy; then
  echo 'Expected combined release to fail and roll back.' >&2
  exit 1
fi
test "$(cat "$tmp/app/current/.revision")" = "$(printf '%040d' 3)"
test "$(grep -c '^reload caddy.service$' "$tmp/commands")" = 2
test "$(grep -c '^restart slamcraft.service$' "$tmp/commands")" = 2
test ! -e "$tmp/app/pending-deploy"
! grep -q 'broken proxy' "$tmp/caddy/Caddyfile"
