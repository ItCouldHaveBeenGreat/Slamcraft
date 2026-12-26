#!/usr/bin/env bash
set -euo pipefail

revision=${CODEBUILD_RESOLVED_SOURCE_VERSION:-}
[[ $revision =~ ^[0-9a-f]{40}$ ]]
bash deploy/check-caddy.sh
mkdir release
cp deploy/Caddyfile.ip deploy/site-access.conf release/
cp -R index.html package.json solar multiplayer release/
mkdir -p release/games
cp -R games/sailing release/games/
mkdir release/node_modules
cp -R node_modules/{ws,qrcode-generator,three} release/node_modules/
install -m 0755 deploy/ssm-release.sh release/ssm-release.sh
printf '%s\n' "$revision" > release/.revision
