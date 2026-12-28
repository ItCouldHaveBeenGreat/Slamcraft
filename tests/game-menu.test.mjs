import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { roomsUI } from '../solar/room-ui.mjs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const selection = html.match(/<section id="game-selection"[\s\S]*?<\/section>/)[0];

test('the shared menu contains only a relative Sailing link and retains Planet Ball modes', () => {
  assert.deepEqual([...selection.matchAll(/<(?:a|button)\b[^>]*>([^<]+)<\/(?:a|button)>/g)].map(match => match[1]), ['Sailing']);
  assert.match(selection, /href="\.\/games\/sailing\/">Sailing/);
  assert.match(html, /id="game-modes"[^>]*hidden/);
  assert.match(html, /id="solo-game"/);
  assert.match(html, /id="host-game"/);
});

test('Planet Ball lobby initialization and direct invites survive removal of its menu entry', t => {
  const element = attrs => ({
    hidden: /\bhidden\b/.test(attrs),
    listeners: {},
    addEventListener(type, fn) { this.listeners[type] = fn; },
    showModal() { this.open = true; },
    focus() { this.focused = true; }
  });
  const elements = new Map([...html.matchAll(/<[^>]+\bid="([^"]+)"[^>]*>/g)].map(match => [match[1], element(match[0])]));
  const sailing = element('');
  elements.get('game-selection').querySelector = selector => selector === '.game-choice' ? sailing : null;
  const previous = Object.fromEntries(['document', 'window', 'location', 'sessionStorage'].map(key => [key, globalThis[key]]));
  t.after(() => Object.assign(globalThis, previous));
  const body = { dataset: { multiplayer: 'false' } };
  Object.assign(globalThis, {
    document: { body, getElementById: id => elements.get(id) ?? null },
    window: { addEventListener() {} },
    location: new URL('https://example.test/'),
    sessionStorage: { getItem: () => null }
  });
  assert.equal(roomsUI({}), null);
  assert.equal(elements.get('game-selection').hidden, false);
  assert.equal(elements.get('game-modes').hidden, true);

  body.dataset.multiplayer = 'true';
  globalThis.location = new URL('https://example.test/#join=existing-room');
  const network = roomsUI({});
  assert.ok(network);
  assert.equal(elements.get('game-selection').hidden, true);
  assert.equal(elements.get('game-modes').hidden, false);
  assert.equal(elements.get('multiplayer').open, true);
  assert.equal(elements.get('room-submit').textContent, 'Join room');
  elements.get('back-to-games').listeners.click();
  assert.equal(elements.get('game-selection').hidden, false);
  assert.equal(elements.get('game-modes').hidden, true);
  assert.equal(sailing.focused, true);
});
