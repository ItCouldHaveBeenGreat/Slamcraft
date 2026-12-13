# Boost, ownership, and solo bot

Boost is a player resource in solo play and shared rooms. Each room player and the solo bot starts with 40 Boost. The solo human starts with 50 Boost, including an upfront 10 Boost head start equivalent to 10 seconds of Earth's income. Solo starts with Earth held by the player. Shared rooms start with all bodies unclaimed so no player begins with a passive income advantage. Ownership does not change who can use Earth's launch site.

## Boost and ownership

- A body pays its current owner 1 Boost per real second of active play. Earn nothing from unclaimed bodies. Each named planet, dwarf planet, and large asteroid on the map is holdable. The Sun pays 0, cannot be held, and gives no reward for an impact.
- A successful launch spends Boost. The cost rises linearly from 10 for the weakest shot to 20 at full pull, rounded up to a whole Boost. A player with insufficient funds cannot launch. Cancelled and expired aims cost nothing.
- When a probe crashes, ownership of a holdable body transfers to the probe's owner immediately. One player holds a body at a time. Hitting a body you already hold keeps it. An expired probe gives no reward.
- Show personal Boost and income in the top-left resources panel. Show every player's Boost and income in the top-right leaderboard, sorted by Boost balance, then income. Use a rocket icon for Boost. Show the cost while aiming and the income value next to each body. Use the owner's color to mark claimed bodies.
- The room host decides costs, incomes, and captures and sends the results in world snapshots. A player keeps their holdings while their room seat is reserved for reconnection. When they lose the seat, their bodies become unclaimed.

## Solo playtest bot

Enable the bot by default in solo play. The player can remove or re-add it. The bot starts with 40 Boost and claims an unoccupied planet other than Earth, preferring Mars. It launches from its starting planet and pays the same prices as the human. If no eligible planet is unclaimed, the bot cannot start. Periodically try candidate shots with the existing gravity predictor. Fire when a candidate predicts a hit on a body the bot does not hold. Avoid aiming several in-flight shots at the same body. Give the bot a distinct color. Removing the bot releases its holdings.

## Checks

Verify the launch prices at the minimum and maximum, that unaffordable and cancelled shots leave balances unchanged, that capture moves ongoing income to the new owner, and that an impact on the Sun does not change ownership. Check that the bot can spend Boost and capture a body during normal solo play. Verify balances and holdings agree between participants in a shared room.
