# Sailing game ship and weapon attributes

## Scope

Establish the initial attribute vocabulary for the [cooperative sailing game](ship-game.md), including the helm, gunners and carpenter. This is a design foundation, not final balancing or a complete physics, combat or repair specification. Values and equations will be refined in feature specs before implementing the corresponding behavior.

## Ship movement

The helmsperson controls the ship's direction and speed. The ship has independently tunable movement attributes:

| Attribute | Meaning |
|---|---|
| Maximum speed | Upper limit on ship travel speed. |
| Acceleration | Rate at which the ship gains speed. |
| Turning speed | Rate at which the ship changes heading, measured in degrees per second. |
| Braking rate | Rate at which the ship slows down when braking. |

Braking should be deliberately difficult: slowing down should require time and anticipation rather than an instantaneous stop. Braking and acceleration can be tuned independently. See [helm and shared movement](ship-game-movement.md) for the agreed control model. Exact units for linear motion, response curves, numerical defaults and environmental effects are open.

## Ship durability and carpenter

The ship has the following attributes:

| Attribute | Meaning |
|---|---|
| Hit points | The ship's remaining durability and maximum durability capacity. |
| Armor | Flat reduction of incoming damage, floored at zero; see [gunnery and damage](ship-game-combat.md). |
| Passive regeneration | Automatic restoration of durability over time. Initial value is zero. |

The carpenter repairs damage sustained during an active encounter. The role is intended to be more cerebral than steering or firing. A dedicated repair minigame is a candidate; its mechanics, constraints, and interaction with damage and repair rates require their own iteration. Carpenter upgrades may eventually cover repair capabilities and hull or durability improvements. For now, basic shared hull and armor upgrades are offered to helm and gunner roles, as described in [encounter rewards and upgrades](ship-game-upgrades.md#shared-durability). Carpenter is still a placeholder. As with other non-helm roles, an unoccupied carpenter role is filled by a simple bot using the same gameplay command interface and rules as a human.

## Sight

The ship has an upgradable sight range expressed as a world-space radius, used for the [fog of war in Chase](ship-game-chase.md). The normal encounter starts at radius 14; the helm owns sight upgrades. Isolated developer fixtures may use radius 22 to show their test targets.

## Weapons

Each weapon has a maximum rate of fire, limiting how frequently it can fire, and a weapon-specific firing behavior. A simple cannon can launch a single cannonball that deals a scalar amount of damage on impact. A weapon can also launch multiple projectiles per firing action; grapeshot is an example, with each projectile dealing damage on its own impact. Keep the weapon module flexible enough to represent different projectile types and firing behaviors rather than hard-coding all weapons as single-ball cannons. See [special weapons](ship-game-special-weapons.md) for rapid-fire, guided torpedo and ballistic mortar prototypes with independently tunable behavior. Rockets and additional variants remain open.

The gunner's existing pullback-and-release control remains the intended initial firing gesture. Rate-of-fire limits apply to the weapon, not to each individual projectile in a multi-projectile shot. The default mortar’s pullback increases landing range, not velocity; it has unrestricted firing direction and unlimited ammunition. See [gunnery and damage](ship-game-combat.md) for the agreed controller and projectile behavior. Numerical charge curves, reloads, damage values and special behaviors remain open. Default crew mortar shells and enemy cannon projectiles must be dodgeable through ship movement and encourage leading shots; the [Chase encounter](ship-game-chase.md) calls for a repeatable benchmark once the movement and projectile parameters are specified. No multiple damage types are established.

## Acceptance checks

These checks apply as the corresponding features are implemented and further specified:

- Verify maximum speed, acceleration, turning speed and braking can be tuned independently. The ship cannot stop instantaneously by braking. Establish quantitative movement and stopping checks when initial parameters are agreed.
- Verify damage affects ship hit points and passive regeneration begins at zero. Test armor, repair, maximum hit points and regeneration against their eventual explicit rules.
- Verify the carpenter can repair during an encounter and receives repair and hull/durability-related upgrade options when available; validate the role's commands through the same authorization and simulation paths as other roles.
- Verify that a weapon cannot exceed its configured maximum rate of fire. Verify a single-projectile impact applies its specified damage, and when multi-projectile weapons are introduced, that each projectile can contribute damage without counting as a separate firing action.
- Test that role-specific upgrades modify their specified attributes or capabilities and persist between encounters.
