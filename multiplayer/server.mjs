import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRooms, RoomError, roomLifetime } from './rooms.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const staticFiles = /^(?:index\.html|style\.css|[a-z-]+\.mjs|spaceship\/index\.html|solar\/[a-z-]+\.(?:mjs|css)|multiplayer\/config\.mjs)$/;
const mime = { '.html': 'text/html', '.mjs': 'text/javascript', '.css': 'text/css' };
const allowedOrigins = new Set((process.env.SLAMCRAFT_ORIGINS ?? '').split(',').map(origin => origin.trim()));
const bind = process.env.HOST ?? '127.0.0.1';
const localDirect = process.env.SLAMCRAFT_LOCAL_DIRECT === '1';
if (localDirect && bind !== '127.0.0.1') throw Error('Local direct mode requires the loopback address.');

async function rtcConfig() {
  if (localDirect) return { iceServers: [], iceTransportPolicy: 'all' };
  const key = process.env.TURN_KEY_ID;
  const secret = process.env.TURN_KEY_API_TOKEN;
  if (!key || !secret) throw new RoomError(503, 'TURN is not configured on this service.');
  const result = await fetch('https://rtc.live.cloudflare.com/v1/turn/keys/' +
    encodeURIComponent(key) + '/credentials/generate-ice-servers', {
    method: 'POST', headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ttl: roomLifetime + 300 }),
    signal: AbortSignal.timeout(8000),
  });
  if (!result.ok) throw new RoomError(503, 'Could not start the TURN relay.');
  const { iceServers } = await result.json();
  if (!Array.isArray(iceServers)) throw new RoomError(503, 'The TURN relay returned invalid credentials.');
  return { iceServers, iceTransportPolicy: 'relay' };
}

const rooms = createRooms({ rtcConfig });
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
      if (origin) {
        const localOrigin = bind === '127.0.0.1' && /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin);
        if (!localOrigin && !allowedOrigins.has(origin)) throw new RoomError(403, 'This site cannot use the room service.');
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Headers', 'authorization, content-type');
        res.setHeader('Access-Control-Allow-Methods', 'POST');
      }
      if (req.method === 'OPTIONS') return res.writeHead(204).end();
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
    const content = await readFile(join(root, file));
    res.writeHead(200, { 'Content-Type': mime[extname(file)], 'Cache-Control': 'no-cache' }).end(content);
  } catch {
    res.writeHead(404).end();
  }
});
server.requestTimeout = 12_000;
server.listen(Number(process.env.PORT ?? 8787), bind, () => {
  console.log('Slamcraft room service listening on ' + server.address().port);
});
