# Sailing cannon attacker ships

## Behavior and initial tuning

- A smaller red-accented wooden sailing ship (84% of crew visual scale), without explosive cargo or a visible gun requirement. Default collision radius 0.76, HP 60, armor 0, max speed 2.7 units/s, acceleration 1.5 units/s², turn rate 100 degrees/s, standard braking, and activation radius 18 units.
- On activation, use shared pursuit steering and terrain avoidance to approach the crew, then keep sailing in a circling attack pattern rather than parking. Aim for a 10-unit orbit radius, enter circling within 12 units and return to direct pursuit beyond 12.5 units. Adjust the tangent toward or away from the crew to maintain distance; choose orbit direction deterministically per enemy. Use the existing movement limits and local terrain clearance; obstacles may interrupt the orbit. Fire while moving at the crew's current location, independent of heading, when within 12 units with clear terrain line of sight. No leading yet.
- Initial weapon: unlimited surface-travel cannonballs, 12 raw damage, speed 4.95 units/s (10% faster than the original 4.5), range 20 units, 3-second reload per enemy. These numbers are provisional. Projectiles must be dodgeable by a steering crew; test with stationary target and moving target.
- Enemy cannonballs use the same swept first-hit collision as crew shots, can strike reefs, mines, the crew and other enemies (including explosive attackers), but cannot hit their own launching hull. Crew projectiles cannot directly damage the crew. Apply flat armor to all projectile damage.
- Ordinary cannon ships sink/remove at zero HP, producing a cosmetic destruction burst but no damaging detonation. Mine and explosive ship blasts can damage them. Crew-cannon hull contact separates and stops both ships, applying 5 + 3 × relative impact speed raw damage to both on a fresh moving contact, then armor. A stationary overlap does not inflict repeated damage. Explosive attackers retain their ram behavior.
- Show smaller enemy health bars beneath moving visible hulls. Show the compact destruction feedback described in [visuals](ship-game-visuals.md); elaborate sinking animation remains deferred.

## Fixtures and verification

- Add three dormant cannon attackers along the central/left Chase hazards, preserving a safe outer solo route while gunner bots are idle.
- Add static local Gunner — cannon attacker and Helm — cannon attacker scenarios with one attacker, no goal, full crew HP and real controls; the gunner fixture uses the neutral helm. Reset restores state.
- Verify activation, closing, continued circling motion in clear water, pursuit after the crew escapes the orbit, cooldown and clear firing distance, dodgeable shots, friendly fire, mine and terrain collision, armor, ordinary sinking with a cosmetic effect but without blast damage or mine chains, and crew contact. Verify both developer scenarios and the existing approximately two-minute solo route. Chasers, bots operating weapons, repairs and reward mechanics remain deferred.
