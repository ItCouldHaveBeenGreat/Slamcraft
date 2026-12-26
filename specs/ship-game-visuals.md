# Sailing game visual direction and water effects

## Scope

Define simple, readable visual effects and ship silhouettes for the [cooperative sailing game](ship-game.md). Favor an inexpensive, stylized isometric presentation using simple geometry and animations over a realistic water or fluid simulation. The simulation remains authoritative for gameplay; these effects are presentation only.

## Ship silhouettes and scale

- Use the approved general aesthetic: cute, chunky, voxel-inspired wooden Age of Sail hulls with cream sails, masts, spars and limited colors. Enemy ships are variants of the player vessel, with recognizable silhouettes and accent colors.
- The player ship is the largest ordinary vessel. Ordinary cannon attackers (the red variant in the concept art), explosive attackers and chasers are visibly smaller than it. Deliberately oversized vessels, such as boss encounters, may be larger than the player ship.
- Exact relative size ratios, geometry and color values remain tuning decisions. Visual scale does not by itself establish collision bounds, health or speed; specify those mechanics separately.

## Water effects

- **Shoreline waves:** near beaches, islands and shores, animate simple white or pale foam lines moving toward the shore and dissipating on arrival. No complex wave meshing or fluid simulation is required.
- **Open water:** add subtle, looping wave animations across the sea surface. Keep the water calm and uncluttered enough to read hazards, enemies and projectiles.
- **Forward movement:** a moving ship produces a visible bow wave. Use a simple white or pale foam shape or line near the bow, oriented with ship heading. Bow-wave intensity should communicate motion rather than obscure the ship.
- **Turning:** show a visible water disturbance when the ship turns. A curved or trailing wake following its recent movement is a candidate visual treatment; the exact effect is open.
- Keep effects consistent with the minimalist art style. They are cosmetic and must not affect movement, collision, damage, visibility calculations or other gameplay. Effects must respect the fog of war and must not reveal hidden ships.

## Open decisions

- Exact geometry, relative dimensions, palette and materials. Use Three.js for the initial 3D renderer.
- Shoreline wave spacing, open-water animation cadence, bow-wave size and response to speed, and precise turn-wake treatment. A trailing stern wake is an optional complementary effect rather than a committed requirement.
- Effect lifetimes, density, draw distances and other performance tuning parameters.

## Acceptance checks

- Compare the player ship and all ordinary enemy variants at the same camera scale; the player ship is visibly the largest ordinary vessel. Boss-scale vessels may exceed it.
- Observe simple animated waves reaching and dissipating at shorelines and subtle animation in open water.
- Move the player ship and verify that a bow wave appears and follows its direction. Turn the ship and verify the water visually communicates the turn.
- Verify the effects respect sight range, keep the gameplay scene readable, and do not change simulation results.
