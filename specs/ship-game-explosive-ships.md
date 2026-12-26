# Sailing explosive attacker ships

## Initial enemy configuration

- The first enemy is an explosive attacker, a smaller (about 72% of crew ship visual scale) wooden Age of Sail sailing ship, recognizable by a warm-colored sail/flag, exaggerated deck barrel with cartoon red explosive sticks and a smoking plume. No visible cannon or modern propulsion.
- Encounter fixtures specify enemy type, position and optional movement/durability/blast overrides. Use the same 2D movement integrator and tunable attributes as the crew. Prototype defaults: radius 0.65, maximum speed 2.6 units/s (slower than the crew's 3.5), acceleration 1.5/s², turn speed 100 degrees/s, crew braking defaults, HP 20, armor 0, activation radius 18 units. A dormant enemy stays stationary until the crew enters activation range; then it continuously pursues the crew until destroyed. No respawn in Chase; the developer fixture alone repeats every 20 simulation seconds. Delayed chaser waves follow separately.
- AI generates steering and acceleration commands toward the crew, with deterministic short-range clearance checks for reefs and cliffs, steering around obstructions where possible; no global pathfinding guarantee. Hulls cannot cross solid terrain. Terrain contacts use the same separation, speed-dependent hull damage and stop/recoil rules as the crew. Enemy-to-enemy overlaps separate, with speed-dependent contact damage on a fresh impact; they do not automatically detonate merely for touching each other.

## Combat and explosions

- A cannonball deals 20 scalar damage by default (independent of charge; armor is flat reduction). The default explosive attacker dies from one unarmored hit, but configurable HP/armor support tougher targets later. Shots intersect moving enemy circles using swept relative motion, with the earliest intersected reef, mine or enemy taking the hit (terrain wins exact ties). A shot is consumed on hit. Crew projectiles cannot hit the crew hull directly.
- On swept hull contact with the crew, an attacker detonates immediately and is removed rather than bouncing the crew ship. Lethal projectile, terrain, collision or explosion damage also detonates it. A single attacker can detonate only once. Use the same area-of-effect calculation as mines, with provisional maximum raw damage 45 HP and radius 5 units. Damage falls linearly based on nearest hull edge and then applies armor. A safely distant attacker can be destroyed without harming the crew.
- Enemy ships can hit sea mines. Both mine and ship explosions damage enemy ships (including other explosive attackers) as well as the crew. Lethally damaged attackers detonate, and explosive ship blasts can trigger nearby mines within the existing configurable mine chain radius (3 units). Each event applies its damage once; use a deterministic queue for chains. Mines still chain by center distance as before. Ship contact/mine contact is resolved before projectile hits; sinking takes priority over goal.
- Use the compact ship destruction ring, vertical splash and red/bright fireburst described in [visuals](ship-game-visuals.md). The smaller visual ring does not change the actual blast radius. Distinguish enemy explosion event IDs from mine IDs. Only send visible enemy hulls and visible blast centers to the display. Interpolate enemy movement on the client at render rate without deciding hits there. Keep the existing fog boundary, simulation and snapshot cadence.

## Chase and developer mode

- Place four dormant attackers at hand-authored spots along the initial Chase route. Put them nearer the central/left hazards, maintaining a viable safe outer route and approximately two-minute solo traversal while gunner bots are still idle. Clearing all enemies is not required.
- Add a static-only **Gunner — explosive attacker** scenario with stationary human-crew fixture, one incoming enemy in clear water (starting at roughly 19 units, with an activation override so it pursues immediately), full hull health, real gunner UI and no time limit or destination. Spawn another identical attacker every 20 simulation seconds from the same starting position, with a fresh ID. Reset restores the initial enemy, spawn schedule, ship health and cooldown. The existing open-water and mine scenarios stay unchanged.
- Fast chaser waves, automatic gunner bots, repairs, upgrades and reward drops follow separately.

## Acceptance checks

- Verify dormant/active transitions, movement/turn limits, convergence on stationary and moving crew, terrain collision/avoidance, and enemy visibility. Verify first-hit projectile collision against moving enemies, direct ram, lethal hit and armor, mine/enemy blast interactions, exactly-once detonation and safe-range destruction.
- Verify the dev fixture can destroy the incoming attacker before damage; doing nothing causes a ram. Reset restores state; the solo clear route remains possible around two minutes. Re-run hosted multiplayer and prior gameplay tests.
- Verify enemies are visually smaller than the crew and clearly identifiable by the barrel, red sticks and smoke. Tune movement, blast damage, durability and activation range in playtesting.
