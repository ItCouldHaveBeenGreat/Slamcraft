# Sailing Harpooner, supplies and salvage

## Status and role

Planned feature, not yet implemented. The Harpooner is a support role with a dedicated projectile launcher: recover floating items at range and contribute modest damage against enemies. Pickups remain obtainable without a Harpooner. The intent is cooperative positioning, combat support and opportunistic retrieval, not another full-strength gunner.

- Reuse the north-up pullback/release aim pad and player-colored aim preview as the starting controller design. A real flying harpoon requires leading moving targets. On contacting a collectible, pull the actual item toward the moving crew ship; credit the pickup when it reaches the hull. Render a visible tether while retrieving. Hitting an enemy deals damage, without moving the enemy. Harpoon damage should be roughly half that of a standard gun (initially the starting Mortar); alternate upgrade paths may change that.
- Initial suggested tuning, not final: 18 damage (half the current 36-damage Mortar), range 14 units, projectile speed 14 units/s, retrieval speed 7 units/s, 12-second reload after the shot resolves, one active harpoon/retrieval at a time. The projectile should be relatively quick, but the long reload should make each shot count; misses incur the same reload as hits. Detailed aim/power behavior, moving tether geometry, obstacle obstruction and release/retraction behavior remain to be playtested. Terrain and intact enclosure walls block the harpoon. Proposed mine interaction: detonate the mine instead of reeling it aboard.
- Keep role ownership, aim expiry, cooldown, projectile collisions, pickup state and reward credit on the existing authoritative room simulation. Local/developer sessions use the same rules. Follow existing fog rules for target visibility.
- Proposed roster: replace the currently inactive Carpenter slot with Harpooner, retaining one human helm, three gunner slots, five maximum humans and bots in unoccupied roles. Final seat assignment and bot priorities remain open; suggested bot priority is safely reachable upgrade boxes, useful repairs, gold, then enemy damage. Avoid a bot trivializing optional challenges. Carpenter remains deferred.
- Start with only four repeatable upgrade cards: Reinforced hull (+20 shared max HP), Iron bands (+1 shared flat armor), Hull regeneration (+1 shared HP/s), and Quick reload (−10% Harpoon reload duration per selection, multiplicative). Use the existing three-choice drafts, per-role ownership, and shared durability semantics. More interesting range/retrieval tradeoffs, damage specialization and salvage utility are deferred until the basic role is playtested.

## Three pickup types

All three can be collected either by ordinary hull contact (including swept crossings) or by successful harpoon retrieval. Award once only, even if ship contact and retrieval occur on the same tick. Collection is shared crew benefit, not dependent on a human occupying the role.

| Pickup | Visual | Effect |
|---|---|---|
| Upgrade box | Existing closed gold reward box with sparkle | +1 end-of-encounter upgrade roll for each implemented role when the encounter has a draft. |
| Repair supplies | Distinct supply crate with a readable repair cue | Immediately restore 10% of the crew's **maximum** hull HP, capped at maximum; cannot revive a sunk ship. |
| Gold | Open chest visibly filled with gold | Award currency; no upgrade roll or healing. |

Keep current upgrade box placement challenging. New items may reward detours, defeating targets or breaking defenses. Repair should be useful when damaged, not erase the cost of mistakes; avoid excessive healing drops. Show distinct readable pickup feedback. Gold denomination, ownership (proposed shared crew purse), lifetime (proposed current voyage), UI and spending rules remain open. No shop or purchases in the first implementation; track gold separately from upgrade rolls. Final victory remains without a draft.

## Armored treasure enclosures

- Add optional small enclosures formed by four finite destructible walls around a pickup (e.g. treasure or gold). Each wall has its own HP and relatively high flat armor. Walls are real physical obstructions, not just decorative lines: intact walls stop harpoon shots and prevent the crew ship from sailing straight through. Destroying a wall opens a passage; a breach must be wide enough to permit hull or harpoon access as intended.
- The gunners can attack and destroy wall segments; the Harpooner's lower per-shot damage and the wall's flat armor should make it inefficient to clear an enclosure alone. Harpoons can damage a wall but cannot retrieve the enclosed item through an intact one. After a breach, the Harpooner can shoot through the opening and reel the item back (or the crew can sail through a sufficiently wide opening). Do not credit retrieval through solid walls.
- Suggested initial tuning (not agreed final numbers): 50 HP, 10 armor per wall, so an 18-damage harpoon deals 8 damage versus a 36-damage mortar dealing up to 26 before falloff. Low-damage Rapid-fire may be ineffective against this armor; heavier guns are deliberately better. Mortar splash uses normal falloff and armor; laser can damage intersected walls. Final wall dimensions, damage/occlusion interactions with other weapons, enemy movement and enemy damage to walls remain open.
- Treat wall HP, collision, breach and item credit as authoritative game state. Show damaged walls and a clear break/destruction effect so the gunners and Harpooner can coordinate. Place enclosures off the required route so destruction is optional, and avoid making every pickup accessible without meaningful risk or effort.

## Boss convoy supply ships

- Add optional supply ships crossing the arena behind the boss, as though the larger warship is protecting a convoy. They are independent moving ships, not minions spawned from the boss or attackers homing on the crew.
- Destroying a supply ship drops floating loot at its destruction location (repair supplies and/or gold). The crew must collect those physical items, by harpoon or hull contact. Retain the existing boss fight and wreck-site destination objective; no supply ship kill or loot collection is required for victory.
- Schedule only two supply ships per Battle, with a configurable 30–45 second interval; provisional fixed timings are 35 and 70 seconds after active encounter play begins. No replacement waves or additional spawns. Stop scheduling new ships if the boss is defeated or the encounter ends; existing ships continue until encounter resolution. Pause freezes spawn time.
- Give supply ships a distinct visual identity (less threatening than the boss) and predictable crossing routes. Clearly show which loot they carry on the deck with a visible repair crate or open gold chest; the deck cargo matches the actual dropped items. Their routes and timing should create a meaningful choice between attacking the boss, chasing supplies or remaining safe. Stats, exact routes, defenses, gold amount and drop composition remain open. In later nonfinal Battle encounters, upgrade boxes may be considered as convoy drops; the current final Battle has no upgrade draft.

## Acceptance checks for implementation

- Demonstrate a dedicated developer harpoon scenario with a moving or stationary target, all three pickup types, and an armored four-wall enclosure. Verify collection by hull and harpoon, swept collisions, misses, aiming/ownership, cancellation, reeling, cooldown, fog and no duplicate reward.
- Verify walls block retrieval and sailing until destroyed; damage respects armor, and destroyed sections cease blocking. Test gunner clearing followed by retrieval, and a hull-contact collection path without a Harpooner.
- Verify repair is exactly 10% of upgraded maximum HP and capped at max; gold is tracked separately from upgrade rolls. No reward on failed encounters that would cause progression, no revival.
- Verify the boss objective/goal remains unchanged; at most two supply ships cross behind the boss on the configured cadence, display matching cargo, and leave collectible loot only once at their actual death location. No convoy or loot requirement for victory. Test local and hosted authority and reset/pause behavior.
