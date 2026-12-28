import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRooms, RoomError } from './rooms.mjs';
import { WebSocketServer } from 'ws';
import { createSailingRooms } from './sailing-rooms.mjs';
import { createSiteAccess } from './site-access.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const staticFiles = /^(?:index\.html|style\.css|[a-z-]+\.mjs|spaceship\/index\.html|solar\/[a-z-]+\.(?:mjs|css))$/;
// Explicitly public browser modules. Do not broaden this to arbitrary files.
const sailingFiles = new Set([
  'index.html', 'style.css',
  'app.mjs', 'audio.mjs', 'helm-input.mjs', 'presentation.mjs',
  'view.mjs', 'visual-assets.mjs', 'three-runtime.mjs',
  'local-session.mjs', 'scenarios.mjs', 'room-core.mjs', 'room-snapshot.mjs',
  'crew.mjs', 'crew-controls.mjs', 'crew-bots.mjs', 'upgrades.mjs', 'economy.mjs',
  'model.mjs', 'attributes.mjs', 'courses.mjs', 'geometry.mjs', 'movement.mjs',
  'navigation.mjs', 'ballistics.mjs', 'terrain.mjs', 'projectiles.mjs', 'enemy-director.mjs',
  'encounter-music.mp3', 'battle-music.mp3', 'disco-music.mp3',
].map(file => 'games/sailing/' + file));
const mime = { '.html': 'text/html', '.mjs': 'text/javascript', '.css': 'text/css', '.mp3': 'audio/mpeg' };
const bind = process.env.HOST ?? '127.0.0.1';
const publicOrigin = process.env.SLAMCRAFT_ORIGIN || undefined;
const sameOrigin = req => req.headers.origin === (publicOrigin ?? 'http://' + req.headers.host);
if (process.env.SLAMCRAFT_REQUIRE_SITE_ACCESS === '1' && !publicOrigin?.startsWith('https://')) {
  throw new Error('Site access requires the public HTTPS origin.');
}
const site = publicOrigin?.startsWith('https://')
  ? createSiteAccess(publicOrigin, process.env.CREDENTIALS_DIRECTORY)
  : null;
const rooms = createRooms();
const sailing = createSailingRooms();
let sailingTick = 0;
setInterval(() => sailing.tick(1/30, ++sailingTick % 2 === 0), 1000/30).unref();
const limits = new Map();
function limit(client, action) {
  if (action !== 'create' && action !== 'join') return;
  const now = Date.now();
  for (const [key, entry] of limits) if (entry.until <= now) limits.delete(key);
  const key = client + ':' + action;
  const entry = limits.get(key) ?? { count: 0, until: now + 60_000 };
  if (++entry.count > (action === 'create' ? 8 : 40)) throw new RoomError(429, 'Too many requests. Try again shortly.');
  limits.set(key, entry);
}

async function jsonBody(req) {
  const chunks = [];
  let length = 0;
  if (Number(req.headers['content-length']) > 32_768) throw new RoomError(413, 'Request too large.');
  for await (const chunk of req) {
    length += chunk.length;
    if (length > 32_768) throw new RoomError(413, 'Request too large.');
    chunks.push(chunk);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString() || '{}');
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw Error();
    return body;
  } catch {
    throw new RoomError(400, 'Invalid request.');
  }
}

const server = createServer(async (req, res) => {
  const path = req.url.split('?')[0];
  const siteSession = site?.session(req);
  if (site && path !== '/api/rooms/status') {
    try {
      if (await site.handle(req, res, path, siteSession)) return;
    } catch {
      if (!res.headersSent) res.writeHead(503).end();
      return;
    }
  }
  if (path.startsWith('/api/rooms/')) {
    const origin = req.headers.origin;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Vary', 'Origin');
    const send = (status, body) => res.writeHead(status).end(JSON.stringify(body));
    try {
      if (origin && !sameOrigin(req)) throw new RoomError(403, 'This site cannot use the room service.');
      if (req.method !== 'POST') throw new RoomError(405, 'Use POST for room operations.');
      const action = path.slice('/api/rooms/'.length);
      limit(req.socket.remoteAddress, action);
      const key = req.headers.authorization?.match(/^Bearer ([A-Za-z0-9_-]+)$/)?.[1];
      return send(200, await rooms(action, await jsonBody(req), key));
    } catch (error) {
      if (!(error instanceof RoomError)) return send(503, { error: 'The room service is unavailable.' });
      return send(error.status, { error: error.message });
    }
  }
  if (path === '/api/sailing/create' || path === '/api/sailing/join') {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json');
    const send = (status, body) => res.writeHead(status).end(JSON.stringify(body));
    try {
      if (req.headers.origin && !sameOrigin(req)) throw new RoomError(403, 'Invalid origin.');
      if (req.method !== 'POST') throw new RoomError(405, 'Use POST.');
      const action = path.endsWith('/create') ? 'create' : 'join';
      limit(req.socket.remoteAddress, action);
      const body = await jsonBody(req);
      return send(200, action === 'create' ? sailing.create(publicOrigin ?? 'http://' + req.headers.host, body.encounter??'chase') : sailing.join(body));
    } catch (error) {
      return send(error instanceof RoomError ? error.status : 503, {error:error instanceof RoomError ? error.message : 'Room service unavailable.'});
    }
  }
  if (path === '/games/sailing/vendor/three.module.js') {
    try {
      const raw = await readFile(join(root, 'node_modules/three/build/three.module.min.js'));
      return res.writeHead(200, {'Content-Type':'text/javascript','Cache-Control':site?'no-store':'no-cache'}).end(raw);
    } catch { return res.writeHead(404).end(); }
  }
  let file = path.slice(1);
  if (!file || file.endsWith('/')) file += 'index.html';
  if (!staticFiles.test(file) && !sailingFiles.has(file)) return res.writeHead(404).end();
  try {
    const raw = await readFile(join(root, file));
    let content = raw;
    if (file === 'games/sailing/index.html') content = raw.toString().replace('data-hosted="false"','data-hosted="true"');
    if (file === 'index.html') {
      content = raw.toString().replace('data-multiplayer="false"', 'data-multiplayer="true"');
      if (site) content = content.replace('<!-- hosted-site-actions -->', '<form method="post" action="/api/site/lock"><button class="landing-link" type="submit">Sign out</button></form>');
    }
    res.writeHead(200, { 'Content-Type': mime[extname(file)], 'Cache-Control': site ? 'no-store' : 'no-cache' }).end(content);
  } catch {
    res.writeHead(404).end();
  }
});
const relay = new WebSocketServer({
  noServer: true, maxPayload: 24_576, perMessageDeflate: false,
});
server.on('upgrade', (req, socket, head) => {
  if (!['/api/rooms/socket','/api/sailing/socket'].includes(req.url) || !sameOrigin(req) || relay.clients.size >= 1050) {
    socket.destroy();
    return;
  }
  const session = site?.session(req);
  if (site && !session) {
    socket.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
    return;
  }
  relay.handleUpgrade(req, socket, head, peer => relay.emit('connection', peer, session, req.url === '/api/sailing/socket' ? sailing : rooms));
});
relay.on('connection', (peer, session, service) => {
  const expired = () => session && session.expires <= Date.now();
  let membership;
  let alive = true;
  const timer = setTimeout(() => peer.close(1008, 'Sign in first'), 5000);
  const heartbeat = setInterval(() => {
    if (expired()) return peer.terminate();
    if (!alive) return peer.terminate();
    alive = false;
    peer.ping();
  }, 10000);
  const link = {
    send(packet) {
      if (expired()) return peer.terminate();
      if (peer.readyState !== 1) return;
      if (peer.bufferedAmount > 262144) return peer.terminate();
      peer.send(JSON.stringify(packet));
    },
    close: () => peer.close(1008, 'Room connection ended'),
  };
  peer.on('error', () => peer.terminate());
  peer.on('pong', () => { alive = true; });
  peer.on('close', () => {
    clearTimeout(timer);
    clearInterval(heartbeat);
    membership?.disconnect();
  });
  peer.on('message', (data, binary) => {
    if (expired()) return peer.terminate();
    if (binary) return peer.close(1003, 'Use JSON messages');
    let packet;
    try { packet = JSON.parse(data); } catch { return peer.close(1007, 'Invalid JSON'); }
    if (membership) return membership.receive(packet);
    if (packet?.type !== 'auth' || typeof packet.key !== 'string') return peer.close(1008, 'Sign in first');
    try {
      membership = service.connect(packet.key, link);
      clearTimeout(timer);
      link.send({ type: 'authenticated' });
    } catch {
      peer.close(1008, 'Room session expired');
    }
  });
});

server.requestTimeout = 12_000;
server.listen(Number(process.env.PORT ?? 8787), bind, () => {
  console.log('Slamcraft room service listening on ' + server.address().port);
});

if (site && process.env.RUNTIME_DIRECTORY && process.platform !== 'win32') {
  // systemd creates this directory with mode 0700. The HTTP listener cannot mint probe sessions.
  const probe = createServer((req, res) => {
    const cookie = req.method === 'POST' && req.url === '/' && site.probeCookie();
    res.writeHead(cookie ? 200 : 503, { 'Cache-Control': 'no-store' }).end(cookie ? `Cookie: ${cookie}\n` : '');
  });
  probe.requestTimeout = 3000;
  probe.listen(join(process.env.RUNTIME_DIRECTORY, 'deploy.sock'));
}
