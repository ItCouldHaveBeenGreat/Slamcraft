# Sailing special weapons

## Loadout and common rules

- Preserve Cannon unchanged. Choose a weapon per gunner seat in encounter configuration; the server determines weapon and stats, never a client packet. Keep weapon definitions and parameters separately tunable for later upgrades; multiple weapon slots and loadout selection/progression remain deferred. Standard Chase and gunner bots use Cannon. Add isolated static developer fixtures for each special weapon, with one human gunner and neutral helm.
- All aim is fixed world north unless steering the launched torpedo with relative turn/throttle. Keep authoritative per-owner cooldown, aim, trajectory, collision and damage, and interpolate display motion. Projectiles and targets are visible under normal fog rules; no additional sight from a torpedo. Accept only authenticated assigned gunner commands for the active weapon. Clear hold/aim/steering on cancellation, blur, disconnection or pause; repeated intentions expire if not renewed. Human colors remain recognizable.
- Splash damage to enemies (ships and defenses) falls linearly from nearest hull edge to its configured radius, then subtracts flat armor. A crew weapon's own blast never damages the crew directly; mines or explosive ships detonated by it can damage the crew normally. Splash triggers mines within its radius/footprint. Terrain does not shield splash. Apply each blast once, using the existing mine/enemy chain logic for secondary events. Draw a short-lived circular splash ring at actual weapon blast radius plus a flash, independent of ship destruction effects.

## Guided torpedo

- Launch with the existing pullback release (angle selects initial heading; pull strength is not a range control). After launch the phone switches to the helm-like two-axis latched steering pad without a ship outline; thumb x turns, thumb y accelerates/brakes, release holds last command. Show remaining torpedo time and current speed. An initial forward setting accelerates it until the player changes the lever; control expires after 0.5s without renewal. It is a stylized fictional guided surface weapon. The shared display still follows the crew ship; render the torpedo using the gunner color.
- One active torpedo per gunner, initially speed 5 units/s, max speed 9, acceleration 5 units/s², turn 125 degrees/s, neutral braking 1, active braking 5, radius 0.25, lifetime 10 seconds. Contact with an enemy, mine, reef or map boundary detonates (swept collision, first contact). Ignore direct crew hull collision. Expiry harmlessly removes it. Splash maximum damage 65, radius 4.5; reload 10 seconds from launch, unlimited ammunition. On detonation/expiry restore the launch controller without permitting an accidental release-to-fire. Gunner can retain/reacquire control after reconnect; neutralize stale input first.

## Rapid-fire gun

- Direct aim on the same fixed-north circle: touch/drag outward toward intended direction, hold to fire, release/cancel stops. No pullback gesture or traditional reload phase. Center dead zone stops shooting. Show damage, speed and shots per second; rate limiter is authoritative, one shot every 0.3s (about 3.3/s), not a burst of banked shots. Hold renews at controller cadence and expires after 0.5 seconds. Full 360-degree direction, unlimited ammo, speed 5.8 units/s, damage 6, range 20 units. Projectiles travel on the surface and hit the first valid object like Cannon.

## Mortar

- Pull back and release like Cannon; charge selects landing range 4–24 units beyond the launch offset. Ballistic shot travels toward fixed world-space landing point at horizontal speed 9 units/s; height follows a simple parabolic arc (peak 3.5 units). Ignore ships, mines and reefs while airborne; at landing apply maximum 36 damage in a 3.8-unit radius, including targets which have moved into or out of the circle. Landings outside course boundaries fizzle. Unlimited ammo, reload 3.5 seconds. Show dotted range line and colored landing circle on the shared display while aiming, only when its center is in sight; clip preview beyond sight.
- Show weapon name and relevant stats; replace or hide controls not applicable to the active mode. No extra sliders.

## Verification

- Verify authorization, ownership, input expiry, cooldowns, pause/reset, and distinct gunner weapons; verify continuous rapid fire stops on release/expiry, torpedo steering/first hit/time limit/splash, mortar overflight/landing/splash/falloff, direct self-immunity and secondary damage, and the unchanged Cannon. Developer scenarios use clustered enemy targets, islands/mines where useful, and no destination or time limit. Tune numbers after phone playtesting.
