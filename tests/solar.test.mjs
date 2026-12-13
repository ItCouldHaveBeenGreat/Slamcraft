import assert from 'node:assert/strict';
import test from 'node:test';
import { bodies } from '../solar/orbits.mjs';
import { defaults, launchState, SolarSimulation } from '../solar/simulation.mjs';

const earthIndex = bodies.findIndex(body => body.id === 'earth');
const earthShot = sim => launchState(sim.player.launchSites[0], sim.states);
const positiveX = { x: 1, y: 0 };

test('Earth takes about two simulated years to complete one orbit', () => {
  const period = 2 * Math.PI / bodies[earthIndex].meanMotion;
  assert.ok(Math.abs(period - 730.5) < .1);
});

test('a launch uses the position and velocity captured at press time', () => {
  const simulation = new SolarSimulation();
  const snapshot = earthShot(simulation);
  for (let i = 0; i < 30; i++) simulation.step();
  assert.notDeepEqual(snapshot.position, simulation.states[earthIndex].position);
  const shot = simulation.launch(snapshot, positiveX, .5);
  assert.deepEqual(shot.position, snapshot.position);
  assert.deepEqual(shot.velocity, {
    x: snapshot.velocity.x + defaults.maxLaunchSpeed / 2,
    y: snapshot.velocity.y,
  });
});

test('preview matches the subsequent flight even after holding a launch', () => {
  const simulation = new SolarSimulation();
  const snapshot = earthShot(simulation);
  const atPress = simulation.preview(snapshot, positiveX, 1);
  for (let i = 0; i < 30; i++) simulation.step();
  const preview = simulation.preview(snapshot, positiveX, 1);
  assert.notDeepEqual(atPress.points, preview.points);
  assert.equal(preview.points.length, 201);
  assert.equal(simulation.shots.length, 0);
  simulation.launch(snapshot, positiveX, 1);
  for (const point of preview.points.slice(1)) {
    assert.deepEqual(simulation.step(), []);
    assert.deepEqual(simulation.shots[0].position, point);
  }
});

test('a maximum-power J2000 shot from Earth reaches Mars within 10 seconds', () => {
  const simulation = new SolarSimulation();
  const heading = -20.55 * Math.PI / 180;
  simulation.launch(earthShot(simulation), { x: Math.cos(heading), y: Math.sin(heading) }, 1);
  const deadline = 10 * defaults.simulationRate / 86400;
  let event;
  while (!event && simulation.day < deadline) [event] = simulation.step();
  assert.equal(event?.type, 'impact');
  assert.equal(event?.body.id, 'mars');
  assert.ok(event.day <= deadline);
  assert.equal(simulation.shots.length, 0);
});

test('nearby planetary gravity changes the velocity of a probe passing Jupiter', () => {
  const simulation = new SolarSimulation();
  const jupiter = simulation.states[bodies.findIndex(body => body.id === 'jupiter')];
  const shot = simulation.launch({
    bodyId: 'earth',
    position: { x: jupiter.position.x + .07, y: jupiter.position.y - .045 },
    velocity: { x: 0, y: .13 },
  }, positiveX, 0);
  assert.deepEqual(simulation.step(), []);
  // At this distance the Sun alone cannot produce this impulse in one tick.
  const solarImpulseBound = 4 * bodies[0].mu / (Math.hypot(jupiter.position.x, jupiter.position.y) - .2) ** 2 * defaults.tickDays;
  assert.ok(shot.velocity.x < -2 * solarImpulseBound);
});

test('a larger configured projectile makes a wider collision and cannot tunnel', () => {
  function crossing(projectileRadius) {
    const simulation = new SolarSimulation({ projectileRadius });
    const mars = simulation.states[bodies.findIndex(body => body.id === 'mars')].position;
    simulation.launch({
      bodyId: 'earth',
      position: { x: mars.x - .15, y: mars.y + .035 },
      velocity: { x: 4, y: 0 },
    }, positiveX, 0);
    return simulation.step();
  }
  assert.deepEqual(crossing(.001), []);
  assert.equal(crossing(.02)[0]?.body.id, 'mars');
});

test('lifetime expiry removes only the affected probe at the configured instant', () => {
  const simulation = new SolarSimulation({ lifetimeDays: .4 });
  const early = simulation.launch(earthShot(simulation), positiveX, 1);
  simulation.step();
  const late = simulation.launch(earthShot(simulation), positiveX, 1);
  simulation.step();
  simulation.step();
  assert.equal(simulation.shots.length, 2);
  const [event] = simulation.step();
  assert.equal(event?.type, 'expiry');
  assert.equal(event?.day, .4);
  assert.equal(event?.shotId, early.id);
  assert.deepEqual(simulation.shots.map(shot => shot.id), [late.id]);
});

test('a fast probe crossing the visible solar disk collides with the Sun', () => {
  const simulation = new SolarSimulation();
  const sun = bodies[0];
  simulation.launch({
    bodyId: 'earth',
    position: { x: -.2, y: sun.hitRadius * .8 },
    velocity: { x: 4, y: 0 },
  }, positiveX, 0);
  const [event] = simulation.step();
  assert.equal(event?.body.id, 'sun');
  assert.ok(Math.abs(Math.hypot(event.position.x, event.position.y)
    - sun.hitRadius - defaults.projectileRadius) < 1e-9);
});
