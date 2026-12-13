export const startingBoost = 40;
export const soloStartingBoost = startingBoost + 10;
export const minStrength = .04;
export const minCost = 10;
export const maxCost = 20;

export const bodyIncome = id => id === 'sun' ? 0 : 1;

export function launchCost(strength) {
  const fraction = (Math.min(1, Math.max(minStrength, strength)) - minStrength) / (1 - minStrength);
  return Math.ceil(minCost + (maxCost - minCost) * fraction - 1e-9);
}

export function affordableStrength(balance) {
  const fraction = (Math.min(maxCost, Math.floor(balance + 1e-9)) - minCost) / (maxCost - minCost);
  return fraction < 0 ? 0 : minStrength + fraction * (1 - minStrength);
}

export function rankBoost(snapshot) {
  const income = new Map();
  for (const [body, owner] of Object.entries(snapshot?.owners ?? {})) {
    income.set(owner.id, (income.get(owner.id) ?? 0) + bodyIncome(body));
  }
  return (snapshot?.players ?? []).map(player => ({
    ...player, boost: snapshot.balances[player.id], income: income.get(player.id) ?? 0,
  })).sort((a, b) => b.boost - a.boost || b.income - a.income || a.name.localeCompare(b.name));
}

export class BoostEconomy {
  constructor() {
    this.wallets = new Map();
    this.owners = new Map();
  }

  join(player, boost = startingBoost) {
    if (!this.wallets.has(player.id)) this.wallets.set(player.id, { player, boost });
  }

  remove(id) {
    this.wallets.delete(id);
    for (const [body, owner] of this.owners) if (owner === id) this.owners.delete(body);
  }

  retain(players) {
    const ids = new Set(players.map(player => player.id));
    for (const id of this.wallets.keys()) if (!ids.has(id)) this.remove(id);
    for (const player of players) this.join(player);
  }

  balance(id) {
    return this.wallets.get(id)?.boost ?? 0;
  }

  spend(id, strength) {
    const wallet = this.wallets.get(id);
    const cost = launchCost(strength);
    if (!wallet || wallet.boost + 1e-9 < cost) return false;
    wallet.boost = Math.max(0, wallet.boost - cost);
    return true;
  }

  capture(body, id) {
    const wallet = this.wallets.get(id);
    if (!wallet || !bodyIncome(body) || this.owners.get(body) === id) return null;
    this.owners.set(body, id);
    return wallet.player;
  }

  accrue(realSeconds) {
    for (const [body, id] of this.owners) {
      this.wallets.get(id).boost += bodyIncome(body) * realSeconds;
    }
  }

  snapshot() {
    return {
      players: [...this.wallets.values()].map(({ player }) => player),
      balances: Object.fromEntries([...this.wallets].map(([id, { boost }]) => [id, boost])),
      owners: Object.fromEntries([...this.owners].map(([body, id]) => [body, this.wallets.get(id).player])),
    };
  }
}
