#!/usr/bin/env bash
set -euo pipefail

if [[ ! ${SSH_ORIGINAL_COMMAND:-} =~ ^deploy\ ([0-9a-f]{40})$ ]]; then
  echo 'Expected deploy followed by a full main commit SHA.' >&2
  exit 2
fi
revision=${BASH_REMATCH[1]}
base=/opt/slamcraft
repository=https://github.com/ItCouldHaveBeenGreat/Slamcraft.git

mkdir -p "$base/releases"
exec 9>"$base/deploy.lock"
flock 9

if [[ ! -d "$base/repository" ]]; then
  git init --bare "$base/repository"
fi
git --git-dir="$base/repository" fetch --no-tags "$repository" refs/heads/main
latest=$(git --git-dir="$base/repository" rev-parse FETCH_HEAD)
if [[ $revision != "$latest" ]]; then
  echo 'Skipped an outdated deployment. The current main revision has its own workflow run.'
  exit 0
fi

current="$base/current"
previous=$(readlink "$current" || true)
if [[ -n $previous && -f "$previous/.revision" && $(cat "$previous/.revision") == "$revision" ]] &&
    curl --fail --silent --max-time 2 -X POST http://127.0.0.1:8787/api/rooms/status >/dev/null; then
  echo "Already running $revision"
  exit 0
fi
release=$(mktemp -d "$base/releases/$revision.XXXXXX")
switch_to() {
  local target=$1
  ln -s "$target" "$base/.current-$$"
  mv -Tf "$base/.current-$$" "$current"
}
restart() { sudo -n /usr/bin/systemctl restart slamcraft.service; }

git --git-dir="$base/repository" archive "$revision" | tar -x -C "$release"
(cd "$release" && npm install --omit=dev --ignore-scripts)
printf '%s\n' "$revision" > "$release/.revision"
switch_to "$release"

if restart; then
  for attempt in {1..15}; do
    if curl --fail --silent --max-time 2 -X POST http://127.0.0.1:8787/api/rooms/status >/dev/null; then
      echo "Deployed $revision"
      exit 0
    fi
    sleep 1
  done
fi

echo 'Release did not start. Restoring the previous release if one exists.' >&2
if [[ -n $previous ]]; then
  switch_to "$previous"
  restart
else
  unlink "$current"
fi
exit 1
