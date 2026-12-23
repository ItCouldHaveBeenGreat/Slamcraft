import { affordableStrength } from './boost.mjs?v=boost1';
import { launchState } from './simulation.mjs?v=durability1';

export const botPlayer = Object.freeze({ id: 'playtest-bot', name: 'Bot', color: '#ffac74' });

export function pickBotHome(owners) {
  return ['mars', 'venus', 'mercury', 'jupiter', 'saturn', 'uranus', 'neptune']
    .find(body => !owners.has(body));
}

export function createBot(simulation, economy, player, sendInput) {
  let id = 0;
  const origin = launchState(player.launchSite, simulation.states).position;
  const earth = launchState(simulation.player.launchSites[0], simulation.states).position;
  let heading = Math.atan2(earth.y - origin.y, earth.x - origin.x);
  let nextAttempt = 0;
  const pending = new Map();

  return function tryShot(now) {
    if (now < nextAttempt) return;
    nextAttempt = now + 55;
    const strength = affordableStrength(economy.balance(player.id));
    // Weak launches rarely leave the starting planet's gravity well.
    if (strength < .3) return;
    for (const shotId of pending.keys()) {
      if (!simulation.shots.some(shot => shot.id === shotId)) pending.delete(shotId);
    }
    const snapshot = launchState(player.launchSite, simulation.states);
    const direction = { x: Math.cos(heading), y: Math.sin(heading) };
    heading = (heading + 2.39996323) % (2 * Math.PI);
    const target = simulation.preview(snapshot, direction, strength, 420).event?.body?.id;
    if (!target || target === 'sun' || economy.owners.get(target) === player.id ||
        [...pending.values()].includes(target)) return;
    const aim = sendInput(player, { type: 'aim', id: ++id });
    if (!aim) return;
    const launch = sendInput(player, { type: 'launch', id, direction, strength });
    if (launch?.type === 'launched') {
      pending.set(launch.shot.id, target);
      nextAttempt = now + 3000;
    }
  };
}
