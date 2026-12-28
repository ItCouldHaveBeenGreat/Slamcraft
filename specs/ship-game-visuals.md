# Sailing game visual direction and water effects

## Scope

Define simple, readable visual effects and ship silhouettes for the [cooperative sailing game](ship-game.md). Favor an inexpensive, stylized isometric presentation using simple geometry and animations over a realistic water or fluid simulation. The simulation remains authoritative for gameplay; these effects are presentation only.

## Ship silhouettes and scale

- Use the approved general aesthetic: cute, chunky, voxel-inspired wooden Age of Sail hulls with cream sails, masts, spars and limited colors. Enemy ships are variants of the player vessel, with recognizable silhouettes and accent colors.
- The player ship is the largest ordinary vessel. Ordinary cannon attackers (the red variant in the concept art), explosive attackers and chasers are visibly smaller than it. Deliberately oversized vessels, such as boss encounters, may be larger than the player ship.
- Exact relative size ratios, geometry and color values remain tuning decisions. Visual scale does not by itself establish collision bounds, health or speed; specify those mechanics separately.

## Island variety

- Use the fixed rock, sandy palm island and colorful low coral variants described in [sea mines and island variety](ship-game-mines.md). Their decorations do not extend the collision footprint.

## Treasure boxes

- Visible floating gold reward boxes have a few bright golden-white sparkles that rise and twinkle around the box, plus an unmistakable gold latch/band. Keep the effect compact, inexpensive, cosmetic-only, and subject to sight/fog of war. Remove it with the collected or hidden box.

## Water effects

- **Shoreline waves:** near beaches, islands and shores, animate simple white or pale foam lines moving toward the shore and dissipating on arrival. No complex wave meshing or fluid simulation is required.
- **Open water:** add subtle, looping wave animations across the sea surface. Keep the water calm and uncluttered enough to read hazards, enemies and projectiles.
- **Forward movement:** a moving ship produces a visible bow wave. Use a simple white or pale foam shape or line near the bow, oriented with ship heading. Bow-wave intensity should communicate motion rather than obscure the ship.
- **Turning:** show a visible water disturbance when the ship turns. A curved or trailing wake following its recent movement is a candidate visual treatment; the exact effect is open.
- Keep effects consistent with the minimalist art style. They are cosmetic and must not affect movement, collision, damage, visibility calculations or other gameplay. Effects must respect the fog of war and must not reveal hidden ships.

## Ship health and combat feedback

- Make the crew ship's health obvious on the shared display. Use a simple horizontal bar with rounded corners, filled in proportion to current hit points divided by maximum hit points. The color is green at full/high health, yellow around half health, and red at low health. Keep the bar compact and fixed just below the centered crew ship in the shared view (including local play), not at the bottom of the screen. Add a thin white identification ring around the crew ship on the water plane; it is cosmetic and should move with the ship without rotating or revealing hidden objects. Exact transition thresholds and visual interpolation remain open. Update the bar as damage and repairs change authoritative hit points.
- Every visible enemy ship has a smaller health bar pinned just below its interpolated hull position, with the same proportional fill and green/yellow/red color convention. Hide the bar with the hull outside sight range or on destruction.
- As crew ship damage increases, introduce and increase simple smoke or fire-like visual effects to communicate worsening condition at a glance. These are cosmetic, not a new fire/damage mechanic. Reduce the effects when repairs restore health.
- **Collision shockwaves:** when a fresh ordinary hull-to-hull or hull-to-terrain contact causes positive HP damage to either party, emit a short pair of expanding pale blue-white shockwaves on the two bodies (for stationary terrain, at the impacted surface rather than its center). Use a small bright non-fiery flash, fading water rings, and a 0.45-second lifetime; radius scales modestly with relative impact speed, capped at 3 world units. Do not use the fire/splash destruction effect for ordinary impacts. Generate unique authoritative cosmetic events only for damaging contacts, respect normal fog filtering, and use the existing effect animation and cleanup pipeline. A lethal ram can show both the impact and normal sinking effects. No additional damage, collision behavior or feedback spam from continued contact or armor-blocked impacts. Existing explosive attackers and mine blasts retain their own effects; damage-free swept wall stops remain damage-free.
- Provide responsive visual feedback to combat. As later visual polish, destroyed ships may break apart and sink (for an ordinary ship, potentially splitting in half) or explode when appropriate to their type, especially explosive attackers. These animations are roadmap items. For the simple immediate destruction effect, use a tight expanding pale water ring centered on the destroyed ship, a brief vertical depth-charge-like white/blue splash, and a small red/orange fireburst with a bright yellow-white flash. Use a roughly 0.75-second effect; keep the ring substantially smaller than the old explosive-ship blast ring (at most 2.8 world units, independent of the damage radius). Ordinary enemy and crew sinking gets a cosmetic-only burst; explosive ships retain their actual damage radius and chain rules. Mine effects remain unchanged. Only visible authoritative destruction events produce effects. A defeated boss gets a larger cosmetic fire-and-water burst and a brief listing/sinking wreck, while gameplay continues and the goal circle appears immediately at the destruction location. They do not delay or change the authoritative damage outcome. For crew death only, retain the centered shared scene during the five-second sinking phase: a compact stylized fire-and-water burst, the hull listing and descending below the water with fading smoke, then a brief beat of empty water before the defeat report. Disable wake and ownership ring, keep the empty health bar visible, and synchronize the animation with the authoritative sinking deadline. These effects are cosmetic and do not extend simulation time.
- Use dark-charcoal cannonballs, slightly larger than the initial prototype (radius 0.16 instead of 0.11), with a short colored trailing tracer rather than coloring the projectile itself. Apply to enemy cannonballs and mortar rounds; rapid-fire rounds are smaller elongated golden-orange bullets (0.11 wide by 0.30 long) with owner-colored trails; distinct guided torpedo silhouette uses the same owner-colored trail. Human colors should be bright, visually distinct against teal water (yellow, pink-red, lavender, lime and saturated red-orange); neutral bot and opposing tracers remain distinguishable. Use an unoutlined colored projectile trail, with its colored width increased by about 15% from the previous version (0.09 to 0.1035 world units before taper). Keep the narrow charcoal border on dotted aim previews and the mortar landing ring, which are distinct from moving projectile trails. Use geometry rather than relying on platform-dependent WebGL line width. Keep the effect legible against teal water, pale foam, and island terrain. Trails follow only visible, confirmed interpolated positions, fade/disappear with their projectile and do not reveal hidden targets.
- Use [player-colored dotted aim lines](ship-game-combat.md) to make simultaneous gunner intentions legible on the shared display.

## Open decisions

- Exact geometry, relative dimensions, palette and materials. Use Three.js for the initial 3D renderer.
- Shoreline wave spacing, open-water animation cadence, bow-wave size and response to speed, and precise turn-wake treatment. A trailing stern wake is an optional complementary effect rather than a committed requirement.
- Health-bar size and transition thresholds, smoke intensity curve, destruction animation details and timing.
- Effect lifetimes, density, draw distances and other performance tuning parameters.

## Acceptance checks

- Compare the player ship and all ordinary enemy variants at the same camera scale; the player ship is visibly the largest ordinary vessel. Boss-scale vessels may exceed it.
- Observe simple animated waves reaching and dissipating at shorelines and subtle animation in open water.
- Move the player ship and verify that a bow wave appears and follows its direction. Turn the ship and verify the water visually communicates the turn.
- Damage and repair the crew ship; verify the health bar changes proportionally from green through yellow to red as health falls, and that smoke increases with damage and recedes with repairs once implemented. Verify type-specific destruction effects when added, without changing the destruction outcome.
- Verify two shockwaves at each damaging ship ram and damaging terrain collision; confirm armor-blocked contacts do not generate shockwaves, continued contact is debounced, events expire, and a lethal collision also displays its destruction effect.
- Verify the effects respect sight range, keep the gameplay scene readable, and do not change simulation results.
