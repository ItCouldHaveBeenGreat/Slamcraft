# Cooperative sailing game multiplayer

## Scope

Use the existing Slamcraft hosted browser platform for the [cooperative sailing game](ship-game.md). One session contains one shared ship, one shared display browser and one to five human phone-controller players. The display does not consume a player seat. The server is authoritative for the entire game, unlike Planet Ball's browser-authoritative relay.

## Authority and clients

- The Node.js server owns the canonical game state, including ship movement, combat, bots, encounter resolution and upgrades. Neither the display nor a phone can authoritatively change game state.
- Each phone sends intentions through a role-specific interface. Validate commands against the authenticated room membership, assigned role and current game phase. Derive identity from the session rather than trusting claimed sender identity.
- Assign every human a distinct room-scoped player color and keep it stable through reconnection and encounter transitions. Include it in roster and role/controller state; use it to identify live aim previews on the shared display. Exact palette and bot colors remain open.
- Bots generate commands through the same gameplay command-processing path as humans. Do not create a helm bot.
- The shared display renders server state. Send state snapshots and events (including transient [gunner aim previews](ship-game-combat.md)) to the display and relevant controller state (including upgrade choices) to phones over WebSockets. Presentation may interpolate authoritative snapshots; it does not determine outcomes.
- Keep the game simulation independent of rendering, DOM and transport so model tests can exercise it directly using scripted commands. Initial tunable targets are a 30 Hz server simulation and 15 Hz snapshots, with independent client rendering. Exact protocols and final rates remain implementation decisions subject to playability checks.

## Lobby and lifecycle

- Reuse or adapt the existing lobby, room/session credentials, and WebSocket infrastructure. Open a room from the shared display with no encounter selector; always start the standard Chase → Minefield → Battle voyage, show a scannable QR invite, and let phone players join with a name and role selection. The shared display and phone controllers join the same session; keep their capabilities distinct.
- Admit one to five human controllers, require a human on the helm to start, allow humans to choose roles when there is more than one player, and fill remaining non-helm roles with simple bots. The roster is one helm, three gunners and one [Harpooner](ship-game-harpooner.md), replacing the inactive Carpenter seat; the five-player cap is unchanged.
- Any human in the lobby can choose the helm, provided exactly one human occupies it before starting. All human players must mark themselves Ready. When all humans are ready and the crew is valid, the server automatically starts a five-second countdown, then starts the encounter if those conditions still hold. Bots do not require a human ready action. If readiness or valid crew composition is lost during countdown, cancel it and require the start conditions again.
- Players are locked to their assigned roles throughout each encounter; initially, roles are also fixed between encounters. No human may take over a bot during an active encounter. Do not hard-code away future role changes between encounters.
- Keep rooms and game state isolated from other sessions and from Planet Ball. Follow the existing ephemeral, in-memory hosting model for the prototype; a server restart ends active rooms.
- Client connections are not the simulation authority. Refreshing the display must not create a new simulation or discard existing game state. Reconnecting clients must obtain current authoritative state. If the helmsperson disconnects during an encounter, pause the authoritative encounter simulation; do not hand the helm to a bot. Reconnection timing and resume conditions require further specification.

## Hosting and integration

- Reuse the existing [AWS Lightsail deployment](aws-deployment.md), static IP, Caddy HTTPS reverse proxy, Node.js process, same-origin WebSocket transport, site access/session gate, and release pipeline. No additional infrastructure is required for the initial design.
- Host the phone and display clients under the new game's own path according to the [integration spec](second-browser-game.md). Scope game-specific endpoints, protocols and state so the existing Planet Ball lobby, invites, relay and solo mode continue to work.
- Preserve authenticated room membership, origin checks, bounded payloads/rates/queues, and explicit hosted asset and API allowlists at both Node and the Caddy HTTPS proxy. Every browser-relative module in the Sailing entry graph must be served through both layers. Verify that graph in CI and fetch the shipped Sailing modules through the authenticated production HTTPS route during release health checks. Keep game state and any credentials out of public static assets.
- The static frontend must remain repository-relative. Authoritative multiplayer requires the hosted service; standalone play uses the browser-local authority described in [local play](ship-game-local.md).

## Open decisions

- Exact joining UI, optional short room code, readiness resets between encounters, and countdown cancellation details beyond maintaining the required conditions.
- Reconnection grace periods, exact resume policy after a helm disconnect, and handling of disconnected non-helm roles.
- Exact endpoints, message schema, final simulation tick and snapshot rates, role assignment UI, room expiry and whether players may join between encounters.

## Acceptance checks

- On the Node edition, connect a shared display and one phone to a room. Verify the display is not counted as a player, the phone occupies the helm, and the game state is owned by the server. Repeat with up to five phones and verify a sixth cannot take a player seat.
- Verify Host on this display opens the standard Chase lobby without an encounter selector. Module initialization errors show a visible recovery message.
- Verify a QR invite joins the intended room, any human can claim an available helm, and valid crew plus all human readiness triggers one five-second countdown. Verify a lost readiness/crew condition cancels countdown and role changes or bot takeovers during encounters are rejected.
- Verify the server rejects commands from another room, unauthenticated clients, or a controller without the assigned role, and rejects a start without a human helm.
- Verify human colors are distinct and stable on reconnect; test concurrent aim updates and cancellation, room isolation and update rate limits.
- Observe server-driven updates on the shared display and corresponding controller state on phones. Refresh the display and reconnect a controller; verify current state is restored without starting a second simulation. Disconnect the helmsperson during play and verify the authoritative encounter pauses, including encounter time and pursuer spawning. Verify resume behavior when specified.
- Exercise the simulation independently from network and renderer code and verify bot commands follow the same gameplay rules.
- Run the existing Planet Ball room, WebSocket and site unlock regression checks. Verify the new entry and assets are packaged and served under the existing HTTPS access gate; repeat a multi-device check on AWS after deployment.
