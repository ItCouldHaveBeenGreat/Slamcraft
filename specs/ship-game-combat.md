# Sailing game gunnery and damage

## Gunner role and aiming

- A gunner typically controls one gun in the first prototype. Do not hard-code a one-gun-per-gunner invariant: future roles may operate several weapons, including special weapons with long cooldowns.
- The default crew weapon is the [Mortar](ship-game-special-weapons.md), replacing the former crew Cannon. Press near the center of the circular phone controller, pull back opposite the intended direction and release. Pin zero degrees to world north at the top, irrespective of ship heading. Show a rotating ship outline and read-only angle/power; no sliders. Pull distance determines landing range, not speed. Default firing arc is unrestricted; future weapons may be configurable.
- The mortar travels in a visual arc at configurable horizontal speed (initially 7.125 units/s), ignores intermediate terrain and hulls, and applies area damage at its fixed landing point. The other crew weapons use their dedicated controls and rules in [special weapons](ship-game-special-weapons.md). Enemy cannonballs remain linear surface shots with swept first-hit collision; crew rapid-fire projectiles use the same surface model.
- Show the weapon name, relevant stats and authoritative cooldown where applicable. Mortar cooldown is also indicated by a small X in the center of the phone aim pad and visible landing preview while aiming; dragging remains available. Preserve 30 Hz simulation and 15 Hz snapshots; interpolate confirmed projectile positions and height at render cadence, removing absent projectiles. No prediction beyond known state.

## Live aim previews

- Give each human player a distinct room-scoped color (see [multiplayer](ship-game-multiplayer.md)). On the shared display, draw a dotted aiming line for each actively aiming gunner using that gunner's color. Use the current weapon launch position and world-space aim direction, and convey the intended range where applicable.
- While a gunner drags, refresh the preview frequently enough for it to feel responsive. Use bounded, transient input updates over the existing WebSocket and server state broadcasts; start with the existing 15 Hz snapshot cadence as a tunable target. Clients can interpolate presentation, but actual firing and collision remain authoritative. Live tracers are an experimental feature to evaluate in playtesting; remove or revise them if they are unhelpful. Do not show dotted previews through obscured areas in a way that reveals hidden threats.
- Remove the aim line when firing, canceling, or losing the active aim (including disconnection). A preview is not a projectile or an authoritative commitment to a hit. Exact trajectory prediction, source offset, refresh cadence, and timeout can be tuned while implementing.

## Damage and collisions

- Use scalar hit points and scalar incoming damage. Armor is a flat damage reduction, not a percentage: damage applied is max(0, incoming damage - armor). Armor cannot turn a hit into healing. A high-damage hit can overcome flat armor without a separate armor-piercing damage type.
- When a ship reaches zero hit points, it sinks. If the crew ship sinks, the encounter fails.
- Ships can collide with one another. Collision damage depends on impact speed, with higher-speed impacts causing greater damage; ordinary ship-to-ship contact uses relative velocity magnitude, with raw damage 5 + 3 × impact speed for both hulls, flat armor applied to each. Fresh positive-speed contacts separate and stop the hulls and do not repeat damage until they separate. Explosive attackers retain their special explosion rules. See [ramming upgrades](ship-game-upgrades.md#ramming-upgrades) for helm-specific modifiers. Island/reef contact damages the crew ship and bounces it away as specified in Chase.
- Crew weapons can hit sea mines. Surface hits or mortar/torpedo splash detonate mines under the [mine rules](ship-game-mines.md). A nearby mine explosion can damage the crew even when triggered by their own weapon.
- Friendly fire between enemy ships is enabled: enemy-fired projectiles can collide with and damage other enemy vessels. The crew's own weapons cannot damage the crew ship itself. Other source-ownership and explosion rules remain open.
- Keep authoritative hit and damage calculations on the server. A phone sends a firing intention, not a hit result or damage amount.

## Acceptance checks

- A gunner can aim and fire in every direction with the default weapon. Hold an aim while the helm turns; verify the phone's north remains at the top, the ship outline rotates and the world aim direction does not rotate with the hull. Verify a configured restricted weapon cannot fire outside its allowed arc once such a weapon is introduced.
- Simultaneously aim with two gunners and verify distinct dotted previews on the shared display update while dragging, reflect world direction and charge, and disappear on release or cancellation.
- Verify longer mortar pulls increase landing range while travel speed remains fixed; check rate-of-fire limits, unlimited ammunition, ballistic landing damage and surface collision including fast projectile crossings. Resolve detailed aim/range timing before implementing.
- Verify the mortar landing lead and enemy surface shot dodge benchmarks.
- Verify flat armor: e.g., an incoming 12 damage against armor 5 applies 7; incoming 3 against armor 5 applies zero. Verify zero hit points sinks the ship and a sunk crew ship fails the encounter.
- Verify ship-to-ship collision and greater damage for higher impact speed at otherwise identical conditions including upgraded outgoing damage, incoming mitigation, armor and contact debounce.
- Verify crew shots can hit mines, enemy shots can damage other enemy ships, and crew shots cannot damage their own ship.

## Open decisions

Detailed aim gesture geometry, exact press/release timing, preview range and refresh tuning; mortar speed, charge and range tuning, weapon position, cooldowns, multi-weapon UI, future collision tuning, armor applicability to other non-projectile damage, and the details of sinking presentation.
