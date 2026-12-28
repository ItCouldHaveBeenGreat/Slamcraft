# Sailing local play and developer scenarios

## Standard single-player

- On both GitHub Pages and the hosted edition, Sailing offers Single player. Host multiplayer is available only when hosted; Developer mode is available only on the static GitHub Pages edition. Standard single-player has no encounter selector. Old solo encounter fragments open the standard voyage; individual encounter starts are developer/test fixtures only. Local play does not require an account, room invite, HTTP room API, WebSocket, or another device. Hosted site access still applies when using that edition.
- Single player opens a local crew lobby with one human helmsperson and the normal unoccupied bot seats. Ready starts the usual five-second countdown and the fixed voyage sequence Chase → Minefield → Battle, starting with Chase. Human role is fixed to helm during normal solo play; gunner bots defend the ship and the Harpooner bot retrieves reachable loot and attacks enemies.
- The shared display and the existing role controller are visible together on one screen: side by side on wide screens and stacked on phones. The helm gesture, world view, health, goal, timing and result use the same controls and state as hosted multiplayer.
- Use an in-browser mock server/transport that accepts the same intentions and broadcasts the same authoritative snapshots, using the same pure game model and command/room logic as the Node service. Keep the production server authoritative for hosted multiplayer. Local sessions are private to the page, ephemeral, and cannot join or influence hosted rooms. Refresh starts a fresh local session. Returning to the Sailing menu ends it.
- Serve browser-safe modules through repository-relative paths, including on project-subpath static GitHub Pages. Use the same pinned Three.js version as the hosted game; static play may load it from the existing CDN pattern (internet is needed to initially load the page and library). Do not expose server-only dependencies/credentials to the browser.

## Developer mode

- Developer mode provides a separate scenario picker for repeatable, fixed, role-specific mechanic tests without playing through the normal lobby or progression. Scenarios are local only, available from the static edition; the hosted edition does not expose the picker or start a scenario from a URL fragment. They are never a production multiplayer command or server feature.
- First scenario: **Gunner — stationary ship**. Start immediately with a single human gunner, a stationary north-facing ship in open water, full hull health, no enemies, no encounter destination or time limit. A neutral helm fixture supplies the stationary helm in this isolated test only; the standard human-helm rule is unchanged. No upgrades or rewards.
- Use the real gunner UI with the real fixed-north aim circle, rotating outline, read-only angle and power and pullback/release. Display the shared 3D ship view simultaneously, including colored live tracer and moving mortar shells. The normal mortar charge, firing rate, range, landing and splash rules apply. No sliders.
- Second scenario: **Gunner — sea mines**, with fixed mine targets and normal blast damage as specified in [sea mines](ship-game-mines.md).
- Third scenario: **Gunner — explosive attacker**, with a moving enemy, real mortar damage and ram damage under [explosive attacker rules](ship-game-explosive-ships.md).
- The explosive attacker scenario spawns a fresh attacker every 20 simulation seconds.
- Fourth scenario: **Gunner — cannon attacker**, with stationary crew and an approaching cannon ship; a companion **Helm — cannon attacker** allows steering to dodge shots. Both use the real simulation and no destination or time limit. See [cannon attackers](ship-game-cannon-ships.md).
- Fifth scenario: **Helm — chasers**, with a clear corridor and a first two-ship wave delayed by five seconds for quick testing, recurring every 20 seconds and escalating to three at 45 seconds, gunner bots disabled. Sixth scenario: **Helm — gunner bots**, with nearby enemies in clear water and all three gunner bots active. Existing isolated scenarios keep bots disabled, even in unoccupied seats.
- Additional isolated gunner scenarios: **Guided torpedo**, **Rapid-fire gun**, **Mortar**, and **Island tower** (mortar against a firing tower). Use the real weapon-specific controller and authoritative simulation. Gunner bots remain off in these tests.
- **Helm — Battle** starts the normal Battle arena immediately with the human helm and three mortar bots and a Harpooner bot. See [Battle](ship-game-battle.md).
- **Harpooner — retrieval** exposes upgrade, gold and repair pickups and a stationary enemy on a damaged crew ship; **Harpooner — Mark II** equips its guided upgrade. **Gunner — armored enclosure** provides a mortar and a Harpooner bot to collect the reward through a gunner-created breach. See [Harpooner](ship-game-harpooner.md).
- **Gunner — Mine Layer** uses the actual upgraded mortar with open placement water and stationary targets. See [Mine Layer](ship-game-mine-mortar.md).
- Offer Reset scenario (same starting state, clears projectiles, aim and cooldown) and return to the Sailing menu. Keep the picker extensible with additional scenarios and roles; exact future fixture controls are open.

## Acceptance checks

- Start solo on a static subpath with no API/WebSocket service. Ready, wait for countdown, steer, brake, collide and observe server-model snapshots in the shared view. Verify other role commands cannot control the ship.
- Start the gunner scenario without a lobby; drag in multiple directions, verify world angle and charge, preview, release and projectile motion; verify cancellation/cooldown and the ship remains stationary. Reset the scenario and confirm fresh state. Verify the same role controller markup is used, not a second mock UI.
- Ensure start controls stay disabled until their module initializes, and a load failure displays a visible recovery message rather than inert buttons. Verify the normal Single player button opens the Chase lobby.
- Verify desktop and narrow phone layouts, and that neither local mode can affect a hosted room. Re-run hosted multiplayer, site access and existing tests.

- **Helm — ramming** equips Hard Headed, Need for Speed and The Juice is Loose in a static open-water scenario with spaced mines and stationary targets.
