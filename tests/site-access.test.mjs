import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { scryptSync } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import WebSocket from 'ws';

test('the hosted site requires a passphrase and preserves room authorization', { timeout: 12000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'slamcraft-credential-'));
  const salt = Buffer.alloc(16, 1);
  const password = 'test-only passphrase';
  const verifier = scryptSync(password, salt, 32, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 });
  await writeFile(join(directory, 'site-passphrase'), `scrypt-v1$${salt.toString('hex')}$${verifier.toString('hex')}`);
  const publicOrigin = 'https://game.example.test';
  const service = spawn(process.execPath, ['multiplayer/server.mjs'], {
    cwd: new URL('../', import.meta.url),
    env: { ...process.env, HOST: '127.0.0.1', PORT: '0', SLAMCRAFT_ORIGIN: publicOrigin,
      CREDENTIALS_DIRECTORY: directory, RUNTIME_DIRECTORY: '' },
  });
  t.after(async () => {
    if (service.exitCode === null && service.signalCode === null) {
      const exit = once(service, 'exit');
      service.kill();
      await exit;
    }
    await rm(directory, { recursive: true, force: true });
  });
  const [line] = await once(service.stdout, 'data');
  const url = 'http://127.0.0.1:' + String(line).match(/listening on (\d+)/)[1];
  const game = query => fetch(url + query);
  const unlock = (passphrase, destination, origin = publicOrigin) => fetch(url + '/api/site/unlock', {
    method: 'POST', redirect: 'manual', headers: { Origin: origin },
    body: new URLSearchParams({ passphrase, return: destination }),
  });
  const room = (action, cookie, body = {}) => fetch(url + '/api/rooms/' + action, {
    method: 'POST', headers: { Origin: publicOrigin, ...(cookie && { Cookie: cookie }) },
    body: JSON.stringify(body),
  });
  const socket = cookie => new WebSocket(url.replace('http:', 'ws:') + '/api/rooms/socket', {
    origin: publicOrigin, headers: cookie ? { Cookie: cookie } : {},
  });
  const invite = '/#join=test%2Dinvite';
  // HTTP omits the fragment. The unlock page copies it into the submitted return field.
  const locked = await (await game('/')).text();
  assert.match(locked, /Unlock site/);
  assert.match(locked, /location\.hash/);
  assert.doesNotMatch(locked, /solar\/app/);
  assert.equal((await game('/solar/app.mjs')).status, 401);
  assert.match(await (await game('/games/sailing/')).text(), /Unlock site/);
  assert.equal((await game('/games/sailing/vendor/three.module.js')).status, 401);
  assert.equal((await game('/games/sailing/local-session.mjs')).status,401);
  assert.equal((await fetch(url+'/api/sailing/create', {method:'POST', headers:{Origin:publicOrigin}})).status, 401);
  const sailingLocked = new WebSocket(url.replace('http:', 'ws:') + '/api/sailing/socket',{origin:publicOrigin});
  assert.match((await once(sailingLocked, 'error'))[0].message,/401/);
  assert.equal((await room('create', null, { name: 'Host' })).status, 401);
  const unauthenticated = socket();
  const [error] = await once(unauthenticated, 'error');
  assert.match(error.message, /401/);

  assert.equal((await unlock(password, invite, 'https://other.example.test')).status, 403);
  assert.equal((await unlock('incorrect', invite)).status, 401);
  const allowed = await unlock(password, invite);
  assert.equal(allowed.status, 303);
  assert.equal(allowed.headers.get('location'), invite);
  const session = allowed.headers.get('set-cookie');
  assert.match(session, /Secure; HttpOnly; SameSite=Lax/);
  const cookie = session.split(';')[0];
  const home = await (await fetch(url + '/', { headers: { Cookie: cookie } })).text();
  assert.match(home, /data-multiplayer="true"/);
  assert.match(home, /Sign out/);
  const sailingInvite='/games/sailing/#join=test-invite';
  assert.equal((await unlock(password, sailingInvite)).headers.get('location'), sailingInvite);
  assert.match(await (await fetch(url+'/games/sailing/',{headers:{Cookie:cookie}})).text(),/data-hosted="true"/);
  assert.equal((await fetch(url+'/games/sailing/vendor/three.module.js',{headers:{Cookie:cookie}})).status,200);
  assert.equal((await unlock(password, '//evil.example/')).headers.get('location'), '/');
  assert.equal((await room('join', cookie, { name: 'Guest', invite: 'missing' })).status, 410);
  const created = await room('create', cookie, { name: 'Host' });
  assert.equal(created.status, 200);
  const { key, invite: roomInvite } = await created.json();
  assert.equal((await room('join', cookie, { name: 'Guest', invite: roomInvite })).status, 200);
  const peer = socket(cookie);
  await once(peer, 'open');
  const message = once(peer, 'message');
  peer.send(JSON.stringify({ type: 'auth', key }));
  assert.deepEqual(JSON.parse(String((await message)[0])), { type: 'authenticated' });

  const signedOut = await fetch(url + '/api/site/lock', { method: 'POST', redirect: 'manual',
    headers: { Origin: publicOrigin, Cookie: cookie } });
  assert.equal(signedOut.status, 303);
  assert.equal((await room('create', cookie, { name: 'Host' })).status, 401);
  const closed = once(peer, 'close');
  peer.send('{}');
  await closed;
});
