# Cooperative sailing game multiplayer

## Scope

Use the existing Slamcraft hosted browser platform for the [cooperative sailing game](ship-game.md). One session contains one shared ship, one shared display browser and one to five human phone-controller players. The display does not consume a player seat. The server is authoritative for the entire game, unlike Planet Ball's browser-authoritative relay.

## Authority and clients

- The Node.js server owns the canonical game state, including ship movement, combat, bots, encounter resolution and upgrades. Neither the display nor a phone can authoritatively change game state.
- Each phone sends intentions through a role-specific interface. Validate commands against the authenticated room membership, assigned role and current game phase. Derive identity from the session rather than trusting claimed sender identity.
- Bots generate commands through the same gameplay command-processing path as humans. Do not create a helm bot.
- The shared display renders server state. Send state snapshots and events to the display and relevant controller state (including upgrade choices) to phones over WebSockets. Presentation may interpolate authoritative snapshots; it does not determine outcomes.
- Keep the game simulation independent of rendering, DOM and transport so model tests can exercise it directly using scripted commands. Tick rates, snapshot cadence and exact protocols remain implementation decisions subject to playability checks.

## Lobby and lifecycle

- Reuse or adapt the existing lobby, room/session credentials, and WebSocket infrastructure. The shared display and phone controllers join the same session; keep their capabilities distinct.
- Admit one to five human controllers, require a human on the helm to start, allow humans to choose roles when there is more than one player, and fill remaining non-helm roles with simple bots.
- Keep rooms and game state isolated from other sessions and from Planet Ball. Follow the existing ephemeral, in-memory hosting model for the prototype; a server restart ends active rooms.
- Client connections are not the simulation authority. Refreshing the display must not create a new simulation or discard existing game state. Reconnecting clients must obtain current authoritative state. Specific disconnect grace periods, replacement and pause/resume policies remain open; the human-only helm invariant still applies.

## Hosting and integration

- Reuse the existing [AWS Lightsail deployment](aws-deployment.md), static IP, Caddy HTTPS reverse proxy, Node.js process, same-origin WebSocket transport, site access/session gate, and release pipeline. No additional infrastructure is required for the initial design.
- Host the phone and display clients under the new game's own path according to the [integration spec](second-browser-game.md). Scope game-specific endpoints, protocols and state so the existing Planet Ball lobby, invites, relay and solo mode continue to work.
- Preserve authenticated room membership, origin checks, bounded payloads/rates/queues, and explicit hosted asset and API allowlists. Keep game state and any credentials out of public static assets.
- The static frontend must remain repository-relative. Authoritative multiplayer requires the hosted service; offline/static-only play for this game is an open decision.

## Open decisions

- Exact joining and host controls: a proposed flow is to create a room on the shared display, show a QR invite and optionally a room code, join from phones and start after role assignment. QR codes, short codes, readiness rules and the start-control owner are not yet requirements.
- Reconnection and role handoff, especially if the helm disconnects. Pausing until the helm reconnects or another human takes over is a candidate, not an agreed policy.
- Exact endpoints, message schema, simulation tick and snapshot rates, role assignment UI, room expiry and whether players may join mid-run.
- Static-only behavior and whether any local offline mode is desirable.

## Acceptance checks

- On the Node edition, connect a shared display and one phone to a room. Verify the display is not counted as a player, the phone occupies the helm, and the game state is owned by the server. Repeat with up to five phones and verify a sixth cannot take a player seat.
- Verify the server rejects commands from another room, unauthenticated clients, or a controller without the assigned role, and rejects a start without a human helm.
- Observe server-driven updates on the shared display and corresponding controller state on phones. Refresh the display and reconnect a controller; verify current state is restored without starting a second simulation. Verify the approved helm-disconnect policy once specified.
- Exercise the simulation independently from network and renderer code and verify bot commands follow the same gameplay rules.
- Run the existing Planet Ball room, WebSocket and site unlock regression checks. Verify the new entry and assets are packaged and served under the existing HTTPS access gate; repeat a multi-device check on AWS after deployment.
