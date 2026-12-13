# Invite-only multiplayer

## Scope

One room contains a shared solar system and up to eight players, including one browser host. Players use the existing Slamcraft site on desktop or mobile. Everyone can aim from Earth. Each player has a room-scoped ID, display name, and distinct color. Probes and trails carry their owner's color. Cameras and aim previews are local. Solo play remains available from the static site.

## Room and network

- The host creates a temporary room and copies its invite link. Anyone holding a valid link can join immediately if the host is online and there is a seat. Forwarding the link grants the same access. No accounts or public room list.
- Generate invite tokens with at least 128 bits of cryptographic randomness. The signaling service checks the token, expires it when the room closes, enforces capacity, and issues separate room-scoped session credentials for host and guests. A guest's reconnect credential restores their seat and color during the grace period.
- The host runs the authoritative simulation and has one WebRTC data connection per guest. Use relay-only ICE with managed TURN and short-lived credentials issued by the signaling service. Signaling exchanges connection details over HTTPS or secure WebSocket. Keep provider credentials on the service. Players do not exchange direct network addresses.
- Signaling manages room membership and introductions. TURN carries encrypted game traffic. The host validates messages and derives player identity and probe ownership from the associated connection. Bound message sizes and rates, and reject malformed, stale, or duplicate launch commands.

## Launch and synchronization

- Send one aim-start message on press and one launch message on release. Keep drag updates, the force indicator, and trajectory previews local. Guests only see one another's probes after launch.
- The host records the authorized site's position and inherited velocity at the simulation tick when aim start is accepted. Release supplies aim direction and pull strength and references that aim. An aim expires after the existing 15 real seconds. Consume it after a successful launch so retries cannot create duplicate probes.
- The host sends a full snapshot on join or reconnect and regular state updates during play. Use the host's snapshot and accepted aim state to reconcile local previews. The host determines collisions, expiry, and the shared simulation clock.

## Disconnects

A guest disconnect leaves their launched probes in flight. Hold their seat for 30 seconds. When the host goes away, freeze guests at the last known state and show **Host disconnected**. Resume if the same host reconnects within the grace period with the room state intact. Otherwise close the room and invalidate the invite. The room service expires rooms after 45 seconds without a host heartbeat or two hours from creation. Save/load and host transfer are outside the first version.

## Acceptance checks

- Join from a phone and a desktop browser on different networks. Verify shared orbits, launch ownership and color, impacts, and relay-only connectivity.
- Fill all eight seats and verify a ninth guest is denied. A forwarded valid link works when there is room. Invalid and expired tokens fail.
- Hold an aim as Earth moves. Verify the host uses the recorded launch state, release after expiry fails, and replays create no duplicate probes.
- Reconnect a guest and verify restored identity, color, and world state. Suspend and close the host tab in separate checks.
- Verify solo play without network services.

The signaling service uses JSON over HTTPS and a single in-memory room registry. The managed TURN integration uses Cloudflare Realtime credentials. Configure a deployed signaling origin and TURN key to test the relay across separate networks. The local direct test mode is restricted to loopback.
