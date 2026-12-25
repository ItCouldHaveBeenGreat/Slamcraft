# Private AWS game site

The Lightsail site is for invited testers. A shared site passphrase unlocks the hosted game in a browser. A room invite grants access to a specific room after site unlock. GitHub Pages continues to serve public solo play.

## Access

- An unauthenticated request for the game or a room invite shows a minimal unlock page without loading game assets. After unlock, continue to the original same-origin game URL, retaining the invite. Validate the return URL as a local game destination.
- Enforce the site session before serving game assets, handling room requests, or upgrading multiplayer WebSockets. Preserve room membership, host authority, and existing session keys. Keep the public proxy allowlist and the loopback health check.
- Provide one passphrase field and a sign-out control. Use an expiring, server-issued session cookie with Secure, HttpOnly, and SameSite protection. Invalidate sessions on passphrase rotation and ensure existing sockets lose access when their authorization expires or is revoked.
- Store the production passphrase verifier in root-managed host configuration outside the repo. Keep credentials, session values, and invite tokens out of logs and URLs. Rotate the passphrase when access needs to be withdrawn. Share it separately from room URLs.
- Apply bounded, rate-limited unlock handling. Keep the unauthenticated response small and reject unauthorized room and socket requests before allocating game resources. A public HTTPS listener still receives network traffic. Private network access would be a separate decision.

## Deployment and acceptance

- Production access gating is required. If its credential configuration is missing, keep the hosted game locked. Use [the VM provisioning helper](../deploy/set-site-passphrase.sh) before deploying the gate. It stores a salted scrypt verifier in the root-only file `/etc/slamcraft/site-passphrase.hash`. The service will read it through a systemd credential. To rotate the passphrase, rerun the helper and restart `slamcraft.service` so it loads the new verifier and clears existing site sessions. Restarting ends active rooms. The production release installs the systemd credential drop-in. The deployment probe requests a 30-second site session over a private Unix socket and uses it for its HTTPS checks.
- Extend the combined deployment check to verify the anonymous lock screen and protected routes over HTTPS, plus the authorized game and WebSocket flow with a short-lived test session supplied securely on the host. Keep test credentials and session data out of pipeline logs.
- Verify direct requests to game assets, the room API, and WebSocket upgrades without a site session are denied. Verify an invited tester can unlock on desktop and mobile, arrive at the intended room, and play. Verify rotation invalidates access and GitHub Pages still supports public solo play.
