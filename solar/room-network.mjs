const interval = 750;
const chunkSize = 80;

export function createNetwork(origin, callbacks) {
  let session, socket, timer, parts;
  let players = [];
  let authenticated = false;
  let connecting = false;
  let phase = 'waiting';
  let epoch = 0;
  let nextAim = 0;
  let lastState = -Infinity;
  let lastPublish = -Infinity;

  async function api(action, body = {}, key = session?.key, keepalive = false) {
    const response = await fetch(new URL('/api/rooms/' + action, origin), {
      method: 'POST', headers: { 'Content-Type': 'application/json',
        ...(key ? { Authorization: 'Bearer ' + key } : {}) },
      body: JSON.stringify(body), cache: 'no-store', keepalive, signal: AbortSignal.timeout(8000),
    });
    const json = await response.json();
    if (!response.ok) throw Object.assign(Error(json.error), { status: response.status });
    return json;
  }

  function send(packet) {
    if (!authenticated || socket?.readyState !== WebSocket.OPEN) return false;
    if (socket.bufferedAmount > 262144) { socket.close(); return false; }
    socket.send(JSON.stringify(packet));
    return true;
  }

  function setPhase(next) {
    if (next !== 'started' || phase === next) return;
    phase = next;
    callbacks.begin(session.player.host ? 'host' : 'guest');
  }

  function end(reason) {
    epoch++;
    clearTimeout(timer);
    session = null;
    socket?.close();
    socket = null;
    authenticated = false;
    connecting = false;
    parts = null;
    players = [];
    phase = 'waiting';
    nextAim = 0;
    lastState = lastPublish = -Infinity;
    callbacks.ended(reason);
  }

  function receive(packet) {
    if (packet.type === 'authenticated') {
      authenticated = true;
      callbacks.connection();
      if (phase === 'started' && session.player.host) callbacks.status('Hosting room');
      return;
    }
    if (!authenticated) return;
    if (session.player.host) {
      if (phase !== 'started' || packet.type !== 'input') return;
      const response = callbacks.input(packet.player, packet.message);
      if (response) send({ type: 'output', to: packet.player.id, message: response });
    } else if (packet.type === 'state' && Array.isArray(packet.shots) && Number.isFinite(packet.day)) {
      if (packet.part === 0) parts = { day: packet.day, shots: [], economy: packet.economy, next: 0 };
      if (!parts || parts.day !== packet.day || parts.next !== packet.part) return;
      parts.next++;
      parts.shots.push(...packet.shots);
      if (packet.final) {
        lastState = performance.now();
        callbacks.state(parts.day, parts.shots, parts.economy);
        if (phase === 'started') callbacks.status('Connected to host');
        parts = null;
      }
    } else if (packet.type === 'aim-accepted') callbacks.aimAccepted(packet.id, packet.snapshot);
    else if (packet.type === 'launch-denied') callbacks.launchDenied(packet.cost);
    else if (packet.type === 'flight-event') callbacks.event(packet.event);
  }

  async function connect(run, resume) {
    connecting = true;
    try {
      if (resume && !session.player.host) {
        const result = await api('reconnect');
        if (run !== epoch) return;
        session.player = result.player;
        setPhase(result.phase);
      }
      const url = new URL('/api/rooms/socket', origin);
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
      const link = new WebSocket(url);
      socket = link;
      link.onopen = () => { if (socket === link) link.send(JSON.stringify({ type: 'auth', key: session.key })); };
      link.onmessage = event => { if (socket === link) receive(JSON.parse(event.data)); };
      link.onclose = () => {
        if (socket !== link) return;
        socket = null;
        authenticated = false;
        parts = null;
        lastState = -Infinity;
        callbacks.connection();
        callbacks.status('Reconnecting to room…');
      };
    } catch (error) {
      if (run !== epoch) return;
      if (error.status === 410) end(error.message);
      else callbacks.status('Reconnecting to room…');
    } finally {
      if (run === epoch) connecting = false;
    }
  }

  async function poll(run) {
    try {
      const data = await api('poll');
      if (run !== epoch) return;
      setPhase(data.phase);
      for (const old of players) {
        if (!data.players.some(player => player.id === old.id && player.generation === old.generation)) {
          callbacks.forget(old.id);
        }
      }
      players = data.players;
      callbacks.players(players);
      if (!socket && !connecting) connect(run, true);
      if (!session.player.host && phase === 'started' &&
          (!players.some(player => player.host && player.connected) || performance.now() - lastState > 5000)) {
        callbacks.status('Host disconnected. Waiting to reconnect…');
      }
    } catch (error) {
      if (run !== epoch) return;
      if (error.status === 410) return end(error.message);
      callbacks.status('Reconnecting to room…');
    }
    if (run === epoch) timer = setTimeout(() => poll(run), interval);
  }

  return {
    async start(action, body, saved) {
      if (session) throw Error('Leave your current room first.');
      session = saved ?? await api(action, body);
      if (saved) {
        try {
          const result = await api('reconnect');
          session.player = result.player;
          session.phase = result.phase;
        } catch (error) { session = null; throw error; }
      }
      callbacks.started(session);
      setPhase(session.phase);
      const run = ++epoch;
      connect(run, false);
      poll(run);
      return session;
    },
    leave(keepalive = false) {
      if (!session) return;
      api('leave', {}, session.key, keepalive).catch(() => {});
      end();
    },
    get canLaunch() {
      return authenticated && phase === 'started' && (session.player.host || performance.now() - lastState < 3000);
    },
    connected(id) {
      return authenticated && players.some(player => player.connected && (id ? player.id === id : player.host));
    },
    setReady(ready) {
      if (!this.connected()) throw Error('Wait for the host connection.');
      return api('ready', { ready });
    },
    async begin() {
      const run = epoch;
      const result = await api('start');
      if (run === epoch) setPhase(result.phase);
    },
    input(type, data = {}) {
      const message = { ...data, type };
      if (type === 'aim') message.id = ++nextAim;
      if (session?.player.host) return callbacks.input(session.player, message);
      return send({ type: 'input', message }) ? { id: message.id } : null;
    },
    publish(day, shots, economy, now) {
      if (!authenticated || !session.player.host || now - lastPublish < 60 ||
          !players.some(player => !player.host && player.connected)) return;
      lastPublish = now;
      const current = shots.map(({ id, position, owner, durability }) => ({ id, position, owner, durability }));
      for (let offset = 0; offset < current.length || offset === 0; offset += chunkSize) {
        const message = { type: 'state', day, part: offset / chunkSize,
          final: offset + chunkSize >= current.length, economy: offset === 0 ? economy : undefined,
          shots: current.slice(offset, offset + chunkSize) };
        if (!send({ type: 'output', message })) break;
      }
    },
    event(event) { send({ type: 'output', message: { type: 'flight-event', event } }); },
  };
}
