# Invite-only multiplayer

## Scope

One room contains a shared solar system and up to eight players, including one browser host. The AWS edition serves the game and room service from one HTTPS origin on desktop and mobile. GitHub Pages serves solo play. Everyone can aim from Earth. Each player has a room-scoped ID, display name, and distinct color. Probes and trails carry their owner's color. Cameras and aim previews are local. Solo play remains available from the static site.

## Landing and waiting lobby

- The project root opens to the game selection screen after any required site unlock. The shared game selection currently lists only **Sailing** (see [game selection](second-browser-game.md)). The retained Planet Ball mode menu provides **Play vs. Bot** and **Host Multiplayer** when accessible. Solo play starts a fresh game with the existing defaults. Hosting opens the waiting lobby and provides a copyable invite link. **Back to games** returns to game selection. Direct room invites open the room lobby after any required unlock.
- An invited guest enters a display name and goes to the same waiting lobby. Show player names, colors, and readiness. The solar-system clock and launches start only after the host starts the game.
- Guests start unready and can toggle **Ready**. Only the host can start, with at least one guest and all guest seats occupied by connected, ready players. **Start Game** is the host's ready signal. If a guest disconnects before start, clear their Ready status and reserve the seat for the existing grace period.
- The room service checks the start conditions together and changes the room from waiting to started. The host starts one fresh simulation at day zero. Guests enter the game using its authoritative state.
- A started room rejects new memberships, even with a valid invite. Rejoining uses the existing room session credential and reserved seat. A guest whose seat has expired cannot enter the active game as a new player.

## Room and network

- The host creates a temporary room and copies its invite link. Anyone holding a valid link can join the waiting lobby if the host is online and there is a seat. Forwarding the link grants the same access. No accounts or public room list.
- Generate invite tokens with at least 128 bits of cryptographic randomness. The room service checks the token, expires it when the room closes, enforces capacity, and issues separate room-scoped session credentials for host and guests. A guest's reconnect credential restores their seat and color during the grace period.
- The host browser runs the authoritative simulation. Each player connects to the room service over a same-origin WebSocket. The service relays guest input to the host and host snapshots and events to guests.
- The room service authenticates each socket using the room session credential sent as its first message. Bind each socket to its membership and derive sender identity on the server. Guest messages go only to the host. Host messages go only to guests in that room. Bound message sizes, input rates and queued bytes.
- Run one Node HTTPS-backed service on AWS. Rooms and connections are held in memory. A restart ends existing rooms. There is no separate signaling or TURN service.

## Launch and synchronization

- Send one aim-start message on press and one launch message on release. Keep drag updates, the force indicator, and trajectory previews local. Guests only see one another's probes after launch.
- The host records the authorized site's position and inherited velocity at the simulation tick when aim start is accepted. Release supplies aim direction and pull strength and references that aim. An aim expires after the existing 15 real seconds. Consume it after a successful launch so retries cannot create duplicate probes.
- The host sends a full snapshot on join or reconnect and regular state updates during play. Use the host's snapshot and accepted aim state to reconcile local previews. The host determines collisions, expiry, and the shared simulation clock.

## Disconnects

A guest disconnect leaves their launched probes in flight. Hold their seat for 30 seconds. When the host goes away, freeze guests at the last known state and show **Host disconnected**. Resume if the same host reconnects within the grace period with the room state intact. Otherwise close the room and invalidate the invite. The room service expires rooms after 45 seconds without a host heartbeat or two hours from creation. Save/load and host transfer are outside the first version.

## Acceptance checks

- Join from a phone and a desktop browser on different networks. Verify shared orbits, launch ownership and color, impacts, and WebSocket connectivity.
- Fill all eight seats and verify a ninth guest is denied. A forwarded valid link works when there is room in the waiting lobby. Invalid and expired tokens fail. Check that a fresh join fails after start, even when there is space.
- Hold an aim as Earth moves. Verify the host uses the recorded launch state, release after expiry fails, and replays create no duplicate probes.
- Reconnect a guest and verify restored identity, color, and world state. Suspend and close the host tab in separate checks.
- Verify that only the host can start and that an unready guest blocks start. Confirm the simulation stays at day zero until start and every player enters the same game.
- Verify that **Play vs. Bot** starts the default solo game without network services.

Use the existing HTTP room endpoints for invitation and readiness. Test the relay locally and repeat the two-device gameplay check after AWS deployment.
