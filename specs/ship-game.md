# Cooperative sailing game

## Scope

An unnamed cooperative naval roguelite for one to five human players. The crew collectively operates one sailing ship. Each player uses a phone to control the capabilities of an assigned role, while a separate shared display (such as a TV) presents the ship and game world. See [multiplayer](ship-game-multiplayer.md), [ship and weapon attributes](ship-game-attributes.md), and [repository integration](second-browser-game.md).

## Crew and controls

- The helmsperson controls acceleration and turn rate using the [thumb-operated helm control](ship-game-movement.md). This role must always be occupied by a human; a single human player occupies the helm.
- With multiple humans, players choose their roles, subject to the mandatory human helm. More than one gunner role may be available. The roster is one Helmsperson, three Gunners and one Harpooner, replacing the original inactive Carpenter slot (five seats total).
- Simple bots fill unoccupied non-helm roles. Bots operate through the same gameplay commands and mechanical rules as humans.
- A gunner uses a touch-based slingshot gesture: press and drag to aim and charge, then release to fire. See [gunnery and damage](ship-game-combat.md) for the initial gun and aiming requirements.
- The [Harpooner](ship-game-harpooner.md) retrieves collectibles at range and contributes modest damage; replaces the Carpenter seat; detailed controls remain to be playtested.
- The future carpenter repairs damage to the ship during encounters and may receive upgrades related to repair and hull/durability. For now, basic shared hull and flat armor upgrades belong to all three implemented role decks. The role is intended to be more cerebral; the repair interaction (potentially a minigame) remains to be designed.

## Encounters and progression

- A run consists of successive encounters with defined objectives; see [voyage transitions](ship-game-transitions.md) for finite run length, reports and victory. Players retain their roles between encounters in the initial version. A typical encounter lasts around five minutes; this is a pacing target, not a hard deadline.
- The initial encounter, [Chase](ship-game-chase.md), requires navigating a hazardous corridor to a marked destination while keeping the ship alive. The next encounter concept is [Battle](ship-game-battle.md): defeat a boss, then sail alive to the goal created at its death location.
- After an encounter, resolve its outcome and enter a reward and upgrade phase before starting the next encounter.
- Players individually select available upgrades. The ship and its role-specific capabilities are upgradable; upgrades are associated with specific roles and carry forward within the run. A successful nonfinal encounter grants 100 gold by default, with 100 per collected upgrade box and 10 per ordinary gold pickup. Every 100 available gold grants one roll; each crew member carries the remainder forward. Each roll presents three random role-specific upgrade options, from which the player chooses one. See [rewards and upgrades](ship-game-upgrades.md) for rules and proposed starter decks; allocation and detailed tuning remain open.

## Visual direction

Use a cute, minimalist, voxel-inspired sailing ship (such as a small galleon) in an isometric view. Start with a simple hull, masts and sails and a limited palette of roughly four or five colors. All ships belong to an Age of Sail setting: wooden hulls, sails, masts and spars, with no modern motorboats. Enemy vessels should read as variations on the same simple sailing-ship design. The player ship is larger than ordinary enemy ships; deliberately oversized boss-type vessels are exceptions. See [visual direction and water effects](ship-game-visuals.md). Actual voxels, elaborate models, detailed textures and realistic water are not required. The display should make gameplay state legible, with a simple prototype preferred over visual polish.

## Open decisions

- Title and URL slug; full crew roster, detailed role selection and possible later role changes.
- Movement and sailing physics, detailed weapon and durability rules, carpenter repair mechanics, hazards, enemies, and the exact destination arrival condition.
- Difficulty progression, encounter generation and any progression between runs.
- Upgrade economy, effects, choice presentation and bot upgrade selection.
- Detailed camera options, control tuning and renderer implementation.

## Acceptance checks

- Start a session with one human on the helm and bots in all remaining roles. With additional players, verify role choice never leaves the helm controlled by a bot.
- From phone controllers, steer, fire and (once specified) repair through the appropriate roles and observe the effects on the shared display.
- In the initial encounter, verify that reaching the destination alive satisfies the objective and that a destroyed ship cannot meet it.
- Complete an encounter, select an offered role upgrade, and verify its specified effect carries into the next encounter. Once rewards and effects are specified, test the corresponding eligibility and selection rules.
- Check the shared display for an isometric, readable sailing ship and the individual phone controls on a narrow touch viewport.
- Once movement and encounter parameters are specified, establish a repeatable pacing benchmark near five minutes.

These are foundation-level checks for the eventual prototype, not a claim that the mechanics are implemented. Resolve material gameplay rules in feature specs before implementation.
