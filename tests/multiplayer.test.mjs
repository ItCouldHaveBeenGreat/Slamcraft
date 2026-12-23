import test from 'node:test';
import assert from 'node:assert/strict';
import { createRooms } from '../multiplayer/rooms.mjs';
import { roomAuthority } from '../solar/room-authority.mjs';
import { SolarSimulation } from '../solar/simulation.mjs';
import { BoostEconomy } from '../solar/boost.mjs';

const fixture = () => {
  let at = 0;
  const request = createRooms({ now: () => at, rtcConfig: async () => ({ iceTransportPolicy: 'relay' }) });
  return { request, clock: value => { at = value; } };
};

test('an invite admits up to seven guests with distinct colors and separate credentials', async () => {
  const { request } = fixture();
  const host = await request('create', { name: 'Host' });
  assert.equal(Buffer.from(host.invite, 'base64url').length, 24);
  assert.notEqual(host.invite, host.key);
  await assert.rejects(request('poll', {}, host.invite), { status: 410 });
  await assert.rejects(request('join', { invite: 'invalid', name: 'Guest' }), { status: 410 });
  for (let i = 0; i < 7; i++) await request('join', { invite: host.invite, name: 'Guest ' + i });
  await assert.rejects(request('join', { invite: host.invite, name: 'Extra' }), { status: 409 });
  const { players } = await request('poll', {}, host.key);
  assert.equal(players.length, 8);
  assert.equal(new Set(players.map(player => player.color)).size, 8);
  assert.ok(players.every(player => !('key' in player)));
  await request('leave', {}, host.key);
  await assert.rejects(request('join', { invite: host.invite, name: 'Guest' }), { status: 410 });
});

const attach = (request, player, send = () => {}) => request.connect(player.key, { send, close() {} });

test('relay binds guest inputs to the authenticated player and only the host broadcasts', async () => {
  const { request } = fixture();
  const host = await request('create', { name: 'Host' });
  const guest = await request('join', { invite: host.invite, name: 'Guest' });
  const hostInbox = [], guestInbox = [];
  const hostLink = attach(request, host, packet => hostInbox.push(packet));
  const guestLink = attach(request, guest, packet => guestInbox.push(packet));
  guestLink.receive({ type: 'input', message: { type: 'aim', id: 1 } });
  assert.equal(hostInbox.length, 0);
  await request('ready', { ready: true }, guest.key);
  await request('start', {}, host.key);
  guestLink.receive({ type: 'output', message: { type: 'state' } });
  guestLink.receive({ type: 'input', player: host.player, message: { type: 'aim', id: 1 } });
  assert.equal(hostInbox.length, 1);
  assert.equal(hostInbox[0].player.id, guest.player.id);
  hostLink.receive({ type: 'output', message: { type: 'state', day: 1 } });
  assert.deepEqual(guestInbox, [{ type: 'state', day: 1 }]);
  await request('reconnect', {}, guest.key);
  guestLink.receive({ type: 'input', message: { type: 'aim', id: 2 } });
  assert.equal(hostInbox.length, 1);
});

test('an inactive guest loses their seat and an inactive host closes the room', async () => {
  const { request, clock } = fixture();
  const host = await request('create', { name: 'Host' });
  const guest = await request('join', { invite: host.invite, name: 'Guest' });
  clock(31_000);
  assert.equal((await request('poll', {}, host.key)).players.length, 1);
  await assert.rejects(request('reconnect', {}, guest.key), { status: 410 });
  clock(77_000);
  await assert.rejects(request('join', { invite: host.invite, name: 'Guest' }), { status: 410 });
});

test('only the host can start with every guest ready, then invites admit no new players', async () => {
  const { request } = fixture();
  const host = await request('create', { name: 'Host' });
  assert.equal(host.phase, 'waiting');
  await assert.rejects(request('start', {}, host.key), { status: 409 });
  const first = await request('join', { invite: host.invite, name: 'First' });
  const second = await request('join', { invite: host.invite, name: 'Second' });
  for (const player of [host, first, second]) attach(request, player);
  await assert.rejects(request('start', {}, first.key), { status: 403 });
  await assert.rejects(request('ready', { ready: true }, host.key), { status: 403 });
  await request('ready', { ready: true }, first.key);
  await assert.rejects(request('start', {}, host.key), { status: 409 });
  await request('ready', { ready: true }, second.key);
  await request('ready', { ready: false }, first.key);
  await assert.rejects(request('start', {}, host.key), { status: 409 });
  await request('ready', { ready: true }, first.key);
  assert.deepEqual(await request('start', {}, host.key), { phase: 'started' });
  await assert.rejects(request('join', { invite: host.invite, name: 'Late' }), { status: 409 });
  const resumed = await request('reconnect', {}, first.key);
  assert.equal(resumed.phase, 'started');
  assert.equal(resumed.player.id, first.player.id);
  assert.equal(resumed.player.color, first.player.color);
});

test('a disconnected guest clears ready and reserves their seat until reconnect or expiry', async () => {
  const { request, clock } = fixture();
  const host = await request('create', { name: 'Host' });
  const guest = await request('join', { invite: host.invite, name: 'Guest' });
  await request('ready', { ready: true }, guest.key);
  attach(request, host);
  const link = attach(request, guest);
  link.disconnect();
  clock(9000);
  const { players } = await request('poll', {}, host.key);
  assert.deepEqual(players[1], { ...guest.player, online: false, ready: false });
  await assert.rejects(request('start', {}, host.key), { status: 409 });
  const resumed = await request('reconnect', {}, guest.key);
  assert.equal(resumed.player.ready, false);
  assert.equal(resumed.player.online, true);
  attach(request, guest);
  await request('ready', { ready: true }, guest.key);
  assert.deepEqual(await request('start', {}, host.key), { phase: 'started' });
});

test('the host enforces aim ownership, press-time state, expiry, and exactly one launch', () => {
  const simulation = new SolarSimulation();
  let at = 0;
  const economy = new BoostEconomy();
  const authority = roomAuthority(simulation, economy, () => at);
  const pilot = { id: 'pilot', name: 'Pilot', color: '#abcdef' };
  const other = { id: 'other', name: 'Other', color: '#123456' };
  economy.join(pilot);
  economy.join(other);
  const launch = { type: 'launch', id: 1, direction: { x: 1, y: 0 }, strength: 1 };
  const aim = authority.receive(pilot, { type: 'aim', id: 1 });
  simulation.step();
  assert.equal(authority.receive(other, launch), null);
  assert.equal(authority.receive(pilot, { type: 'aim', id: 1 }), null);
  const result = authority.receive(pilot, { ...launch, owner: other });
  assert.deepEqual(result.shot.position, aim.snapshot.position);
  assert.deepEqual(result.shot.owner, pilot);
  assert.equal(economy.balance(pilot.id), 20);
  assert.equal(authority.receive(pilot, launch), null);
  assert.equal(simulation.shots.length, 1);
  authority.receive(pilot, { type: 'aim', id: 2 });
  at = 15_000;
  assert.equal(authority.receive(pilot, { ...launch, id: 2 }), null);
  authority.receive(pilot, { type: 'aim', id: 3 });
  assert.equal(authority.receive(pilot, { ...launch, id: 3, strength: 2 }), null);
  assert.equal(economy.balance(pilot.id), 20);
});
