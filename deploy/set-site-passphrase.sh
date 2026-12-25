#!/usr/bin/env bash
set -euo pipefail

if [[ $EUID != 0 || ! -t 0 ]]; then
  echo 'Run this with sudo from an interactive Session Manager terminal.' >&2
  exit 1
fi

node=$(systemctl show slamcraft.service --property=ExecStart --value |
  sed -n 's/^{ path=\([^ ;]*\).*/\1/p')
if [[ ! -x $node ]] || ! "$node" --version >/dev/null; then
  echo 'Could not find the Node executable configured for slamcraft.service.' >&2
  exit 1
fi

IFS= read -r -s -p 'New Slamcraft passphrase: ' passphrase
printf '\n' >&2
IFS= read -r -s -p 'Repeat the passphrase: ' confirmation
printf '\n' >&2
if [[ -z $passphrase || $passphrase != "$confirmation" ]]; then
  echo 'The passphrases were empty or did not match. No changes made.' >&2
  exit 1
fi

umask 077
install -d -o root -g root -m 0700 /etc/slamcraft
temp=$(mktemp /etc/slamcraft/.passphrase.XXXXXX)
trap 'rm -f -- "$temp"' EXIT
printf '%s' "$passphrase" | "$node" --input-type=module -e '
  import { randomBytes, scryptSync } from "node:crypto";
  import { readFileSync } from "node:fs";
  const passphrase = readFileSync(0);
  const salt = randomBytes(16);
  const key = scryptSync(passphrase, salt, 32, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 });
  console.log(["scrypt-v1", salt.toString("hex"), key.toString("hex")].join("$"));
' > "$temp"
unset passphrase confirmation
mv -Tf -- "$temp" /etc/slamcraft/site-passphrase.hash
echo 'Saved the site passphrase verifier to /etc/slamcraft/site-passphrase.hash.'
