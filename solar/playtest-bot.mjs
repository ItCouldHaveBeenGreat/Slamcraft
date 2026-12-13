import { affordableStrength } from './boost.mjs?v=boost1';
import { launchState } from './simulation.mjs?v=boost1';

export const botPlayer = Object.freeze({ id: 'playtest-bot', name: 'Bot', color: '#ffac74' });

export function createBot(simulation, economy, sendInput) {
  let id = 0;
  let heading = -14.65 * Math.PI / 180;
  let nextAttempt = 0;
  const pending = new Map();

  return function tryShot(now) {
    if (now < nextAttempt) return;
    nextAttempt = now + 55;
    const strength = affordableStrength(economy.balance(botPlayer.id));
    // Weak launches rarely leave Earth's gravity well.
    if (strength < .3) return;
    for (const shotId of pending.keys()) {
      if (!simulation.shots.some(shot => shot.id === shotId)) pending.delete(shotId);
    }
    const snapshot = launchState(simulation.player.launchSites[0], simulation.states);
    const direction = { x: Math.cos(heading), y: Math.sin(heading) };
    heading = (heading + 2.39996323) % (2 * Math.PI);
    const target = simulation.preview(snapshot, direction, strength, 420).event?.body?.id;
    if (!target || target === 'sun' || economy.owners.get(target) === botPlayer.id ||
        [...pending.values()].includes(target)) return;
    const aim = sendInput(botPlayer, { type: 'aim', id: ++id });
    if (!aim) return;
    const launch = sendInput(botPlayer, { type: 'launch', id, direction, strength });
    if (launch?.type === 'launched') {
      pending.set(launch.shot.id, target);
      nextAttempt = now + 3000;
    }
  };
}
