import assert from 'node:assert/strict';
import test from 'node:test';
import { bodyIncome, BoostEconomy, launchCost, minStrength, rankBoost } from '../solar/boost.mjs';
import { botPlayer, createBot } from '../solar/playtest-bot.mjs';
import { roomAuthority } from '../solar/room-authority.mjs';
import { SolarSimulation } from '../solar/simulation.mjs';

const pilot = { id: 'human', name: 'Human', color: '#7fe9e1' };

test('accepted launch strength determines the price and insufficient Boost prevents launch', () => {
  assert.equal(launchCost(minStrength), 10);
  assert.equal(launchCost(.52), 15);
  assert.equal(launchCost(1), 20);
  const economy = new BoostEconomy();
  const simulation = new SolarSimulation();
  economy.join(pilot);
  const authority = roomAuthority(simulation, economy);
  for (let id = 1; id <= 3; id++) {
    authority.receive(pilot, { type: 'aim', id });
    assert.equal(economy.balance(pilot.id), Math.max(0, 60 - 20 * id));
    const launch = authority.receive(pilot, { type: 'launch', id, direction: { x: 1, y: 0 }, strength: 1 });
    assert.equal(launch.type, id < 3 ? 'launched' : 'launch-denied');
  }
  assert.equal(economy.balance(pilot.id), 0);
  assert.equal(simulation.shots.length, 2);
});

test('capture moves all future income to the new owner and the Sun is excluded', () => {
  const economy = new BoostEconomy();
  economy.retain([pilot, botPlayer]);
  assert.equal(bodyIncome('sun'), 0);
  assert.equal(economy.capture('sun', pilot.id), null);
  assert.equal(economy.capture('earth', pilot.id), pilot);
  economy.accrue(2);
  assert.equal(economy.balance(pilot.id), 42);
  assert.equal(economy.capture('earth', botPlayer.id), botPlayer);
  assert.equal(economy.capture('earth', botPlayer.id), null);
  economy.accrue(3);
  assert.equal(economy.balance(botPlayer.id), 43);
  assert.equal(economy.balance(pilot.id), 42);
  assert.equal(economy.snapshot().owners.earth.id, botPlayer.id);
  economy.retain([pilot]);
  assert.equal(economy.snapshot().owners.earth, undefined);
  assert.equal(economy.capture('earth', botPlayer.id), null);
});

test('the leaderboard ranks balances and shows current income even before it accrues', () => {
  const economy = new BoostEconomy();
  economy.retain([pilot, botPlayer]);
  economy.capture('earth', pilot.id);
  economy.capture('mars', pilot.id);
  economy.spend(pilot.id, 1);
  assert.deepEqual(rankBoost(economy.snapshot()).map(({ id, boost, income }) => ({ id, boost, income })), [
    { id: botPlayer.id, boost: 40, income: 0 },
    { id: pilot.id, boost: 20, income: 2 },
  ]);
  economy.capture('earth', botPlayer.id);
  assert.deepEqual(rankBoost(economy.snapshot()).map(({ income }) => income), [1, 1]);
});

test('the playtest bot buys a shot and claims a holdable body', () => {
  const simulation = new SolarSimulation();
  const economy = new BoostEconomy();
  economy.join(botPlayer);
  const authority = roomAuthority(simulation, economy);
  const bot = createBot(simulation, economy, (player, input) => authority.receive(player, input));
  const tickSeconds = simulation.settings.tickDays * 86400 / simulation.settings.simulationRate;
  for (let tick = 0; tick < 400 && !economy.owners.size; tick++) {
    bot(tick * tickSeconds * 1000);
    economy.accrue(tickSeconds);
    for (const impact of simulation.step()) {
      if (impact.type === 'impact') economy.capture(impact.body.id, impact.ownerId);
    }
  }
  assert.equal(economy.owners.get('mars'), botPlayer.id);
  assert.ok(economy.balance(botPlayer.id) < 40);
});
