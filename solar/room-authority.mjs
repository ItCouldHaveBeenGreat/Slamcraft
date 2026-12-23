import { launchState } from './simulation.mjs?v=durability1';
import { launchCost, minStrength } from './boost.mjs?v=boost1';

export function roomAuthority(simulation, economy, now = () => performance.now()) {
  const active = new Map();
  const seen = new Map();
  return {
    forget(id) {
      active.delete(id);
      seen.delete(id);
    },
    receive(player, message) {
      if (!message || !Number.isSafeInteger(message.id) || message.id < 1) return null;
      if (message.type === 'aim') {
        if (message.id <= (seen.get(player.id) ?? 0)) return null;
        seen.set(player.id, message.id);
        const snapshot = launchState(player.launchSite ?? simulation.player.launchSites[0], simulation.states);
        active.set(player.id, { id: message.id, snapshot,
          expires: now() + simulation.settings.aimSeconds * 1000 });
        return { type: 'aim-accepted', id: message.id, snapshot };
      }
      const aim = active.get(player.id);
      if (message.type !== 'launch' || aim?.id !== message.id) return null;
      active.delete(player.id);
      if (now() >= aim.expires) return null;
      const { direction, strength } = message;
      if (!Number.isFinite(strength) || strength < minStrength || strength > 1 ||
          !Number.isFinite(direction?.x) || !Number.isFinite(direction?.y) ||
          Math.abs(Math.hypot(direction.x, direction.y) - 1) > .001) return null;
      if (!economy.spend(player.id, strength)) {
        return { type: 'launch-denied', cost: launchCost(strength) };
      }
      const shot = simulation.launch(aim.snapshot, direction, strength);
      shot.owner = { id: player.id, name: player.name, color: player.color };
      return { type: 'launched', shot };
    },
  };
}
