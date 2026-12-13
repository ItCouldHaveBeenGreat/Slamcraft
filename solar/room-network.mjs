const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const snapshotChunk = 80;
const interval = 750;

async function describe(peer, type) {
  await peer.setLocalDescription(type === 'offer' ? await peer.createOffer() : await peer.createAnswer());
  if (peer.iceGatheringState !== 'complete') {
    await new Promise((resolve, reject) => {
      function done() {
        if (peer.iceGatheringState !== 'complete') return;
        clearTimeout(timer);
        peer.removeEventListener('icegatheringstatechange', done);
        resolve();
      }
      const timer = setTimeout(() => {
        peer.removeEventListener('icegatheringstatechange', done);
        reject(Error('Could not gather relay candidates.'));
      }, 9000);
      peer.addEventListener('icegatheringstatechange', done);
      done();
    });
  }
  const description = peer.localDescription.toJSON();
  if (peer.getConfiguration().iceTransportPolicy === 'relay' &&
      !/^a=candidate:.* typ relay\b/m.test(description.sdp)) throw Error('No TURN relay is reachable.');
  return description;
}

export function createNetwork(origin, callbacks) {
  let session;
  let active = false;
  let phase = 'waiting';
  let startedAt = 0;
  let timer;
  let generation = 0;
  let nextAim = 0;
  let rtc;
  let hostLink;
  let lastState = 0;
  let lastPublish = -Infinity;
  let lastRetry = 0;
  let parts;
  const peers = new Map();

  async function api(action, body = {}, key = session?.key, keepalive = false) {
    const result = await fetch(new URL('/api/rooms/' + action, origin), {
      method: 'POST', headers: { 'Content-Type': 'application/json',
        ...(key ? { Authorization: 'Bearer ' + key } : {}) },
      body: JSON.stringify(body), cache: 'no-store', keepalive, signal: AbortSignal.timeout(8000),
    });
    const json = await result.json();
    if (!result.ok) throw Object.assign(Error(json.error), { status: result.status });
    return json;
  }

  function send(link, packet) {
    if (link?.channel?.readyState !== 'open' || link.channel.bufferedAmount > 262144) return false;
    try {
      link.channel.send(JSON.stringify(packet));
      return true;
    } catch {
      return false;
    }
  }

  function closeLink(link) {
    link?.peer?.close();
  }

  function setPhase(next) {
    if (next !== 'started' || phase === next) return;
    phase = next;
    startedAt = performance.now();
    callbacks.begin(session.player.host ? 'host' : 'guest');
  }

  const connected = link => link?.channel?.readyState === 'open' &&
    link.peer?.connectionState === 'connected';

  function end(reason) {
    active = false;
    phase = 'waiting';
    generation++;
    clearTimeout(timer);
    for (const link of peers.values()) closeLink(link);
    peers.clear();
    closeLink(hostLink);
    hostLink = null;
    session = null;
    rtc = null;
    parts = null;
    nextAim = 0;
    lastState = 0;
    lastPublish = -Infinity;
    callbacks.ended(reason);
  }

  function attach(link, channel) {
    link.channel = channel;
    channel.onopen = () => callbacks.connection();
    channel.onclose = () => {
      if (!active || session.player.host || hostLink !== link) return;
      callbacks.connection();
      if (phase === 'waiting') api('ready', { ready: false }).catch(() => {});
    };
    channel.onmessage = event => {
      if (!active || link.peer.connectionState === 'closed' ||
          typeof event.data !== 'string' || event.data.length > 24_576) return;
      let message;
      try { message = JSON.parse(event.data); } catch { return; }
      if (!message || typeof message !== 'object') return;
      if (session.player.host) {
        if (phase !== 'started') return;
        if (performance.now() - link.windowStart > 1000) {
          link.windowStart = performance.now();
          link.count = 0;
        }
        if (++link.count <= 24) {
          const response = callbacks.input(link.player, message);
          if (response) send(link, response);
        }
      } else if (message.type === 'state' && Array.isArray(message.shots) && Number.isFinite(message.day)) {
        if (message.part === 0) parts = { day: message.day, shots: [], economy: message.economy, next: 0 };
        if (!parts || parts.day !== message.day || parts.next !== message.part) return;
        parts.next++;
        parts.shots.push(...message.shots);
        if (message.final) {
          lastState = performance.now();
          callbacks.state(parts.day, parts.shots, parts.economy);
          if (phase === 'started') callbacks.status('Connected to host');
          parts = null;
        }
      } else if (message.type === 'aim-accepted') {
        callbacks.aimAccepted(message.id, message.snapshot);
      } else if (message.type === 'launch-denied') {
        callbacks.launchDenied(message.cost);
      } else if (message.type === 'flight-event') {
        callbacks.event(message.event);
      }
    };
  }

  async function connection() {
    rtc ??= api('ice').catch(error => { rtc = null; throw error; });
    const configuration = await rtc;
    return new RTCPeerConnection({ ...configuration,
      iceTransportPolicy: local && configuration.iceTransportPolicy === 'all' ? 'all' : 'relay',
    });
  }

  async function syncHost(players, signals, epoch) {
    const guests = players.filter(player => !player.host);
    for (const [id, link] of peers) {
      if (guests.some(guest => guest.id === id && guest.generation === link.player.generation)) continue;
      closeLink(link);
      peers.delete(id);
      callbacks.forget(id);
    }
    for (const signal of signals) {
      const link = peers.get(signal.from);
      if (link?.player.generation === signal.generation && link.peer?.signalingState === 'have-local-offer') {
        try {
          await link.peer.setRemoteDescription({ type: 'answer', sdp: signal.sdp });
        } catch {
          // A bad answer must not interrupt other guests' negotiations.
          closeLink(link);
        }
      }
    }
    // Establish new links concurrently so a slow ICE negotiation cannot
    // hold up membership polling or the other guests.
    for (const player of guests) {
      if (peers.has(player.id)) continue;
      const link = { player, count: 0, windowStart: performance.now() };
      peers.set(player.id, link);
      (async () => {
        const peer = await connection();
        if (epoch !== generation || peers.get(player.id) !== link) return peer.close();
        link.peer = peer;
        attach(link, peer.createDataChannel('slamcraft'));
        const description = await describe(peer, 'offer');
        if (epoch === generation && peers.get(player.id) === link) {
          await api('signal', { ...description, to: player.id, generation: player.generation });
        }
      })().catch(error => {
        closeLink(link);
        if (epoch !== generation || peers.get(player.id) !== link) return;
        peers.delete(player.id);
        callbacks.status(error.message);
      });
    }
  }

  async function syncGuest(signals, epoch) {
    const timestamp = performance.now();
    const waitingForLink = hostLink && !connected(hostLink) && timestamp - hostLink.started > 15000;
    const staleGame = phase === 'started' && (lastState ? timestamp - lastState > 5000
      : hostLink && timestamp - Math.max(startedAt, hostLink.started) > 15000);
    if ((waitingForLink || staleGame) && timestamp - lastRetry > 10000) {
      callbacks.status('Host disconnected. Reconnecting…');
      lastRetry = timestamp;
      const { player } = await api('reconnect');
      if (epoch !== generation) return;
      session.player = player;
      closeLink(hostLink);
      hostLink = null;
      lastState = 0;
      callbacks.connection();
      return;
    }
    const offer = signals.find(signal => signal.generation === session.player.generation);
    if (!offer || hostLink) return;
    const link = { started: timestamp };
    hostLink = link;
    (async () => {
      const peer = await connection();
      if (epoch !== generation || hostLink !== link) return peer.close();
      link.peer = peer;
      peer.ondatachannel = event => attach(link, event.channel);
      await peer.setRemoteDescription({ type: 'offer', sdp: offer.sdp });
      const description = await describe(peer, 'answer');
      if (epoch === generation && hostLink === link) {
        await api('signal', { ...description, generation: offer.generation });
      }
    })().catch(error => {
      closeLink(link);
      if (epoch === generation && hostLink === link) callbacks.status(error.message);
    });
  }

  async function poll(epoch) {
    try {
      const { players, signals, phase: next } = await api('poll');
      if (epoch !== generation) return;
      setPhase(next);
      callbacks.players(players);
      if (session.player.host) await syncHost(players, signals, epoch);
      else await syncGuest(signals, epoch);
    } catch (error) {
      if (epoch !== generation) return;
      if (error.status === 410) return end(error.message);
      callbacks.status('Reconnecting to room…');
    }
    if (epoch === generation) timer = setTimeout(() => poll(epoch), interval);
  }

  return {
    async start(action, body, saved) {
      if (active) throw Error('Leave your current room first.');
      // Release the seat if TURN credentials cannot be issued.
      session = saved ?? await api(action, body);
      try {
        if (saved) {
          const resumed = await api('reconnect');
          session.player = resumed.player;
          session.phase = resumed.phase;
        }
        rtc = api('ice');
        await rtc;
      } catch (error) {
        await api('leave').catch(() => {});
        session = null;
        rtc = null;
        throw error;
      }
      active = true;
      lastRetry = -Infinity;
      callbacks.started(session);
      setPhase(session.phase);
      poll(++generation);
      return session;
    },
    leave(keepalive = false) {
      if (!session) return;
      api('leave', {}, session.key, keepalive).catch(() => {});
      end();
    },
    get canLaunch() {
      return active && phase === 'started' && (session.player.host || (hostLink?.channel?.readyState === 'open' &&
        lastState && performance.now() - lastState < 3000));
    },
    connected(id) {
      return !!connected(id ? peers.get(id) : hostLink);
    },
    setReady(ready) {
      if (!connected(hostLink)) throw Error('Wait for the host connection.');
      return api('ready', { ready });
    },
    async begin() {
      const epoch = generation;
      const result = await api('start');
      if (epoch === generation) setPhase(result.phase);
    },
    input(type, data = {}) {
      const message = { ...data, type };
      if (type === 'aim') message.id = ++nextAim;
      if (session?.player.host) return callbacks.input(session.player, message);
      if (send(hostLink, message)) return { id: message.id };
      return null;
    },
    publish(day, shots, economy, now) {
      if (!active || !session.player.host || now - lastPublish < 60) return;
      lastPublish = now;
      const current = shots.map(({ id, position, owner }) => ({ id, position, owner }));
      for (const link of peers.values()) {
        for (let offset = 0; offset < current.length || offset === 0; offset += snapshotChunk) {
          if (!send(link, { type: 'state', day, part: offset / snapshotChunk,
            final: offset + snapshotChunk >= current.length,
            economy: offset === 0 ? economy : undefined,
            shots: current.slice(offset, offset + snapshotChunk) })) break;
        }
      }
    },
    event(event) {
      for (const link of peers.values()) send(link, { type: 'flight-event', event });
    },
  };
}
