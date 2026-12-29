# Sailing encounter rewards and upgrades

## Agreed foundation

- Every crew member has an individual gold balance, initially zero, with identical income and automatic spending for now (including bots). Upgrade boxes award 100 gold each, ordinary gold pickups award 10 each, and a successful nonfinal encounter awards 100 completion gold, preserving the guaranteed roll. Redeem one upgrade roll per 100 available gold after success; carry unspent gold to the next encounter. A roll means three randomly selected upgrade options from a deck appropriate to the player's role, not an automatic random upgrade: the player chooses one of the three.
- Upgrades are permanent within the current run and affect future encounters. Role assignments remain fixed for now. Gold redemption is automatic; no shop or other spending options for now. Individual spending and shops may supplement this system later. No real-money purchase or monetization.
- Gunners can be offered weapons that change how they play, e.g. a guided torpedo instead of a mortar, and effects that augment their attacks, e.g. a burning debuff dealing one damage per second for ten seconds. Helm upgrades affect ship handling and navigation; helm, gunner and Harpooner decks include basic shared hull durability upgrades until the carpenter role is implemented. Repair minigame effects remain deferred.
- Optional pickups should cost time, navigation risk, or combat effort. They are not required for victory. See [Chase](ship-game-chase.md) for challenge placement ideas. Increasing rewards for detours should interact with increasing pursuit pressure rather than make the reward free.

## First playable draft

1. On victory, freeze encounter simulation. For each seat, combine its previous balance, all gold collected by the crew during the round, and 100 completion gold. Authoritatively settle once: grant floor(available / 100) rolls, spend that multiple of 100, and carry the remainder. Example: 200 from two boxes + 50 from ordinary gold + 100 completion = 350 available, three rolls, 50 carried. No additional base roll on top of the completion gold. Display the redemption on the debrief and the retained balance in the draft. All seats have equal balances with current shared rules, but store and redeem each independently.
2. Each player receives three distinct eligible choices for the current roll on their own phone. Choose exactly one; resolve it, then draw the next roll if any remain. Each roll is independent, so repeatable cards may appear again across different rolls. Show selected card history and rolls remaining. Draw once on the authority, not on each refresh; allow reconnect to the same offer. No free rerolls.
3. The shared display shows crew progress and chosen upgrades, not private selections. When everybody finishes, begin a five-second countdown and move to the next encounter with the same role assignments and upgraded ship. Use a fixed three-encounter itinerary (Chase, Minefield, then Battle; alternate explicit test itineraries are in the transitions spec). See [voyage transitions](ship-game-transitions.md) for the debrief and final victory. Keep all selections across the run, not across a new room/reset. Restore hull to upgraded maximum when preparing the next encounter for its in-world countdown as a provisional simplification; failure ends the run without a draft.
4. Bot seats automatically select from cards their current mechanics can use, avoiding human-only control upgrades (guided torpedo/rapid-fire/charge laser until bot controllers exist). This lets solo and multiplayer explore the same role-based progression. Bot choices should be deterministic for a seeded draft and visible in the shared summary. A disconnected human seat keeps its choices; pause progression until reconnect, with a timeout/fallback decision deferred.
5. Keep the authority in the shared room core for hosted and local play. Offers are assigned to role/seat and roll ID; validate one selection from that exact offer, ignoring spoofed, duplicate, late or cross-seat commands. Derive upgraded attributes and weapons from persistent run state when starting the next encounter; reset transient encounter state (shots, cooldowns, aim, effects, enemies and pickup IDs).
6. First pickup fixture: fixed visible pickup tokens, collected by sailing close enough to touch; award exactly once per token, including a swept crossing. Use a distinct gold box with a subtle animated gold/white sparkle and a collected counter on the shared display. Chase has two challenging hand-authored floating reward boxes; Minefield retains five; Battle has one scripted reward-box drop from a convoy ship; [Harpooner and salvage pickups](ship-game-harpooner.md) include repair supplies, gold currency and armored enclosures/convoy loot with gold contributing toward rolls and repairs healing only. Show collected / available in the HUD, while keeping hidden box coordinates private unless Treasure spotter is active. Other enemy drops and procedural placement follow later.
7. Provide a static developer **Helm — upgrade draft** and **Gunner — upgrade draft** fixtures to inspect role decks, exercise multiple rolls and choose upgrades without playing a full encounter. Each starts with an immediate goal and two boxes; then advances into Battle. The Voyage transitions fixture also includes five ordinary gold pickups to demonstrate a partial balance. The gunner fixture has a stationary test helm that selects upgrades automatically. Preserve the existing isolated combat fixtures as single encounters with no upgrade phase.

## Draft build summary

- Alongside the current three choices and rolls remaining, show the projected ship build for the next encounter: maximum HP, armor, regeneration, maximum speed in knots, acceleration, turning rate, passive/active braking and sight radius. Use persistent upgraded attributes (not depleted HP, transient speed boosts or cooldowns from the completed encounter).
- Show acquired ship perks, including the helm's choices and shared durability cards from all seats. Group repeat selections with a count. Each phone also shows its own selected perk history and, for weapon roles, the projected equipped weapon's name, damage per projectile (and salvo count), reload, projectile speed, range and applicable special stats. Crew summaries include bot upgrades, equipped weapons and remaining rolls. The shared display shows the same ship build and all crew histories without exposing private card offers.
- Refresh these summaries from the authority after each accepted choice, including bot picks and reconnects; no speculative stats from unselected cards. Use the same persistent configuration and weapon profile calculation as the next encounter. Keep the phone view readable with choices above the scrollable build summary on narrow screens and a side-by-side layout on wider screens.
- Show a small, slowly rotating 3D preview of the existing player ship using the same mesh as gameplay. It is cosmetic, does not affect state or input, stops animating outside the draft, honors reduced motion, and may be omitted if WebGL is unavailable.

## Gold presentation and accounting

- Collect both closed boxes and open gold chests via existing hull/harpoon paths; credit exactly once per token. Preserve the box counter and frozen treasure statistic as counts of boxes, and report gross collected gold (including boxes but excluding completion bonus) separately from wallet balance. During play show balance including carried gold and newly collected gold, per crew member.
- During the debrief, show collected gold, completion gold, prior carry if nonzero, available gold, and rolls redeemed. Over the first one second count available gold down in 10-gold increments, increasing the redeemed count each time 100 is spent; stop at the remainder. Show final carried balance, and honor reduced motion by showing the completed result immediately. Animation is derived from the authoritative debrief elapsed wall-clock time; reconnect never restarts it. It does not modify the wallet or grant rolls. Immediate developer drafts skip animation.
- The final encounter and failed encounters do not redeem gold, award completion gold or create a draft; picked-up gold can still be included in the terminal report. Reset balances on a fresh voyage. Verify partial balances across encounters, shared income with individually stored wallets, bot spending, exact-once settlement and stable reconnect/draft.

## Starter decks (experimental tuning)

Use a data-driven catalog with stable card IDs, eligibility predicates, display name/description, and effect descriptions. Include at least three repeatable stat cards per deck so depleted one-time choices do not prevent a three-choice roll. Select without replacement within one roll. Initially no rarity tiers or weighted draws. Values below are experimental per-card effects, not established final balance.

### Helm

| Card | Effect | Repeatable |
|---|---|---|
| Full sails | +20% max speed, −10% acceleration | Yes |
| Trim the sails | +15% acceleration | Yes |
| Responsive rudder | +15% turning speed | Yes |
| Sea brake | +20% passive and active braking | Yes |
| Crow's nest | +15% sight radius | Yes |
| Treasure spotter | Reveal direction and distance to all remaining optional collectibles, even outside sight range | No |
| The Juice is Loose | Take 75% less mine damage (maximum 5 HP per blast); directly striking a mine grants a stack of +150% max speed and acceleration for 15 seconds (max 3) | No |
| Hard Headed | 75% less incoming ship-to-ship impact damage | No |
| Need for Speed | At least +30% outgoing ship-to-ship impact damage, scaling with actual crew speed | No |
| Hull regeneration | +1 shared HP per second | Yes |
| Reinforced hull | +20 shared maximum HP | Yes |
| Iron bands | +1 shared flat armor | Yes |

### Gunner (each gunner has an independent weapon/loadout and upgrade record)

| Card | Effect | Repeatable |
|---|---|---|
| Guided torpedo | Replace current weapon with guided torpedo | Only from starting Mortar |
| Rapid-fire gun | Replace current weapon with rapid-fire gun | Only from starting Mortar |
| Charge laser | Replace Rapid-fire gun with a piercing hold-to-charge beam | Only from Rapid-fire gun; human only |
| Heavy mortar | Replace starting Mortar with higher damage (48) and splash radius (2.6) | Only from starting Mortar |
| Mine Layer | Mortar shells deploy persistent mines; +50% damage, +1 m blast radius, friendly fire (one-time perk) | Mortar or Heavy mortar; human only |
| Triple salvo | Mortar / Heavy mortar fire three tightly clustered full-damage shells simultaneously; double reload time | No; mortar family only |
| Incendiary rounds | Damaging hits add one burn stack (1 HP/s per stack) for 10s; refresh duration, cap 20 | No |
| Heavy ammunition | +15% weapon damage | Yes |
| Quick reload | Reduce reload duration by 10% | Yes |
| Improved powder | +10% projectile speed (torpedo maximum and launch speed if equipped) | Yes, except laser |
| Wider blast | +20% splash radius | Yes, only if current weapon has splash |
| Hull regeneration | +1 shared HP per second | Yes |
| Reinforced hull | +20 shared maximum HP | Yes |
| Iron bands | +1 shared flat armor | Yes |

Proposed weapon-switch semantics: one equipped weapon per gunner in the first version; weapon changes replace it, not add a second control interface. Persistent gunner stat/effect upgrades apply to the equipped weapon even after switching; splash upgrades are dormant on weapons without splash. The starting Mortar branches into Heavy mortar, Rapid-fire gun or Guided torpedo; Rapid-fire can upgrade to Charge laser; [Mine Layer](ship-game-mine-mortar.md) is a separate nonrepeatable perk, not a weapon switch. It stacks with Triple salvo in either order, persists on Heavy mortar, and is dormant outside the mortar family; no downgrade or cross-branch switching. Projectile-speed and splash bonuses are dormant on the laser. Incendiary rounds apply on damaging direct or splash hits to enemies only, not the crew or mines. Each damaging projectile adds one shared burn stack on the enemy (maximum 20), refreshes the ten-second lifetime without resetting the one-second tick cadence, and deals 1 HP per stack per tick (bypassing armor). Stop burn when target dies; pause freezes timers. The stack cap avoids unbounded rapid-fire or salvo stacks. Burn can destroy a target through normal death logic. Triple salvo is a single nonrepeatable card, eligible only while using Mortar or Heavy mortar; it persists when upgrading within the mortar family and becomes dormant if switching to Rapid-fire gun or Guided torpedo. Its cooldown multiplier combines with Quick reload and other weapon modifiers. Each shell retains existing damage, splash, and on-hit effects. See [salvo behavior](ship-game-special-weapons.md#triple-salvo-upgrade).

### Harpooner

See [Harpooner specification](ship-game-harpooner.md). Start with the existing repeatable Reinforced hull (+20 shared max HP), Iron bands (+1 shared armor), Hull regeneration (+1 shared HP/s) and Quick reload (−20% Harpoon reload time). Add a one-time human-only Harpoon Mark II replacement upgrade (steerable projectile at 80% of normal speed). Further role-specific cards are deferred; use the existing three-option draft and shared role progression.

### Shared durability

- Reinforced hull and Iron bands appear in both implemented role decks, with equal ordinary card eligibility for humans and bots. Each selection adds its fixed bonus to the shared ship, regardless of seat; multiple selections from any seats stack additively, independent of weapon progression. Start a fresh voyage at 100 HP and 0 armor. E.g. two hull cards and three armor cards yield 140 maximum HP and 3 armor. The next encounter begins at full upgraded HP; the just-completed encounter and its report are not changed. Armor subtracts its value from each incoming damage event after falloff, floored at zero, using existing combat rules. Hull regeneration is repeatable in both decks (including bots), adds 1 HP/s per selection, heals continuously during active encounter simulation up to maximum HP, and cannot resurrect a sunk ship. No manual repair is introduced. Display projected shared durability in the draft, and current armor and regeneration in the shared HUD when nonzero. Keep armor caps open for balance testing.

### The Juice is Loose

- Single helm card. All mine blast damage to the crew (including chain reactions) is multiplied by 0.25 after normal falloff and flat armor, then capped at 5 HP per individual blast. Enemy damage and non-mine damage are unchanged. Direct swept hull contact with a live mine adds one 15-second boost stack (maximum three; at cap replace the oldest stack); shooting a mine or getting caught in its blast alone does not grant a boost.
- Each active stack adds +150% of the normally upgraded maximum speed and acceleration, additively (1/2/3 stacks = 2.5×/4×/5.5×). Each stack expires independently; at cap the oldest expires and is replaced with a fresh stack. Existing steering/braking and collisions still apply, with no instant speed jump. Clamp actual speed to the new maximum as stacks expire. Only active simulation time counts; reset stacks on new encounter. Show stack count and time to next expiry on the display and helm phone. Provide static Helm — The Juice is Loose fixture with mines and +1 HP/s regeneration for isolated playtesting.

### Ramming upgrades

- Hard Headed and Need for Speed are independent, one-time helm cards. Apply them only to crew collisions with ordinary moving-ship entities, including supply ships and bosses, not reef/cliff or wall contact, mines, tower hits, explosive-attacker blasts or projectile damage. Enemy-to-enemy collisions remain unchanged.
- Hard Headed reduces the crew's ordinary hull impact damage by 75% after flat armor (take 25%). No flat cap: very fast collisions remain a health trade-off.
- Need for Speed scales the outgoing raw ram impact by `1 + 0.30 × max(1, crew speed / 3.5)`, using actual crew speed immediately before the impact stops the hulls and the unmodified starting maximum (3.5 units/s) as the reference. Apply the enemy's flat armor after this multiplier. A normal-speed ram gets +30%; a single Juice stack at full speed gets +75%; two stacks +120%; three stacks +165%. Speed upgrades also increase the possible bonus. No bonus if a collision would not ordinarily deal impact damage.
- The two cards combine with each other, armor, normal speed upgrades, and Juice. Preserve collision detection, separation, contact debounce, and ordinary death handling. Supply cargo and boss goals still drop as usual. Add a static Helm — ramming fixture with both perks, Juice, spaced mines and stationary enemy hulls to test the interaction.

### Carpenter (future, not implemented)

| Card | Effect | Repeatable |
|---|---|---|
| Caulked seams | +0.2 HP/s passive regeneration | Yes |
| Shock bracing | Reduce terrain/hull impact damage by 15% | Yes |

Carpenter is deferred and is replaced in the five-seat roster by Harpooner; no Carpenter draft until its mechanics are implemented. Homing and further build-changing trade-offs are future card ideas.

For initial repeatable percentage cards, multiply the existing stat by the stated factor each time; additive flat bonuses accumulate. Keep tuning limits/caps open (especially armor and cooldown). The shared durability cards are recorded in the selecting role’s history; their effects apply to the crew ship, not to individual gunners or enemies. Ownership can be revisited when Carpenter is implemented.

## Difficulty and playtesting

- Keep an unupgraded baseline separate from progression balance. Current automated Chase runs engage at least three waves on the fast route, but bot-controlled gunners can clear waves without hull damage. Measure waves engaged, ships destroyed, sustained damage, player hull remaining, clear time, optional pickup count and weapon/role choices for a fixed test route and seeded draft. Also test human gunners; automated leads do not approximate human accuracy.
- Escalate to three pursuers on the third wave (44s after the 30% shortening of Chase/Minefield). Prefer a single isolated change before editing obstacle layout, damage and hull HP together. pickups in riskier parts of the corridor will naturally add difficulty and reward tradeoffs. Keep difficulty settings configurable.
- Do not enforce a specific percentage of hull damage in a deterministic ideal route; measure pressure and survival. Upgrades can make later rounds easier, so test unupgraded and upgraded runs separately. Encounter-to-encounter difficulty scaling remains open.

## Open decisions for later

- Define disconnected human draft timeout if needed.
- Later: rarity/weighting, currency/shop, card caps, repair minigame cards, more roles, encounter generation, meta progression.

## Acceptance checks

- Completing with zero, one and several collected pickups grants respectively one, two and the corresponding number of additional drafts according to the selected allocation rule. No credit on failure, no duplicate pickup credit, no repeated credit on reconnect.
- Three eligible distinct options per roll; reject another role's choices, unoffered cards, stale/duplicate selections and reroll-by-refresh. Select one card per roll; only start the next encounter when the draft phase resolves. Test deterministic seeded draws.
- Verify shared durability cards can be drawn and selected by both role decks, including bots; bonuses stack across seats, apply only to subsequent encounters, reduce real incoming damage, and reset with a fresh voyage.
- Verify each card's numerical effect in the next encounter, persistence on weapon swaps, periodic burn timing/pause/death, role-specific weapon authority and UI, new encounter reset, and run reset removing upgrades.
- Verify solo and hosted flows share rules, bot selections are legal, and developer draft fixture is isolated from production rooms. Check phone-width cards, explicit roll count, and shared progress summary.
