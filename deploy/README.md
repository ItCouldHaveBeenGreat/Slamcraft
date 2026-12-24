# Previous SSH deployment procedure

The selected deployment is the [Lightsail and Systems Manager pipeline](../specs/aws-deployment.md). The SSH workflow below is retained for reference and should stay disabled.

One Ubuntu instance serves the game and relays WebSocket traffic. GitHub Actions tests pushes to main, then connects using a deployment-only SSH key. The server fetches the public repo and deploys the exact tested main commit. No AWS access keys are needed in GitHub.

## 1. Prepare the instance

Create an Ubuntu Lightsail instance with public IPv4 and attach a static IP. Point a DNS A record for your game hostname at that IP. Allow inbound TCP 80 and 443 for Caddy and TCP 22 for SSH. GitHub-hosted runners need to reach SSH. Use key-only authentication, and keep the deployment key restricted to the command below.

Install Git, curl, Caddy, and Node.js 24 with npm. Check that `/usr/bin/node --version` reports version 24 and that `npm --version` works before continuing.

From an administrative SSH session, run:

```sh
sudo adduser --disabled-password --gecos "" slamcraft
sudo install -d -m 0755 -o slamcraft -g slamcraft /opt/slamcraft
sudo install -d -m 0700 -o slamcraft -g slamcraft /home/slamcraft/.ssh
git clone https://github.com/ItCouldHaveBeenGreat/Slamcraft.git slamcraft-setup
cd slamcraft-setup
sudo install -m 0755 deploy/lightsail-release.sh /usr/local/bin/slamcraft-release
sudo install -m 0644 deploy/slamcraft.service /etc/systemd/system/slamcraft.service
printf '%s\n' 'SLAMCRAFT_ORIGIN=https://play.example.com' | sudo tee /etc/slamcraft.env
sudo systemctl daemon-reload
sudo systemctl enable slamcraft
```

Replace `play.example.com` with the actual hostname. Use the same hostname in the [example Caddyfile](Caddyfile.example), install it at `/etc/caddy/Caddyfile`, then reload Caddy. Caddy handles HTTPS and forwards WebSocket requests to the local Node process. The first deploy starts Node.

## 2. Connect GitHub Actions

Generate a dedicated Ed25519 SSH key on your computer. Add its public key to `/home/slamcraft/.ssh/authorized_keys` on the server, on a single line prefixed as shown here:

```text
restrict,command="/usr/local/bin/slamcraft-release" ssh-ed25519 YOUR_PUBLIC_KEY
```

The file must be owned by `slamcraft` and mode 0600. Use `sudo visudo -f /etc/sudoers.d/slamcraft` to grant just the service restart:

```text
slamcraft ALL=(root) NOPASSWD: /usr/bin/systemctl restart slamcraft.service
```

In the GitHub repo settings under **Secrets and variables → Actions**, add:

| Kind | Name | Value |
| --- | --- | --- |
| Variable | `SLAMCRAFT_SSH_HOST` | Game hostname |
| Secret | `SLAMCRAFT_SSH_KEY` | Dedicated private key |
| Secret | `SLAMCRAFT_KNOWN_HOSTS` | Pinned host key line for the hostname |
| Variable | `SLAMCRAFT_DEPLOY_ENABLED` | `true`, once the instance is ready |

Get the SSH host public key from `/etc/ssh/ssh_host_ed25519_key.pub` over the trusted Lightsail console session. Format the known-hosts line as `play.example.com ssh-ed25519 KEY`. Do not paste the deploy private key into chat.

## 3. First deployment

Run **Test and deploy Slamcraft** from the Actions tab on `main`. Verify that the public HTTPS address serves the game. Then test a lobby with two devices on separate networks. The service restarts on deploy, which ends active rooms. A failed local startup health check restores the previous release. Server logs are available with `journalctl -u slamcraft.service`.
