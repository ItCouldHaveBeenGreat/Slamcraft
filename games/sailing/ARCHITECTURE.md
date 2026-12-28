# Sailing architecture and contributor guide

Gameplay behavior is specified in [the feature specs](../../specs/README.md), not in this document. Change the relevant spec first when changing mechanics. This guide explains where to implement and test those rules.

## Layers and responsibilities

| Module | Responsibility |
| --- | --- |
| `attributes.mjs` | Base ship/enemy/weapon profiles, weapon-family predicates, composition of weapon upgrades. |
| `courses.mjs` | Hand-authored encounters and formations. No mutable encounter state. |
| `geometry.mjs` | World-plane math, bearings, segment/circle/rectangle and relative-motion collision queries. |
| `movement.mjs`, `navigation.mjs` | Ship integration, directional helm conversion, steering/clearance, mine gaps and pursuit tuning. |
| `ballistics.mjs` | Shared range, salvo spread, target-leading, armor and damage calculations. |
| `terrain.mjs` | Physical wall blocking and terrain contact response; reports impact via a callback, independent of health/statistics ownership. |
| `model.mjs` | One authoritative encounter: clock, goal/phase, hull, damage/explosion chains, pickups and ordered tick. Retains the existing public exports for callers/tests. |
| `projectiles.mjs` | One weapon subsystem per encounter: shot IDs, cooldowns, owner input, shot statistics, launch and projectile-specific stepping. |
| `enemy-director.mjs` | Enemy creation, repeating and delayed spawn schedules, attack/steering policy. |
| `crew.mjs`, `crew-controls.mjs` | Shared role definitions/labels, default loadouts, validated weapon commands and charge handling. |
| `crew-bots.mjs` | Target selection, shot reservations, reaction and salvage decisions. Bots submit the same commands as humans. |
| `room-core.mjs` | Membership, credentials, readiness, controller routing, authoritative voyage/round lifecycle, drafts. No DOM or HTTP dependency. |
| `room-snapshot.mjs` | Role-specific public projection, visibility, aim previews, encounter and voyage reports. |
| `upgrades.mjs` | Role decks, eligibility and composition of shared hull and individual weapon modifiers. |
| `local-session.mjs`, `scenarios.mjs` | In-process transport and developer fixture catalog; fixtures use the real authority. |
| `app.mjs`, `helm-input.mjs`, `presentation.mjs` | Phone and shared-screen UI, pointer/lever handling, display-only interpolation and recap formatting. |
| `three-runtime.mjs`, `visual-assets.mjs`, `view.mjs` | Pinned Three.js loading, mesh/visual effect construction, scene lifecycle and rendering. |
| `audio.mjs` | Presentation-only audio cue mapping and playback. |

Dependencies flow from the room to the encounter to the pure rules/helpers; the renderer consumes snapshots rather than the live model. Use direct module imports within subsystems, not the `model.mjs` facade, to avoid cycles. The facade is for compatibility with existing tests and callers, not an additional implementation.

## Simulation invariants

- Coordinate system: 2D world `x,z`, north is negative z, headings are clockwise degrees from north. Three.js is a presentation layer; never use meshes for gameplay hit testing.
- One mutable encounter owns all collections and a simulation clock in seconds. The subsystem factories share these arrays **by reference**; mutate them in place rather than replacing them. Clocks/phase are exposed as getters so subsystems never cache stale time.
- Room deadlines and input expiry use wall-clock milliseconds. The model advances at 30 Hz in both hosted and local play; snapshot broadcasts normally occur at 15 Hz. A paused room does not advance simulation time. Render interpolation is visual only.
- Keep the order of the encounter tick deliberate: timers and existing periodic spawns, snapshot previous positions, move and resolve terrain, swept mine contacts, swept hull rams, existing projectiles, pickup collection and enemy firing, outcome resolution, then newly scheduled pursuit/convoy arrivals. A sinking crew takes priority over arrival. Changing order can change rewards, collisions or salvo timing.
- Projectiles share a continuous contact query. It checks walls, reefs, mines and moving enemies in that order; equal-time contacts preserve the first candidate. Surface shots, mortar landings, torpedoes and harpoons deliberately differ in boundary, travel and hit resolution. Mortar doesn't collide in flight; guided and surface shots do. Do not unify those differences away.
- The encounter owns health, chain damage, goal creation and pickup credit. The projectile subsystem owns cooldown/shot statistics, and calls named effect functions when a projectile resolves. A pickup is awarded only when the encounter removes it from the live list.
- Crew commands are authenticated/routed by the room. A client cannot choose its equipped weapon from the packet. UI and bots send intent; snapshots are the authoritative result. Keep profile data, input and session credentials private; the shared display receives visible world objects, not the mutable world.

## Adding features

1. **Weapon:** specify mechanics, add a profile in `attributes.mjs`, share range/aim math via `ballistics.mjs`, extend the named projectile path and status in `projectiles.mjs` and use the common collision/effect path. Only add command handling or presentation when a new interaction actually requires it. Add a developer fixture and collision/cooldown/ownership tests.
2. **Enemy:** add tuning and a spawn placement in the data modules, then define any distinct decisions in the director. Reuse movement, damage and destruction handling. Test spawns, collision behavior and interactions with existing weapons.
3. **Course:** add hand-authored data and route through `courseFor` and the itinerary; use a separate fixed developer fixture for isolated mechanics.
4. **Role/upgrade:** change the shared roster or deck as appropriate, use the room command and snapshot boundaries, and test both human and bot cases.
5. **New browser module:** explicitly add the file to both hosted allowlists in `multiplayer/server.mjs` and `deploy/Caddyfile.ip`. The WebSocket integration test recursively checks browser-relative module imports against both layers, and the release health check fetches every shipped Sailing module via authenticated HTTPS. Keep relative paths compatible with GitHub Pages; never introduce a Node-only dependency in the browser module graph.

## Verification

Run `npm test` from the repo root. The Sailing tests cover the model, local room transport, actual WebSockets, upgrades, transitions, and mechanic-specific scenarios. Add focused regressions to the closest feature suite; prefer fixtures and observable outcomes over testing implementation internals. For broad refactors, compare deterministic old/new runs at fixed input sequences as well as running the existing tests. Smoke-test hosted and static rendering following any change to the browser graph; HTTP module tests cannot detect every DOM/WebGL problem.

Do not introduce a framework, generic entity-component system, or inheritance hierarchy merely to organize a short prototype. Extract a module when it has a distinct responsibility or shared invariant; keep game-specific branches explicit when their mechanics differ.
