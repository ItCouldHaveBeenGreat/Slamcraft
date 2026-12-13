import assert from 'node:assert/strict';
import test from 'node:test';
import { bodyIncome, BoostEconomy, launchCost, minStrength, rankBoost, soloStartingBoost } from '../solar/boost.mjs';
import { botPlayer, createBot, pickBotHome } from '../solar/playtest-bot.mjs';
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

test('the bot chooses a vacant non-Earth planet or cannot spawn', () => {
  const owners = new Map([['earth', pilot.id], ['mars', pilot.id]]);
  assert.equal(pickBotHome(owners), 'venus');
  for (const body of ['venus', 'mercury', 'jupiter', 'saturn', 'uranus', 'neptune']) owners.set(body, pilot.id);
  assert.equal(pickBotHome(owners), undefined);
});

test('the solo player starts ten Boost ahead of the bot', () => {
  const economy = new BoostEconomy();
  economy.join(pilot, soloStartingBoost);
  economy.join(botPlayer);
  assert.equal(economy.balance(pilot.id) - economy.balance(botPlayer.id), 10);
});

test('the playtest bot buys a shot from its starting planet and claims another body', () => {
  const simulation = new SolarSimulation();
  const economy = new BoostEconomy();
  economy.join(pilot);
  economy.capture('earth', pilot.id);
  const player = { ...botPlayer, launchSite: { bodyId: 'mars' } };
  economy.join(player);
  economy.capture(player.launchSite.bodyId, player.id);
  const authority = roomAuthority(simulation, economy);
  const bot = createBot(simulation, economy, player, (actor, input) => authority.receive(actor, input));
  const tickSeconds = simulation.settings.tickDays * 86400 / simulation.settings.simulationRate;
  let launched = false;
  let captured = false;
  for (let tick = 0; tick < 600 && !captured; tick++) {
    bot(tick * tickSeconds * 1000);
    for (const shot of simulation.shots) {
      assert.equal(shot.source, 'mars');
      launched = true;
    }
    economy.accrue(tickSeconds);
    for (const impact of simulation.step()) {
      if (impact.type === 'impact') captured ||= !!economy.capture(impact.body.id, impact.ownerId);
    }
  }
  assert.ok(launched);
  assert.ok(captured);
});
