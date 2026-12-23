import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import test from 'node:test';
import WebSocket from 'ws';
import { BoostEconomy } from '../solar/boost.mjs';
import { roomAuthority } from '../solar/room-authority.mjs';
import { SolarSimulation } from '../solar/simulation.mjs';

test('the live server relays a guest launch and host impact over WebSockets', { timeout: 10000 }, async t => {
  const service = spawn(process.execPath, ['multiplayer/server.mjs'], {
    cwd: new URL('../', import.meta.url),
    env: { ...process.env, HOST: '127.0.0.1', PORT: '0', SLAMCRAFT_ORIGIN: '' },
  });
  t.after(() => service.kill());
  const [line] = await once(service.stdout, 'data');
  const origin = 'http://127.0.0.1:' + String(line).match(/listening on (\d+)/)[1];
  assert.match(await (await fetch(origin)).text(), /data-multiplayer="true"/);
  async function api(action, body = {}, key) {
    const reply = await fetch(origin + '/api/rooms/' + action, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: 'Bearer ' + key } : {}) },
      body: JSON.stringify(body),
    });
    return [reply.status, await reply.json()];
  }
  async function connect(player) {
    const ws = new WebSocket(origin.replace('http:', 'ws:') + '/api/rooms/socket', { origin });
    t.after(() => ws.terminate());
    const get = async () => JSON.parse(String((await once(ws, 'message'))[0]));
    const send = data => ws.send(JSON.stringify(data));
    await once(ws, 'open');
    const auth = get();
    send({ type: 'auth', key: player.key });
    assert.deepEqual(await auth, { type: 'authenticated' });
    return { get, send };
  }
  const [, host] = await api('create', { name: 'Host' });
  const [, guest] = await api('join', { invite: host.invite, name: 'Guest' });
  const h = await connect(host), g = await connect(guest);
  assert.equal((await api('start', {}, host.key))[0], 409);
  await api('ready', { ready: true }, guest.key);
  assert.equal((await api('start', {}, host.key))[1].phase, 'started');
  assert.equal((await api('join', { invite: host.invite, name: 'Late' }))[0], 409);

  const simulation = new SolarSimulation();
  const economy = new BoostEconomy();
  economy.join(guest.player);
  const authority = roomAuthority(simulation, economy);
  const aimMessage = h.get();
  g.send({ type: 'input', message: { type: 'aim', id: 1 } });
  const aim = await aimMessage;
  const accepted = authority.receive(aim.player, aim.message);
  const response = g.get();
  h.send({ type: 'output', to: guest.player.id, message: accepted });
  assert.deepEqual(await response, accepted);

  const { position, velocity } = accepted.snapshot;
  const x = -.1 * position.x - velocity.x;
  const y = -.1 * position.y - velocity.y;
  const length = Math.hypot(x, y);
  const input = h.get();
  g.send({ type: 'input', message: { type: 'launch', id: 1, strength: 1,
    direction: { x: x / length, y: y / length } } });
  const launch = await input;
  assert.equal(launch.player.id, guest.player.id);
  const { shot } = authority.receive(launch.player, launch.message);
  const state = g.get();
  h.send({ type: 'output', message: { type: 'state', day: 0, shots: [shot] } });
  assert.equal((await state).shots[0].owner.id, guest.player.id);
  let impact;
  for (let i = 0; i < 200 && !impact; i++) [impact] = simulation.step();
  assert.equal(impact?.body.id, 'sun');
  const event = g.get();
  h.send({ type: 'output', message: { type: 'flight-event', event: impact } });
  assert.deepEqual(await event, { type: 'flight-event', event: impact });
  assert.equal((await api('reconnect', {}, guest.key))[1].player.id, guest.player.id);
});
