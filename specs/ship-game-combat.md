# Sailing game gunnery and damage

## Gunner role and aiming

- A gunner typically controls one gun in the first prototype. Do not hard-code a one-gun-per-gunner invariant: future roles may operate several weapons, including special weapons with long cooldowns.
- Start with a simple circular phone controller. Press near center and drag opposite the intended firing direction, then release to fire. Pull downward to aim north/up; left/right adjustments change the aiming direction. Pin zero degrees to world north at the top of the circular controller, independent of the ship's heading. A simple ship outline rotates in the center according to authoritative ship heading. A fixed pull direction continues to aim in the same world direction as the ship turns. Aim timing must be refined during playtesting. The actual controller has no angle or power sliders and no heading number: show the rotating ship outline and read-only aim angle (degrees) and power (percentage) in the upper right. Only the pullback-and-release gesture controls firing for the default Cannon. See [special weapons](ship-game-special-weapons.md) for weapon-specific controls.
- The default gun can fire in any direction regardless of the ship's heading (360 degrees). Make firing arcs configurable by weapon so later weapons can be restricted relative to the ship.
- Pulling farther primarily increases maximum projectile range and also increases projectile speed slightly. Keep range and speed independently configurable; do not assume range is an implicit consequence of speed. Charge curves and the exact range-expiry mechanism are open.
- The initial cannon projectile deals 20 scalar damage on enemy impact, independent of charge; see [explosive attacker rules](ship-game-explosive-ships.md). It travels on the water plane, not in a ballistic arc. It collides with applicable world objects along its path. The default crew gun has unlimited ammunition; support later weapon-specific ammunition limits. Initial playtest tuning: range 4–30 units, projectile speed 4–5.5 units/s, reload two seconds per gunner. Preserve the authoritative 30 Hz simulation and 15 Hz snapshots; render projectile positions with frame-rate interpolation between received authoritative positions only. Remove projectiles immediately when the next snapshot excludes them, and use the latest confirmed position when paused or finished. Rate-of-fire limits and the dodge/lead requirement in [Chase](ship-game-chase.md) still apply. Future weapons may use other flight behaviors.

The gunner controller shows the current weapon name (Cannon), damage, projectile-speed range and an authoritative reload meter filling toward ready. Show Ready or remaining seconds; rejected shots do not reset cooldown. Preserve the slingshot gesture and read-only angle/power. Cooldown and stats are supplied by the simulation for the authenticated gunner, including local play.

## Live aim previews

- Give each human player a distinct room-scoped color (see [multiplayer](ship-game-multiplayer.md)). On the shared display, draw a dotted aiming line for each actively aiming gunner using that gunner's color. Use the current weapon launch position and world-space aim direction, and convey the intended range where applicable.
- While a gunner drags, refresh the preview frequently enough for it to feel responsive. Use bounded, transient input updates over the existing WebSocket and server state broadcasts; start with the existing 15 Hz snapshot cadence as a tunable target. Clients can interpolate presentation, but actual firing and collision remain authoritative. Live tracers are an experimental feature to evaluate in playtesting; remove or revise them if they are unhelpful. Do not show dotted previews through obscured areas in a way that reveals hidden threats.
- Remove the aim line when firing, canceling, or losing the active aim (including disconnection). A preview is not a projectile or an authoritative commitment to a hit. Exact trajectory prediction, source offset, refresh cadence, and timeout can be tuned while implementing.

## Damage and collisions

- Use scalar hit points and scalar incoming damage. Armor is a flat damage reduction, not a percentage: damage applied is max(0, incoming damage - armor). Armor cannot turn a hit into healing. A high-damage hit can overcome flat armor without a separate armor-piercing damage type.
- When a ship reaches zero hit points, it sinks. If the crew ship sinks, the encounter fails.
- Ships can collide with one another. Collision damage depends on impact speed, with higher-speed impacts causing greater damage; precise speed definition, damage equation, armor interaction for collisions, damage to each participant and bounce response remain open. Island/reef contact damages the crew ship and bounces it away as specified in Chase.
- Crew weapons can hit sea mines. A single cannonball detonates a mine under the [mine rules](ship-game-mines.md). A nearby mine explosion can damage the crew even when triggered by their own weapon.
- Friendly fire between enemy ships is enabled: enemy-fired projectiles can collide with and damage other enemy vessels. The crew's own weapons cannot damage the crew ship itself. Other source-ownership and explosion rules remain open.
- Keep authoritative hit and damage calculations on the server. A phone sends a firing intention, not a hit result or damage amount.

## Acceptance checks

- A gunner can aim and fire in every direction with the default weapon. Hold an aim while the helm turns; verify the phone's north remains at the top, the ship outline rotates and the world aim direction does not rotate with the hull. Verify a configured restricted weapon cannot fire outside its allowed arc once such a weapon is introduced.
- Simultaneously aim with two gunners and verify distinct dotted previews on the shared display update while dragging, reflect world direction and charge, and disappear on release or cancellation.
- Verify longer pulls increase range and increase velocity by a smaller relative amount under the agreed tuning; check rate-of-fire limits, unlimited default ammunition, and plane-based collision including fast projectile crossings. Resolve detailed aim/range timing before implementing.
- Verify the default shot satisfies the Chase dodge/lead benchmark once established.
- Verify flat armor: e.g., an incoming 12 damage against armor 5 applies 7; incoming 3 against armor 5 applies zero. Verify zero hit points sinks the ship and a sunk crew ship fails the encounter.
- Verify ship-to-ship collision and greater damage for higher impact speed at otherwise identical conditions once collision equations are specified.
- Verify crew shots can hit mines, enemy shots can damage other enemy ships, and crew shots cannot damage their own ship.

## Open decisions

Detailed aim gesture geometry, exact press/release timing, preview range and refresh tuning; default shot speed, charge and range tuning, weapon position, cooldowns, multi-weapon UI, ship collision equations, armor applicability to other non-projectile damage, and the details of sinking presentation.
