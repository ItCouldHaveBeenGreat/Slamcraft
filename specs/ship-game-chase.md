# Chase encounter

## Objective and pacing

Chase is the first encounter type in the [cooperative sailing game](ship-game.md). Sail from a starting location to a clearly marked circular destination at the far end of the map while keeping the ship alive. Reaching the circle alive wins the encounter and leads to the reward and upgrade phase. Defeating enemies and collecting pickups are optional rather than conditions of victory. For the first navigation-focused Chase prototype, shorten the start-to-goal distance from 390 to 273 units (70% of the previous length), targeting roughly 80–90 seconds on the fast route, not a fixed deadline. Keep corridor width, ship movement, hazard radii, weapon ranges and both treasure challenge layouts intact; compress longitudinal spacing between hazards, preserving internal dimensions of the inlet and fortified cache. Longer and more demanding encounters can still target the original five-minute pacing.

## Map and hazards

- The map is a long, wide, generally linear corridor of navigable water. Obvious, impassable cliffs bound both sides. The crew can maneuver laterally within the corridor rather than being forced along a single track.
- Design the fastest route to have the greatest concentration of hazards, with safer but longer alternatives. Avoid an unobstructed central shortcut that is both the fastest and safest choice. Exact routing and hazard density are tuning decisions.
- Place small islands and reefs along the route so the helmsperson needs to steer around them. Contact with an island or reef damages the ship and causes it to bounce away from the obstacle rather than pass through.
- Include recognizable sea mines, visually represented as simple spiked floating balls, as additional hazards. Crew weapons and ship contact detonate mines as specified in [sea mines and island variety](ship-game-mines.md).
- Some islands have destroyable static [cannon towers](ship-game-island-defenses.md) with longer firing range than ships.
- Show a clear indication of the destination direction even before the circle is visible. The goal circle itself is clearly identifiable when in view.

## Enemies and pursuit

Enemy ships are bot-controlled. The encounter may contain a configurable mix and number of enemies initially placed at locations along the route. These placements do not imply that enemies remain stationary after activation.

| Enemy | Behavior |
|---|---|
| Explosive attacker | Approaches the crew ship with the intent of ramming and exploding, using the [explosive attacker rules](ship-game-explosive-ships.md). Use a recognizable sailing ship with an exaggerated deck barrel, cartoon sticks of dynamite visibly protruding from the top, and a visible smoke plume or trail so its danger is obvious. |
| Cannon attacker | Pursues the crew ship until reaching a configured firing distance, then circles while attempting to fire its cannon subject to its weapon's rate-of-fire limit, using the [cannon attacker rules](ship-game-cannon-ships.md). Use a variant of the player's sailing ship; a visible gun model is not required. |
| Chaser | Arrives behind the crew, spawning at the player's original starting location after a configurable delay, initially 18 seconds from encounter start. Pursues the crew with a high movement speed, using the same underlying ship mechanics as other enemies. Use a sailing-ship variant of the player's ship, not a modern motorboat or speedboat. |

Use [recurring chaser](ship-game-chasers.md) waves of two cannon-armed sailing ships at 18 and 31 simulation seconds, increasing to three per wave at 44 seconds and every 24 seconds thereafter. Show a centered countdown to the next wave on the shared display. Even a near-fastest viable traversal should engage at least three waves; slower travel or detours should expose the crew to more waves. Preserve launch from the original start and use tunable long-distance catch-up speed rather than spawning near the player. Unoccupied gunner roles use the [gunner bot](ship-game-gunner-bots.md) behavior.

Enemy cannon projectiles and crew mortar shells should be slow enough that a moving ship can steer out of their way. The purpose is to make dodging meaningful and to reward gunners for tracking and leading moving targets rather than simply pointing at the target's current position. Set a repeatable dodge/lead benchmark when movement and projectile parameters are specified. See [ship and weapon attributes](ship-game-attributes.md).

## Camera and fog of war

- The shared display camera follows the crew ship and keeps it centered in the isometric view with fixed world orientation initially; a rotating mode is a later option. See [helm and shared movement](ship-game-movement.md).
- The crew ship has a configurable sight range measured as a radius in world coordinates. The surrounding area beyond this radius is obscured by fog of war, using a cloudy visual treatment with a soft, feathered transition rather than a hard circular cutoff. The sight radius remains the mechanical visibility boundary; decorative clouds communicate it without exposing hidden threats.
- Set the initial sight radius and camera framing so a significant portion of the visible screen is obscured, making navigation and threat discovery meaningful.
- Sight range starts at 14 world units and can be upgraded by the helm. Treasure spotter reveals optional pickup directions even outside sight. The objective direction indicator remains useful even if the destination is outside sight range.
- Exact cloud shapes and transition width, whether previously visited terrain remains partially visible, and visibility rules for individual object footprints remain open.

## Optional pickups

Place optional collectibles along the course. Some can be collected by sailing through them; defeated enemies may drop collectibles that can also be collected by sailing through them. Each upgrade box grants 100 gold toward an extra roll in the [upgrade draft](ship-game-upgrades.md) at the end of the encounter. They are not required to reach the goal. Each optional reward should present an understandable challenge or tradeoff: for example, defeat a reward-bearing enemy, navigate a mine-surrounded pickup, or enter and backtrack from a dead-end detour. Avoid placing rewards without an associated challenge. For the first Chase map, replace the five easy floating boxes with exactly two optional challenge boxes. A rough but successful run earns only the completion roll; an average run collects one optional box; exceptional play can collect both (three rolls total, including completion). These are playtest targets, not enforced accuracy or difficulty thresholds.
- **Dead-end inlet:** west-side rocky arm and closed northern end near (−15.4, −98.35). The only entrance is from the south; sail into the pocket, slow/turn, then backtrack to its mouth before continuing north. Overlapping terrain footprints must prevent clipping through or collecting the box from outside. Leave room for the crew ship to turn in place.
- **Fortified mine cache:** near (−12.5, −185.5), place a closed ring of six chain-connected mines surrounding the box, with two static cannon towers on small flanking islands facing the cache. Players can clear the mines safely with ranged fire, deal with or dodge the towers, and then collect the box. Avoid unavoidable mine damage or making the cache a compulsory stop. Enemy/mine interactions retain their existing rules. Solo gunner bots may deliberately clear this marked ring when the helm approaches it, using the existing safe forward mine-aiming logic; ordinary Chase mines remain unchanged.
- Keep the normal fast route viable without collecting either; leave other encounters' layouts and rewards unchanged. Preserve swept pickup radius 0.7 and 100 gold per box. The HUD shows collected / available boxes without revealing hidden locations; Treasure spotter still reveals directions. Enemy drops and additional reward types remain later decisions.

## Open decisions

- Corridor dimensions, initial route layout, placement method, cliff contact response, obstacle collision damage and bounce equations.
- Mine balance and future variants, enemy attack and spawn details, projectile and steering parameters, and armor applicability to other collision damage.
- Camera zoom/framing and cloud rendering details remain tunable.
- Additional pickup types and enemy drops; fine-tuning goal and arrival geometry.

## Acceptance checks

- From the start, show an intelligible direction toward the goal. Navigate a route through the bounded corridor; verify ships cannot cross its cliff walls and hitting an island or reef damages the ship and bounces it away.
- Check the fast route collects neither box; the inlet can be navigated without collision but requires southward backtracking, and the cache has no safe approach through intact mines. Verify a safe mine-clearing shot, accessible collection afterward, and the two towers’ range.
- Verify visible hazards and different enemy types are distinguishable when within sight. Check the explosive attacker's smoking barrel silhouette and the sailing-ship silhouettes of cannon attackers and chasers. Verify the explosive attacker approaches to ram, the cannon attacker pursues into firing range and fires subject to its weapon limit, and the configured chasers do not spawn before the delay but spawn at the original starting location when it elapses.
- Verify crew mortar and enemy cannon projectiles satisfy the agreed dodge/lead benchmark once specified.
- Move the crew ship and confirm the camera follows it, sight range remains centered on it, and increasing sight radius reveals a larger area without changing the objective. Verify a cloudy, soft-edged fog treatment rather than a hard visual cutoff.
- Sail through a placed collectible and an enemy-dropped collectible. Verify each affects the upgrade phase according to the eventual reward rules; skipping them does not prevent victory.
- Reach the goal alive and verify the encounter ends successfully and enters the upgrade phase. A destroyed crew ship cannot win by reaching the circle.
- Verify that a collision-free route through the initial course at the baseline parameters is achievable in roughly 80–90 seconds; tune later encounters separately.

These are high-level scenario checks; specify material mechanics and parameters before implementing their detailed behavior.
