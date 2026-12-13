import { signalingOrigin } from '../multiplayer/config.mjs?v=rooms1';
import { createNetwork } from './room-network.mjs?v=boost1';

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
  const button = get('room-open');
  const url = new URL(location.href);
  let invite = new URLSearchParams(url.hash.slice(1)).get('join');
  const origin = signalingOrigin || (['127.0.0.1', 'localhost'].includes(location.hostname) ? location.origin : '');
  const storageKey = 'slamcraft-room:' + (invite ?? '');
  let member;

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

  const network = origin ? createNetwork(origin, {
    ...callbacks,
    started(session) {
      member = session;
      callbacks.started(session.player.host ? 'host' : 'guest', session.player);
      if (session.player.host) {
        const link = new URL(location.href);
        link.hash = new URLSearchParams({ join: session.invite }).toString();
        inviteInput.value = link.href;
      } else sessionStorage.setItem(storageKey, JSON.stringify(session));
      get('invite-fields').hidden = !session.player.host;
      form.hidden = true;
      sessionBox.hidden = false;
      leave.textContent = session.player.host ? 'End room' : 'Leave room';
      setStatus(session.player.host ? 'Hosting room' : 'Connecting to host…');
    },
    players(players) {
      callbacks.players(players);
      roster.replaceChildren(...players.map(player => {
        const item = document.createElement('li');
        const chip = document.createElement('span');
        chip.className = 'player-chip';
        chip.style.backgroundColor = player.color;
        item.append(chip, document.createTextNode(player.name + (player.host ? ' (host)' : '')));
        return item;
      }));
    },
    status: setStatus,
    ended(reason) {
      member = null;
      clearInvite();
      if (reason) {
        callbacks.started('ended');
        roster.replaceChildren();
        get('invite-fields').hidden = true;
        leave.textContent = 'Return to solo';
        setStatus('Room ended');
        error.textContent = reason;
        if (!dialog.open) dialog.showModal();
        return;
      }
      form.hidden = false;
      sessionBox.hidden = true;
      error.textContent = '';
      setStatus('');
      callbacks.started('solo');
    },
  }) : null;

  async function start(saved) {
    if (!network) return;
    error.textContent = '';
    submit.disabled = true;
    try {
      await network.start(invite ? 'join' : 'create', { invite, name: name.value }, saved);
      if (!member.player.host && dialog.open) dialog.close();
    } catch (err) {
      error.textContent = err.message;
      if (saved) sessionStorage.removeItem(storageKey);
    } finally {
      submit.disabled = false;
    }
  }

  button.addEventListener('click', () => dialog.showModal());
  get('room-close').addEventListener('click', () => dialog.close());
  form.addEventListener('submit', event => {
    event.preventDefault();
    start();
  });
  leave.addEventListener('click', () => {
    if (member) network.leave();
    else {
      error.textContent = '';
      form.hidden = false;
      sessionBox.hidden = true;
      setStatus('');
      callbacks.started('solo');
    }
    dialog.close();
  });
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
  submit.textContent = invite ? 'Join room' : 'Create room';
  if (!network) {
    submit.disabled = true;
    error.textContent = 'Online rooms are not configured on this build.';
  }
  if (invite) {
    dialog.showModal();
    let saved;
    try { saved = JSON.parse(sessionStorage.getItem(storageKey)); } catch { /* Start a fresh join. */ }
    if (saved) start(saved);
  }
  return network;
}
