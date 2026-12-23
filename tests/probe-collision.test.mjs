import assert from 'node:assert/strict';
import test from 'node:test';
import { SolarSimulation } from '../solar/simulation.mjs';

function launch(simulation, x, y, speed) {
  return simulation.launch({
    bodyId: 'earth', position: { x, y }, velocity: { x: speed, y: 0 },
  }, { x: 1, y: 0 }, 0);
}

test('fast probes crossing between ticks destroy one another at equal durability', () => {
  const sim = new SolarSimulation();
  const a = launch(sim, -.1, .8, 3);
  const b = launch(sim, .1, .8, -3);
  assert.equal(a.durability, 100);
  const events = sim.step();
  assert.deepEqual(events.map(event => [event.type, event.shotId]),
    [['destruction', a.id], ['destruction', b.id]]);
  assert.deepEqual(sim.shots, []);
  assert.ok(Math.abs(events[0].position.x) < .003);
});

test('a tougher probe continues with the difference in durability', () => {
  const sim = new SolarSimulation({ projectileDurability: 150 });
  const a = launch(sim, -.1, .8, 3);
  const b = launch(sim, .1, .8, -3);
  b.durability = 70;
  assert.deepEqual(sim.step().map(event => event.shotId), [b.id]);
  assert.deepEqual(sim.shots, [a]);
  assert.equal(a.durability, 80);
  assert.ok(a.position.x > .1);
});

test('earlier probe collisions prevent later impacts on celestial bodies', () => {
  const sim = new SolarSimulation();
  launch(sim, -.2, 0, 3);
  launch(sim, -.14, 0, -1);
  assert.deepEqual(sim.step().map(event => event.type), ['destruction', 'destruction']);
});

test('probes can depart from the same launch point and zero durability detonates', () => {
  const sim = new SolarSimulation();
  const a = launch(sim, 2, 1, 1);
  const b = launch(sim, 2, 1, -1);
  assert.deepEqual(sim.step(), []);
  b.durability = 0;
  assert.deepEqual(sim.step().map(event => [event.type, event.shotId]), [['destruction', b.id]]);
  assert.deepEqual(sim.shots, [a]);
});
