#!/usr/bin/env bash
set -euo pipefail

base=/opt/slamcraft
staging=$base/staging
current=$base/current
revision=$(cat "$staging/.revision")
[[ $EUID == 0 && $revision =~ ^[0-9a-f]{40}$ ]]
mkdir -p "$base/releases"
exec 9>"$base/deploy.lock"
flock 9

healthy() {
  curl --fail --silent --max-time 2 -X POST http://127.0.0.1:8787/api/rooms/status >/dev/null
}
switch_to() {
  ln -s "$1" "$swap/link"
  mv -Tf "$swap/link" "$current"
}

previous=$(readlink "$current" || true)
if [[ -n $previous && -f $previous/.revision && $(cat "$previous/.revision") == "$revision" ]] && healthy; then
  echo "Already running $revision"
  exit 0
fi
release=$(mktemp -d "$base/releases/$revision.XXXXXX")
swap=$(mktemp -d "$base/.switch.XXXXXX")
trap 'rm -f "$swap/link"; rmdir "$swap"' EXIT
cp -R "$staging"/{.revision,index.html,package.json,solar,multiplayer,node_modules} "$release/"
chown -R root:root "$release"
chmod -R u=rwX,go=rX "$release"
switch_to "$release"

if systemctl restart slamcraft.service; then
  for attempt in {1..15}; do
    if healthy; then
      echo "Deployed $revision"
      exit 0
    fi
    sleep 1
  done
fi

echo "Release $revision failed its health check. Rolling back." >&2
if [[ -n $previous ]]; then
  switch_to "$previous"
  systemctl restart slamcraft.service
else
  systemctl stop slamcraft.service
  unlink "$current"
fi
exit 1
