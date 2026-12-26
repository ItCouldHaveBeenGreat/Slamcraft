import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
// Room invites are URL fragments, so only the unlock page can carry one into its form.
const carryInvite = "const target = document.getElementById('return-to-game'); if (location.hash && !target.value.includes('#')) target.value += location.hash;";
const inviteScriptHash = createHash('sha256').update(carryInvite).digest('base64');
const cookieName = '__Host-slamcraft';
const cookieFlags = 'Path=/; Secure; HttpOnly; SameSite=Lax';
const sessionSeconds = 8 * 60 * 60;
const tokenPattern = new RegExp(`(?:^|;\\s*)${cookieName}=([A-Za-z0-9_-]{43})(?:;|$)`);
const kdf = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };

function destination(value, origin) {
  if (typeof value !== 'string' || value.length > 2048 || !value.startsWith('/')) return '/';
  try {
    const url = new URL(value, origin);
    if (url.origin === origin && ['/', '/index.html', '/games/sailing/', '/games/sailing/index.html'].includes(url.pathname)) return url.pathname + url.search + url.hash;
  } catch {}
  return '/';
}

const escape = text => text.replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

export function createSiteAccess(origin, credentialDirectory) {
  let verifier;
  try {
    const raw = readFileSync(join(credentialDirectory, 'site-passphrase'), 'utf8').trim();
    verifier = /^scrypt-v1\$([0-9a-f]{32})\$([0-9a-f]{64})$/.exec(raw);
  } catch {}
  if (!verifier) console.error('Slamcraft site access is locked: the passphrase credential is unavailable.');

  const sessions = new Map();
  let attempts = 6;
  let budgetUpdated = Date.now();
  let verifying = false;

  function issue(seconds) {
    const now = Date.now();
    for (const [key, session] of sessions) {
      if (session.expires <= now) sessions.delete(key);
    }
    if (sessions.size >= 256) return null;
    const key = randomBytes(32).toString('base64url');
    sessions.set(key, { key, expires: now + seconds * 1000 });
    return `${cookieName}=${key}`;
  }

  function session(req) {
    const key = tokenPattern.exec(req.headers.cookie ?? '')?.[1];
    const match = sessions.get(key);
    return match && match.expires > Date.now() ? match : null;
  }

  function page(res, status, target, message = '') {
    res.writeHead(status, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'strict-origin',
      'Content-Security-Policy': `default-src 'none'; script-src 'sha256-${inviteScriptHash}'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
      'X-Content-Type-Options': 'nosniff',
    }).end(`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Slamcraft</title>
<style>
  :root { color-scheme: dark; font-family: system-ui, sans-serif; background: #090d16; color: #f2f5fb; }
  body { margin: 0; min-height: 100dvh; display: grid; place-items: center; }
  main { width: min(26rem, 90vw); }
  h1 { margin-bottom: .5rem; }
  form { display: grid; gap: .75rem; margin-top: 1.5rem; }
  input, button { font: inherit; padding: .75rem; border: 1px solid #71839f; border-radius: .4rem; }
  button { background: #b6d8ff; color: #101b2b; cursor: pointer; }
</style><main><h1>Slamcraft</h1><p>Enter the site passphrase to play.</p>
${message ? `<p role="alert">${message}</p>` : ''}
<form method="post" action="/api/site/unlock"><label for="passphrase">Site passphrase</label>
<input id="passphrase" name="passphrase" type="password" autocomplete="current-password" required maxlength="256">
<input type="hidden" id="return-to-game" name="return" value="${escape(target)}"><button type="submit">Unlock site</button>
</form></main><script>${carryInvite}</script></html>`);
  }

  async function handle(req, res, path, current) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (path !== '/api/site/unlock' && path !== '/api/site/lock') {
      if (current) return false;
      if (['/', '/index.html', '/games/sailing/', '/games/sailing/index.html'].includes(path) && req.method === 'GET') {
        page(res, 200, destination(req.url, origin));
      } else {
        res.writeHead(401, { 'Content-Type': 'application/json' }).end('{"error":"Unlock Slamcraft to continue."}');
      }
      return true;
    }

    if (req.method !== 'POST' || req.headers.origin !== origin) {
      res.writeHead(403).end();
      return true;
    }
    if (path === '/api/site/lock') {
      if (current) {
        current.expires = 0;
        sessions.delete(current.key);
      }
      res.writeHead(303, { Location: '/', 'Set-Cookie': `${cookieName}=; ${cookieFlags}; Max-Age=0` }).end();
      return true;
    }

    if (!req.headers['content-type']?.startsWith('application/x-www-form-urlencoded') ||
        Number(req.headers['content-length']) > 4096) {
      res.writeHead(400).end();
      return true;
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      size += chunk.length;
      if (size > 4096) break;
      chunks.push(chunk);
    }
    if (size > 4096) {
      res.writeHead(413, { Connection: 'close' }).end();
      return true;
    }
    const form = new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
    const target = destination(form.get('return'), origin);
    if (!verifier) {
      page(res, 503, target, 'Site access is temporarily unavailable.');
      return true;
    }
    const password = form.get('passphrase');
    if (!password || password.length > 256) {
      page(res, 401, target, 'That passphrase did not match.');
      return true;
    }
    const now = Date.now();
    attempts = Math.min(6, attempts + Math.max(0, now - budgetUpdated) / 5000);
    budgetUpdated = now;
    if (verifying || attempts < 1) {
      res.setHeader('Retry-After', '5');
      page(res, 429, target, 'Too many attempts. Try again in a few seconds.');
      return true;
    }
    attempts--;
    verifying = true;
    let matches;
    try {
      const [, salt, expected] = verifier;
      const key = await derive(password, Buffer.from(salt, 'hex'), 32, kdf);
      matches = timingSafeEqual(key, Buffer.from(expected, 'hex'));
    } finally {
      verifying = false;
    }
    if (!matches) {
      page(res, 401, target, 'That passphrase did not match.');
      return true;
    }

    const cookie = issue(sessionSeconds);
    if (!cookie) {
      page(res, 503, target, 'The site is at capacity. Try again later.');
      return true;
    }
    res.writeHead(303, {
      Location: target,
      'Set-Cookie': `${cookie}; ${cookieFlags}; Max-Age=${sessionSeconds}`,
    }).end();
    return true;
  }

  return { handle, session, probeCookie: () => verifier && issue(30) };
}
