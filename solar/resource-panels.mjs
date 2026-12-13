import { rankBoost } from './boost.mjs?v=resources1';

const rate = value => '+' + value + '/s';

export function resourcePanels() {
  const balance = document.getElementById('boost-balance');
  const income = document.getElementById('boost-income');
  const leaderboard = document.getElementById('leaderboard-players');
  let previous = '';

  return function update(snapshot, walletId) {
    const ranked = rankBoost(snapshot);
    const personal = ranked.find(player => player.id === walletId);
    balance.textContent = personal?.boost.toFixed(1) ?? '—';
    income.textContent = personal ? rate(personal.income) : '—';

    const rows = ranked.map(player => [
      player.id === walletId ? 'You' : player.name,
      player.name, player.color, player.boost.toFixed(1), rate(player.income),
    ]);
    const signature = JSON.stringify(rows);
    if (signature === previous) return;
    previous = signature;
    leaderboard.replaceChildren(...rows.map(([label, name, color, boost, earned]) => {
      const row = document.createElement('tr');
      const player = row.insertCell();
      const group = document.createElement('span');
      group.className = 'leaderboard-player';
      const chip = document.createElement('span');
      chip.className = 'player-chip';
      chip.style.backgroundColor = color;
      const text = document.createElement('span');
      text.className = 'leaderboard-name';
      text.textContent = label;
      text.title = name;
      group.append(chip, text);
      player.append(group);
      row.insertCell().textContent = boost;
      row.insertCell().textContent = earned;
      return row;
    }));
  };
}
