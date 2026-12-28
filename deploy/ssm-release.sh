#!/usr/bin/env bash
set -euo pipefail

base=/opt/slamcraft
staging=$base/staging
current=$base/current
pending=$base/pending-deploy
config=/etc/caddy/Caddyfile
environment=/etc/slamcraft.env
service_dropin=/etc/systemd/system/slamcraft.service.d/site-access.conf
verifier=/etc/slamcraft/site-passphrase.hash
probe_socket=/run/slamcraft/deploy.sock
[[ $EUID == 0 ]]
exec 9>"$base/deploy.lock"
flock 9

swap=$(mktemp -d "$base/.switch.XXXXXX")
proxy_swap=$(mktemp /etc/caddy/.slamcraft.XXXXXX)
cleanup() { rm -rf -- "$swap"; rm -f -- "$proxy_swap"; }
trap cleanup EXIT

switch_to() {
  rm -f "$swap/link"
  ln -s "$1" "$swap/link"
  mv -Tf "$swap/link" "$current"
}

install_proxy() {
  install -o root -g root -m 0644 "$1" "$proxy_swap" || return 1
  mv -Tf "$proxy_swap" "$config"
}

app_healthy() {
  curl -fsS --max-time 2 -X POST http://127.0.0.1:8787/api/rooms/status |
    /usr/bin/grep -F '"online":true' >/dev/null
}

upgrade_status() {
  local path=$1; shift
  curl "${https[@]}" "$@" --http1.1 --max-time 2 --no-show-error -o /dev/null -w '%{http_code}' \
    -H "Origin: $origin" -H 'Connection: Upgrade' -H 'Upgrade: websocket' \
    -H 'Sec-WebSocket-Version: 13' -H 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==' \
    "$origin$path" || [[ $? == 28 ]]
}

proxy_healthy() {
  local status module
  local -a credentials=()
  if [[ -f $current/multiplayer/site-access.mjs ]]; then
    curl "${https[@]}" --fail "$origin/" | grep -F 'Unlock site' >/dev/null || return 1
    status=$(curl "${https[@]}" -o /dev/null -w '%{http_code}' "$origin/solar/app.mjs") || return 1
    [[ $status == 401 ]] || return 1
    status=$(upgrade_status /api/rooms/socket) || return 1
    [[ $status == 401 ]] || return 1
    curl -fsS --max-time 3 --unix-socket "$probe_socket" -X POST http://localhost/ \
      -o "$swap/probe-header" || return 1
    credentials=(--header "@$swap/probe-header")
  fi
  curl "${https[@]}" "${credentials[@]}" --fail "$origin/" | grep -F 'data-multiplayer="true"' >/dev/null || return 1
  curl "${https[@]}" "${credentials[@]}" --fail "$origin/solar/app.mjs" -o /dev/null || return 1
  status=$(curl "${https[@]}" -o /dev/null -w '%{http_code}' -X POST "$origin/api/rooms/status") || return 1
  [[ $status == 404 ]] || return 1
  # A successful upgrade can time out while the socket waits for room credentials.
  status=$(upgrade_status /api/rooms/socket "${credentials[@]}") || return 1
  [[ $status == 101 ]] || return 1
  if [[ -f $current/games/sailing/index.html ]]; then
    curl "${https[@]}" --fail "$origin/games/sailing/" | grep -F 'Unlock site' >/dev/null || return 1
    status=$(curl "${https[@]}" -o /dev/null -w '%{http_code}' "$origin/games/sailing/vendor/three.module.js") || return 1
    [[ $status == 401 ]] || return 1
    status=$(upgrade_status /api/sailing/socket) || return 1
    [[ $status == 401 ]] || return 1
    curl "${https[@]}" "${credentials[@]}" --fail "$origin/games/sailing/" | grep -F 'data-hosted="true"' >/dev/null || return 1
    # The entry module alone is insufficient: any blocked transitive import
    # prevents the browser from initializing both lobby buttons.
    for module in "$current"/games/sailing/*.mjs; do
      curl "${https[@]}" "${credentials[@]}" --fail "$origin/games/sailing/${module##*/}" -o /dev/null || { echo "Sailing HTTPS module unavailable: ${module##*/}" >&2; return 1; }
    done
    curl "${https[@]}" "${credentials[@]}" --fail "$origin/games/sailing/vendor/three.module.js" -o /dev/null || return 1
    status=$(upgrade_status /api/sailing/socket "${credentials[@]}") || return 1
    [[ $status == 101 ]] || return 1
  fi
}

wait_for_app() {
  local attempt
  for attempt in {1..15}; do
    if app_healthy; then return 0; fi
    sleep 1
  done
  return 1
}

rollback() {
  local previous
  previous=$(cat "$pending/previous") || return 1
  if [[ -n $previous ]]; then
    [[ -d $previous ]] || return 1
    echo "Restoring release $(cat "$previous/.revision")." >&2
    switch_to "$previous" || return 1
  fi
  if [[ -f $pending/reload-caddy ]]; then
    install_proxy "$pending/Caddyfile" || return 1
    systemctl reload caddy.service || return 1
  fi
  if [[ -f $pending/update-service ]]; then
    if [[ -f $pending/site-access.conf ]]; then
      install -m 0644 "$pending/site-access.conf" "$service_dropin" || return 1
    else
      rm -f "$service_dropin" || return 1
    fi
    systemctl daemon-reload || return 1
  fi
  if [[ -z $previous ]]; then
    systemctl stop slamcraft.service || return 1
    rm -f "$current" || return 1
  else
    if [[ -f $pending/restart-app ]]; then
      systemctl restart slamcraft.service || return 1
    fi
    wait_for_app && proxy_healthy || return 1
  fi
  mv -T "$pending" "$swap/recovered"
}

origin=$(sed -n 's/^[[:space:]]*SLAMCRAFT_ORIGIN=//p' "$environment")
if [[ ! $origin =~ ^https://([0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3})$ ]]; then
  echo 'Set SLAMCRAFT_ORIGIN in /etc/slamcraft.env to the HTTPS static IPv4 origin.' >&2
  exit 1
fi
ip=${BASH_REMATCH[1]}
https=(--silent --show-error --max-time 5 --noproxy '*' --connect-to "$ip:443:127.0.0.1:443")

if [[ -d $pending ]] && ! rollback; then
  echo 'Recovery failed. Restore the previous service configuration before retrying.' >&2
  exit 1
fi

revision=$(cat "$staging/.revision")
[[ $revision =~ ^[0-9a-f]{40}$ ]]
previous=$(readlink "$current" || true)
[[ -f $config ]]
if [[ -f $staging/multiplayer/site-access.mjs && ! -s $verifier ]]; then
  echo 'Provision the site passphrase on the VM before deploying this release.' >&2
  exit 1
fi
sed "s/PUBLIC_IPV4/$ip/g" "$staging/Caddyfile.ip" > "$proxy_swap"
chmod 0644 "$proxy_swap"
runuser -u caddy -- /usr/bin/caddy validate --config "$proxy_swap" --adapter caddyfile
if [[ -n $previous && -f $previous/.revision && $(cat "$previous/.revision") == "$revision" ]] &&
    cmp -s "$proxy_swap" "$config" && app_healthy && proxy_healthy; then
  echo "Already running $revision"
  exit 0
fi

release=$(mktemp -d "$base/releases/$revision.XXXXXX")
cp -R "$staging"/{.revision,index.html,package.json,solar,multiplayer,games,node_modules} "$release/"
chown -R root:root "$release"
chmod -R u=rwX,go=rX "$release"

cp "$proxy_swap" "$swap/candidate"

mkdir "$swap/transaction"
printf '%s\n' "$previous" > "$swap/transaction/previous"
if ! cmp -s "$proxy_swap" "$config"; then
  cp "$config" "$swap/transaction/Caddyfile"
  touch "$swap/transaction/reload-caddy"
fi
if [[ -f $staging/multiplayer/site-access.mjs ]] && ! cmp -s "$staging/site-access.conf" "$service_dropin"; then
  if [[ -f $service_dropin ]]; then cp "$service_dropin" "$swap/transaction/site-access.conf"; fi
  touch "$swap/transaction/update-service" "$swap/transaction/restart-app"
fi
if [[ -z $previous ]] || ! diff -qr --exclude=.revision "$previous" "$release" >/dev/null || ! app_healthy; then
  touch "$swap/transaction/restart-app"
fi
mv -T "$swap/transaction" "$pending"

activate() {
  switch_to "$release" || return 1
  if [[ -f $pending/update-service ]]; then
    install -d -m 0755 "$(dirname "$service_dropin")" || return 1
    install -m 0644 "$staging/site-access.conf" "$service_dropin" || return 1
    systemctl daemon-reload || return 1
  fi
  if [[ -f $pending/restart-app ]]; then
    systemctl restart slamcraft.service || return 1
  fi
  wait_for_app || return 1
  if [[ -f $pending/reload-caddy ]]; then
    install_proxy "$swap/candidate" || return 1
    systemctl reload caddy.service || return 1
  fi
  proxy_healthy
}

if activate; then
  mv -T "$pending" "$swap/completed"
  echo "Deployed $revision"
  exit 0
fi
echo "Release $revision failed activation or its health checks." >&2
if ! rollback; then
  echo 'Rollback failed. Recovery state was retained for the next attempt.' >&2
fi
exit 1
