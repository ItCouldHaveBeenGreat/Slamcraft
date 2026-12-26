# Sailing voyage transitions and captain's log

## Flow

- A normal run uses an explicit ordered list of two hand-authored encounters: Chase followed by Battle. Preserve the existing Battle-start lobby option as the explicit reverse itinerary (Battle, then Chase) for testing. No procedural encounter selection or generation. Clear both encounters alive to win the voyage. Add future encounters by editing the itinerary, not by alternating indefinitely. Sinking ends the voyage immediately. No upgrade draft after the final encounter or a defeat; upgrades are only useful between encounters. Encounter maps, rewards, roles and difficulty otherwise remain unchanged.
- Use the existing five-second readiness countdown as a synchronized encounter title card. Show round/total, encounter name, short objective (Chase: reach the destination alive; Battle: defeat the boss, then reach its wreck), and a large countdown. A human can cancel readiness during the first countdown. The next-encounter countdown uses the same title card after all drafts are completed. No game simulation or inputs during either countdown.
- After each nonfinal success, freeze the simulation and show a captain's log/debrief for eight wall-clock seconds before opening the role-specific upgrade draft. Show the earned roll breakdown and a synchronized countdown to upgrades. The report remains available as a compact summary during the draft. After final success, show the persistent celebratory **Voyage complete / You win!** screen with run totals instead of drafting. Defeat has its own persistent **Ship lost** report with run totals. Both offer return to the Sailing menu; no rematch or meta progression yet.
- The room authority owns phase, deadlines and frozen statistics, including for solo; all devices observe the same transitions. A reconnect receives the current phase and report, not a restarted timer. Waiting for a human draft remains unchanged; no encounter advances without a connected human helm. Ignore gameplay inputs outside playing. Do not count intermissions or pauses toward gameplay time.
- Existing isolated weapon and helm dev scenarios retain their immediate starts and single-encounter behavior. Existing draft fixtures retain immediate access to draft. Add a **Voyage transitions** developer fixture with two immediate-success encounters and a short configurable countdown/debrief so the player can preview the introduction, results, draft and final victory quickly.

## Statistics

Authoritative per-encounter counters reset each new encounter, then freeze exactly once at terminal outcome. Aggregate all completed reports (including a failed encounter) for the run-end screen. Show total crew statistics and per-gunner shot results (humans and active bots, named by role/name), not just the local player's actions.

- Elapsed simulation time, distance sailed (sum of actual displacement after collision resolution), hull HP remaining/max, treasure collected.
- Shots launched: successful crew weapon launches, not aim/blocked cooldown commands. A mortar, guided torpedo or rapid-fire projectile counts once. A hit is a resolved shot that inflicts positive enemy damage or detonates a mine, counted once regardless of splash targets; a miss is a resolved shot with neither. A shot still in flight at encounter end is separately reported as unresolved, never a miss. Accuracy = hits / resolved shots; show a dash when none resolved. Burn ticks and secondary chains never create extra shot hits.
- Hull hits taken: count distinct positive hull damage events after armor (enemy projectiles, explosions, and terrain/ship collisions), plus actual HP lost, capped by remaining hull HP. Non-damaging contact or overkill does not inflate counts.
- Enemy ships sunk, towers destroyed, mines detonated (all causes, including friendly fire and collisions). Count each removed entity once. Treasure is actual collected tokens, not seen tokens.

Use nautical colors, large titles, subtle decorative waves, and short accessible transitions (respect reduced motion). Shared display can show the full report, phones use a stacked layout with readable metrics and gunner rows. Final victory screen emphasizes winning, rounds cleared, total sailed time, treasure, damage, shot results and upgrade history. No new music or art assets required.

## Verification

- First and subsequent title cards show correct round/objective, countdown remains authoritative, initial ready cancellation works, no motion or shooting during intermissions.
- Verify direct, splash, mine, miss, torpedo expiry, interrupted shots, cooldown rejection, armor and hull damage, exact-once destruction, zero-shot accuracy, reset and aggregated reports.
- Verify intermediate debrief freezes gameplay and is followed by the same private draft; final win and defeat never open a draft. Test both starting encounter choices and explicit itineraries, reconnect, no repeat aggregation, pause timing, and developer fixture.
- Check phone/TV layout and existing combat, solo, hosted and upgrade regression tests.
