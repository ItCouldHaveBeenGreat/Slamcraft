# Sailing Battle encounter (design foundation)

## Objective and flow

- Battle is a new encounter type alongside Chase. Begin with one required boss enemy to defeat; there is no active destination circle or navigation victory condition before the boss dies.
- When that particular enemy reaches zero HP, authoritatively create a clearly marked destination circle centered on its actual destruction location. Do not spawn it at the initial boss position or at the crew position. Switch the objective indicator from defeating the boss to sailing to the circle.
- Defeating the boss alone does not win. The crew must enter the new circle alive, using the existing Chase arrival semantics. If already inside the new circle, an alive crew can meet the arrival condition on the next simulation tick. Crew sinking takes priority over victory, including simultaneous boss/crew destruction. The encounter ends only when the alive arrival succeeds or the crew sinks, then follows the normal reward/upgrade flow when implemented.
- Keep authoritative simulation, role controls, weapons, fog, and display architecture shared with Chase. Battle arena layout, ancillary hazards, time target and optional rewards remain open; start with one boss without additional required enemies.

## Initial boss concept

- A deliberately oversized wooden Age of Sail ship, visibly bigger than the crew vessel, with substantially more HP and low movement speed. Use the ordinary hull, armor, collision, movement, damage, visibility, and health bar systems where applicable. Exact size, health, armor, speed, movement behavior and possible attack phases are open.
- First attack is a salvo of five straight surface-travel cannon projectiles. Shoot them sequentially in rapid succession (one, two, three, four, five), not simultaneously or in a spread, and not as ballistic mortar shells. Start with a common firing bearing locked at the beginning of each salvo, producing a line of incoming projectiles that the crew can dodge. After the fifth shot, wait for a longer cooldown before the next salvo.
- Salvo spacing, cooldown, shot damage, speed, range, aiming/telegraph behavior, firing distance and boss movement pattern are balance decisions for a later implementation spec. Reuse ordinary enemy cannon projectile collision, armor and friendly-fire rules; do not introduce new damage types. Stop scheduling future salvo shots when the boss is destroyed; existing projectiles continue until encounter resolution.
- Provide a developer Battle fixture when implementing the encounter. Verify the ordered five-shot sequence, cadence, straight trajectories, cooldown, death canceling future shots, objective transition, dynamically placed goal, survival priority and local/hosted authority. No implementation is committed by this foundation.
