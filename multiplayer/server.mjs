import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRooms, RoomError } from './rooms.mjs';
import { WebSocketServer } from 'ws';

const root = fileURLToPath(new URL('../', import.meta.url));
const staticFiles = /^(?:index\.html|style\.css|[a-z-]+\.mjs|spaceship\/index\.html|solar\/[a-z-]+\.(?:mjs|css))$/;
const mime = { '.html': 'text/html', '.mjs': 'text/javascript', '.css': 'text/css' };
const bind = process.env.HOST ?? '127.0.0.1';
const publicOrigin = process.env.SLAMCRAFT_ORIGIN || undefined;
const sameOrigin = req => req.headers.origin === (publicOrigin ?? 'http://' + req.headers.host);
const rooms = createRooms();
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
  let file = path.slice(1);
  if (!file || file.endsWith('/')) file += 'index.html';
  if (!staticFiles.test(file)) return res.writeHead(404).end();
  try {
    const raw = await readFile(join(root, file));
    const content = file === 'index.html' ? raw.toString().replace('data-multiplayer="false"', 'data-multiplayer="true"') : raw;
    res.writeHead(200, { 'Content-Type': mime[extname(file)], 'Cache-Control': 'no-cache' }).end(content);
  } catch {
    res.writeHead(404).end();
  }
});
const relay = new WebSocketServer({
  noServer: true, maxPayload: 24_576, perMessageDeflate: false,
});
server.on('upgrade', (req, socket, head) => {
  if (req.url !== '/api/rooms/socket' || !sameOrigin(req) || relay.clients.size >= 1050) {
    socket.destroy();
    return;
  }
  relay.handleUpgrade(req, socket, head, peer => relay.emit('connection', peer));
});
relay.on('connection', peer => {
  let membership;
  let alive = true;
  const timer = setTimeout(() => peer.close(1008, 'Sign in first'), 5000);
  const heartbeat = setInterval(() => {
    if (!alive) return peer.terminate();
    alive = false;
    peer.ping();
  }, 10000);
  const link = {
    send(packet) {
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
    if (binary) return peer.close(1003, 'Use JSON messages');
    let packet;
    try { packet = JSON.parse(data); } catch { return peer.close(1007, 'Invalid JSON'); }
    if (membership) return membership.receive(packet);
    if (packet?.type !== 'auth' || typeof packet.key !== 'string') return peer.close(1008, 'Sign in first');
    try {
      membership = rooms.connect(packet.key, link);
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
