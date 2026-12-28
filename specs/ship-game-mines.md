# Sailing sea mines and island variety

## Mine mechanics (first playtest)

- A sea mine is a stationary destructible hazard on the 2D water plane. Its dark floating sphere with short radial spikes and a warm accent makes it distinct from islands and coral. Use a configurable collision radius, initially 0.65 world units. Mines are not solid terrain; they detonate and are removed instead of bouncing ships.
- Contact with either faction’s hull or a single cannonball from either faction detonates the mine. Check swept circle intersections for both hull and projectile motion. A projectile stops at the first intersected mine or solid reef, including when several are crossed in one tick; terrain wins an exact tie. Process hull contact before projectile damage in each tick. Mines are consumed once, even if several shots hit simultaneously.
- Each detonation applies a single area-of-effect hit to the crew ship. Initial tuning: raw maximum damage 30 HP, blast radius 4.5 world units, linearly decreasing to zero with distance from blast center to the nearest point of the crew hull (center distance minus hull radius, clamped to zero). Apply flat armor after falloff, and clamp HP at zero. A distant shot can clear a mine without risking damage; shooting a mine too close can hurt the ship. Mine blasts are hazards, not direct crew-weapon self-damage.
- A detonation triggers other live mines whose centers are within a separate configurable chain radius, initially 3 world units. This propagates through a connected cluster in the same simulation tick; every mine detonates at most once, and each blast contributes its own damage after falloff and armor. Mines never detonate just because they are adjacent; a hull contact or projectile starts the chain. No drifting mines or respawns in this slice. Preserve the existing cannon range, speed, cooldown and ammo. Sinking still takes priority over reaching the destination. Expose per-encounter mine fixtures and configurable damage/radii for later tuning.
- Explosions are short-lived authoritative events (0.75 seconds initially). Render a brief, stylized orange flash and an expanding pale water ring that fades. Visual effects never apply damage. Only send mines visible within the ship's normal sight radius (including their footprint); send explosion events only when the blast center is within sight. Keep events long enough to appear in the existing 15 Hz snapshots; no effect for hidden mines.

## Chase and testing

- Scatter a hand-authored set of mines primarily along the center of the 273-unit Chase corridor, in navigable spaces between the existing reefs. Include deliberately spaced clusters of three mines that can chain react without involving distant hazards. Leave a viable, approximately 80–90 second route for the solo human helm (unoccupied bots still idle). Gunners can clear mines as a shortcut/cooperative task; clearing every mine is not required.
- Add a static-GitHub-Pages developer scenario **Gunner — sea mines** with a stationary ship, visible fixed mines at varying bearings/distances (including one close enough to demonstrate blast damage and a distant three-mine chain cluster), the actual gunner UI, normal cooldown and shared view. Retain the existing open-water gunner fixture. Reset restores all targets and health. This scenario remains free of enemy AI or repair mechanics.
- Verify hull contact detonation, exact falloff/armor/zero damage, projectile detonation at the nearest hit before an obstruction, transitive chain propagation, no spontaneous or duplicate detonation, per-blast damage, expiry, visible-only snapshots, independent reset/room state, and a collision-free Chase route. Verify developer scenario and both local and hosted multiplayer tests.

- See [Minefield](ship-game-minefield.md) for fixed transverse mine strings, side gaps, and mine-clearing bot behavior.

## Island variety

- Preserve existing map positions and collision radii. Assign fixed visual variants: rocky islets, simple sandy islands with chunky palm trees, and low colorful coral reefs. Keep the visible solid footprint legible and roughly the same as its collision circle. Palms and coral are simple decorative Three.js geometry, not separate obstacles or new gameplay types. Use a limited, readable palette and stable placement across visits and resets.
- Verify visually that the variants are distinguishable and that collision mechanics, visibility and the existing course route remain unchanged.

## Open decisions

Final mine density, chain radius, damage and blast tuning; moving mines and future explosion effects. Enemy steering includes live mines in the same local avoidance checks as reefs, but actual contact and hostile projectiles still trigger mines. Mine damage to enemy ships and ship-to-mine interactions follow [explosive attackers](ship-game-explosive-ships.md). Carpenter repair, functional bots and progression remain separate iterations.

- Crew-deployed mines from the [Mine Layer upgrade](ship-game-mine-mortar.md) share these rules with separate per-mine tuning and deployment semantics. The Juice is Loose caps each mine blast’s crew damage at 5 HP after its 75% reduction, including chain blasts.
