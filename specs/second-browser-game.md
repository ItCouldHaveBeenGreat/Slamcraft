# Second browser game integration

## Scope

Add a second, independently playable browser game to Slamcraft. The root game selection currently shows only Sailing; the shared menu is retained for future games. Planet Ball keeps its existing gameplay, mode menu, and room links. The new game lives at `games/<working-name>/` and has its own entry page, code, styles, and state. For the initial prototype use the reversible working label Sailing and slug `sailing`; the final title is open. The [cooperative sailing game](ship-game.md) specifies the gameplay; [its multiplayer spec](ship-game-multiplayer.md) defines the server-authoritative model. This spec defines repository integration.

## Game selection

- Show **Sailing** as the sole choice in the `#game-selection` section of the root `index.html`. Keep the shared menu, its button styling, and visible keyboard focus. Do not automatically redirect to Sailing. Use the working label **Sailing** until the final title is approved.
- Temporarily remove **Planet Ball** from the root menu without deleting its gameplay, mode menu, or room service. Its existing **Back to games** control returns to the shared menu and focuses the visible Sailing choice.
- Make the Sailing entry a link to `./games/<working-name>/` so it works from a GitHub Pages repository subpath and can be followed as soon as the HTML loads. The standalone page includes a **Back to games** link to `../../`.
- Keep direct `#join=…` links going straight to Planet Ball's lobby on the hosted edition, including after site unlock. The new game's page has its own URL and starts independently of Planet Ball and its room service.

## Game directory

- Use `games/<working-name>/index.html` and game-local native JavaScript modules and CSS, with paths relative to the game directory. Keep the shipped client within that directory. Use the existing no-build static frontend approach and the root Node test runner for any game model tests.
- Keep simulation state, asset references, and any browser storage keys game-specific. The shipped frontend is client-side; the authoritative simulation runs on the existing Node service as defined in [the game multiplayer spec](ship-game-multiplayer.md). Shared matchmaking and save formats are outside this integration.

## Hosting and release

- GitHub Pages can serve the game directory directly from the published repository root. Verify both the menu link and a direct load under a repository-prefixed URL. Multiplayer requires the hosted service; static-only gameplay for the new game is not yet specified.
- On the existing Node and AWS editions, add only the chosen game's path to `multiplayer/server.mjs`'s static allowlist and the production proxy allowlist in `deploy/Caddyfile.ip`. Serve the trailing-slash entry URL and the game's supported static assets. Preserve the existing root, Planet Ball assets, room APIs, WebSocket endpoint, and proxy fallback.
- Include the named game directory at the same relative path in both `deploy/package-release.sh` and `deploy/ssm-release.sh`. Package the new entry page and its assets with the shared menu in the same release. Keep the current deploy and rollback flow.
- Apply the existing AWS site session gate to the new path. In `multiplayer/site-access.mjs`, allow the exact new entry URL as an unlock page and return destination alongside the existing root URLs. Direct visits resume at the new game after unlock. Requests for its assets still require a valid site session.

## Acceptance checks

- On a narrow touch viewport and with a keyboard, verify that Sailing is the only visible choice, open it, and return to the shared menu. Verify its name, focus, and destination.
- On a static server, serve the repository under a path prefix. Load the new game directly, refresh it, and verify its assets and return link. Verify that Planet Ball code and direct invite support remain intact.
- On the Node edition, check the new page and asset MIME types. Re-run the existing room and WebSocket tests. Check an invite before and after site unlock, and verify that its lobby still opens directly.
- Check that the release artifact and staged release contain the entry page and its assets. Verify the new HTTPS entry shows the unlock page without a site session, resumes to the correct URL after unlock, and serves its assets only after authorization. Confirm unrelated routes stay outside the allowlists. Cover the new path in the existing deploy smoke checks.
