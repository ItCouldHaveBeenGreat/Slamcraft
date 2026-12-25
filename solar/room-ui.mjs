import { createNetwork } from './room-network.mjs?v=durability1';

export function roomsUI(callbacks) {
  const get = id => document.getElementById(id);
  const dialog = get('multiplayer');
  const form = get('room-setup');
  const name = get('player-name');
  const inviteInput = get('room-invite');
  const summary = get('room-summary');
  const roster = get('room-players');
  const status = get('room-status');
  const submit = get('room-submit');
  const sessionBox = get('room-session');
  const error = get('room-error');
  const leave = get('room-leave');
  const ready = get('room-ready');
  const startGame = get('room-start');
  const hostGame = get('host-game');
  const soloGame = get('solo-game');
  const selection = get('game-selection');
  const modes = get('game-modes');
  const planetBall = get('select-planet-ball');
  const url = new URL(location.href);
  let invite = new URLSearchParams(url.hash.slice(1)).get('join');
  const origin = document.body.dataset.multiplayer === 'true' ? location.origin : '';
  const storageKey = 'slamcraft-room:' + (invite ?? '');
  let member;
  let players = [];
  let phase = 'waiting';
  let pending = false;

  function setStatus(message) {
    status.textContent = message;
    summary.textContent = message;
    summary.hidden = !message;
  }

  function clearInvite() {
    if (!invite) return;
    sessionStorage.removeItem(storageKey);
    url.hash = '';
    history.replaceState(null, '', url);
    invite = null;
    submit.textContent = 'Create room';
  }

  function render() {
    if (!member) return;
    const waiting = phase === 'waiting';
    const me = players.find(player => player.id === member.player.id);
    const guests = players.filter(player => !player.host);
    const host = member.player.host;
    ready.hidden = !waiting || host;
    ready.disabled = pending || !network.connected();
    ready.setAttribute('aria-pressed', String(!!me?.ready));
    ready.textContent = me?.ready ? 'Not ready' : 'Ready';
    startGame.hidden = !waiting || !host;
    startGame.disabled = pending || !guests.length ||
      guests.some(player => !player.online || !player.ready || !network.connected(player.id));
    if (waiting) {
      if (host) setStatus(startGame.disabled ? 'Waiting for guests to be ready' : 'Everyone is ready');
      else if (network.connected()) setStatus(me?.ready ? 'Waiting for the host to start' : 'Ready up when you’re set');
      else setStatus('Connecting to host…');
    }
    roster.replaceChildren(...players.map(player => {
      const item = document.createElement('li');
      const chip = document.createElement('span');
      chip.className = 'player-chip';
      chip.style.backgroundColor = player.color;
      item.append(chip, document.createTextNode(player.name + (player.host ? ' (host)' : '')));
      if (waiting && !player.host) {
        const label = document.createElement('span');
        label.className = 'ready-status';
        label.textContent = !player.online ? 'Disconnected' : player.ready ? 'Ready' : 'Not ready';
        item.append(label);
      }
      return item;
    }));
  }

  function returnToLanding() {
    form.hidden = false;
    sessionBox.hidden = true;
    error.textContent = '';
    setStatus('');
    soloGame.disabled = false;
    hostGame.textContent = 'Host Multiplayer';
    callbacks.started('lobby');
  }

  const network = origin ? createNetwork(origin, {
    ...callbacks,
    started(session) {
      member = session;
      phase = 'waiting';
      players = [];
      callbacks.started(session.player.host ? 'waiting-host' : 'waiting-guest', session.player);
      if (session.player.host) {
        const link = new URL(location.href);
        link.hash = new URLSearchParams({ join: session.invite }).toString();
        inviteInput.value = link.href;
      } else sessionStorage.setItem(storageKey, JSON.stringify(session));
      get('invite-fields').hidden = !session.player.host;
      soloGame.disabled = true;
      hostGame.textContent = 'Open lobby';
      form.hidden = true;
      sessionBox.hidden = false;
      leave.textContent = session.player.host ? 'End room' : 'Leave room';
      render();
    },
    players(updated) {
      players = updated;
      callbacks.players(players);
      render();
    },
    connection: render,
    begin(mode) {
      phase = 'started';
      get('invite-fields').hidden = true;
      error.textContent = '';
      callbacks.begin(mode);
      setStatus(mode === 'host' ? 'Hosting room' : 'Connecting to host…');
      render();
      if (dialog.open) dialog.close();
    },
    status: setStatus,
    ended(reason) {
      member = null;
      clearInvite();
      if (reason) {
        callbacks.started('ended');
        roster.replaceChildren();
        get('invite-fields').hidden = true;
        ready.hidden = true;
        startGame.hidden = true;
        leave.textContent = 'Return to lobby';
        setStatus('Room ended');
        error.textContent = reason;
        if (!dialog.open) dialog.showModal();
        return;
      }
      returnToLanding();
    },
  }) : null;

  async function start(saved) {
    if (!network) return;
    error.textContent = '';
    submit.disabled = true;
    try {
      await network.start(invite ? 'join' : 'create', { invite, name: name.value }, saved);
    } catch (err) {
      error.textContent = err.message;
      if (saved) sessionStorage.removeItem(storageKey);
    } finally {
      submit.disabled = false;
    }
  }

  async function lobbyAction(action) {
    if (pending) return;
    pending = true;
    error.textContent = '';
    render();
    try {
      await action();
    } catch (err) {
      error.textContent = err.message;
    } finally {
      pending = false;
      render();
    }
  }

  function showModes(visible) {
    selection.hidden = visible;
    modes.hidden = !visible;
  }

  planetBall.addEventListener('click', () => {
    showModes(true);
    soloGame.focus();
  });
  get('back-to-games').addEventListener('click', () => {
    showModes(false);
    planetBall.focus();
  });
  planetBall.disabled = false;
  soloGame.addEventListener('click', () => callbacks.started('solo'));
  hostGame.addEventListener('click', () => dialog.showModal());
  get('room-open').addEventListener('click', () => {
    if (member) dialog.showModal();
    else returnToLanding();
  });
  get('room-close').addEventListener('click', () => dialog.close());
  form.addEventListener('submit', event => {
    event.preventDefault();
    start();
  });
  leave.addEventListener('click', () => {
    if (member) network.leave();
    else returnToLanding();
    dialog.close();
  });
  ready.addEventListener('click', () => lobbyAction(async () => {
    const { player } = await network.setReady(ready.getAttribute('aria-pressed') !== 'true');
    players = players.map(current => current.id === player.id ? player : current);
  }));
  startGame.addEventListener('click', () => lobbyAction(() => network.begin()));
  get('invite-copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(inviteInput.value);
      error.textContent = 'Invite copied.';
    } catch {
      inviteInput.select();
      error.textContent = 'Copy the invite from the selected text.';
    }
  });
  window.addEventListener('pagehide', event => {
    if (!event.persisted && member?.player.host) network.leave(true);
  });
  soloGame.disabled = false;
  hostGame.disabled = false;
  submit.textContent = invite ? 'Join room' : 'Create room';
  if (!network) {
    hostGame.hidden = true;
    submit.disabled = true;
    error.textContent = 'Online rooms are not configured on this build.';
  }
  if (invite) {
    showModes(true);
    hostGame.textContent = 'Open invited lobby';
    dialog.showModal();
    let saved;
    try { saved = JSON.parse(sessionStorage.getItem(storageKey)); } catch { /* Start a fresh join. */ }
    if (saved) start(saved);
  }
  return network;
}
