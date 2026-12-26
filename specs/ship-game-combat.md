# Sailing game gunnery and damage

## Gunner role and aiming

- A gunner typically controls one gun in the first prototype. Do not hard-code a one-gun-per-gunner invariant: future roles may operate several weapons, including special weapons with long cooldowns.
- Start with a simple circular phone controller. Press near center and drag opposite the intended firing direction, then release to fire. Pull downward to aim forward/up; left/right adjustments change the aiming direction. Show a simple ship outline to communicate the ship's current orientation and approximate source of the shot. Align the aiming presentation with the shared view so the player can reason about direction; exact orientation mapping and aim timing must be refined during playtesting.
- The default gun can fire in any direction regardless of the ship's heading (360 degrees). Make firing arcs configurable by weapon so later weapons can be restricted relative to the ship.
- Pulling farther primarily increases maximum projectile range and also increases projectile speed slightly. Keep range and speed independently configurable; do not assume range is an implicit consequence of speed. Charge curves and the exact range-expiry mechanism are open.
- The initial cannon projectile travels on the water plane, not in a ballistic arc. It collides with applicable world objects along its path. The default crew gun has unlimited ammunition; support later weapon-specific ammunition limits. Rate-of-fire limits and the dodge/lead requirement in [Chase](ship-game-chase.md) still apply. Future weapons may use other flight behaviors.

## Damage and collisions

- Use scalar hit points and scalar incoming damage. Armor is a flat damage reduction, not a percentage: damage applied is max(0, incoming damage - armor). Armor cannot turn a hit into healing. A high-damage hit can overcome flat armor without a separate armor-piercing damage type.
- When a ship reaches zero hit points, it sinks. If the crew ship sinks, the encounter fails.
- Ships can collide with one another. Collision damage depends on impact speed, with higher-speed impacts causing greater damage; precise speed definition, damage equation, armor interaction for collisions, damage to each participant and bounce response remain open. Island/reef contact damages the crew ship and bounces it away as specified in Chase.
- Crew weapons can hit sea mines. The exact mine hit, destruction and detonation rules remain open.
- Friendly fire between enemy ships is enabled: enemy-fired projectiles can collide with and damage other enemy vessels. The crew's own weapons cannot damage the crew ship itself. Other source-ownership and explosion rules remain open.
- Keep authoritative hit and damage calculations on the server. A phone sends a firing intention, not a hit result or damage amount.

## Acceptance checks

- A gunner can aim and fire in every direction with the default weapon, even if the helm changes heading. Verify a configured restricted weapon cannot fire outside its allowed arc once such a weapon is introduced.
- Verify longer pulls increase range and increase velocity by a smaller relative amount under the agreed tuning; check rate-of-fire limits, unlimited default ammunition, and plane-based collision including fast projectile crossings. Resolve detailed aim/range timing before implementing.
- Verify the default shot satisfies the Chase dodge/lead benchmark once established.
- Verify flat armor: e.g., an incoming 12 damage against armor 5 applies 7; incoming 3 against armor 5 applies zero. Verify zero hit points sinks the ship and a sunk crew ship fails the encounter.
- Verify ship-to-ship collision and greater damage for higher impact speed at otherwise identical conditions once collision equations are specified.
- Verify crew shots can hit mines, enemy shots can damage other enemy ships, and crew shots cannot damage their own ship.

## Open decisions

Aim gesture geometry, orientation synchronization and press/release timing; default shot speed, charge and range tuning, weapon position, cooldowns, multi-weapon UI, collision and mine equations, armor applicability to non-projectile damage, and the details of sinking presentation.
