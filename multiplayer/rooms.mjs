import { randomBytes } from 'node:crypto';

const colors = ['#7fe9e1', '#ffac74', '#a4a5ff', '#ff91ba',
  '#bde878', '#7ec5ff', '#f8d971', '#e6b1ff'];
const token = () => randomBytes(24).toString('base64url');
const hostGrace = 45_000;
const guestGrace = 30_000;
const offlineAfter = 8000;
export const roomLifetime = 2 * 60 * 60;

export class RoomError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function createRooms({ now = Date.now } = {}) {
  const rooms = new Map();
  const sessions = new Map();

  function remove(room, member) {
    sessions.delete(member.key);
    room.members.delete(member.id);
    member.link?.close();
  }

  function end(room) {
    rooms.delete(room.invite);
    for (const member of room.members.values()) remove(room, member);
  }

  function sweep() {
    const time = now();
    for (const room of rooms.values()) {
      if (time >= room.expires || time - room.host.seen > hostGrace) end(room);
      else for (const member of room.members.values()) {
        if (member.host) continue;
        if (time - member.seen > guestGrace) remove(room, member);
        else if (room.phase === 'waiting' && time - member.seen > offlineAfter) member.ready = false;
      }
    }
  }

  function add(room, name, host) {
    const label = typeof name === 'string' ? name.trim() : '';
    if (!label || label.length > 24) throw new RoomError(400, 'Enter a name of 1–24 characters.');
    const used = new Set([...room.members.values()].map(member => member.color));
    const member = {
      key: token(), id: token(), room, name: label, host, seen: now(),
      generation: 1, color: colors.find(color => !used.has(color)), ready: false,
    };
    room.members.set(member.id, member);
    sessions.set(member.key, member);
    return member;
  }

  const profile = ({ id, name, color, host, generation, ready, seen, link }) =>
    ({ id, name, color, host, generation, ready, online: now() - seen <= offlineAfter, connected: !!link });

  function authenticate(key) {
    const member = sessions.get(key);
    if (!member) throw new RoomError(410, 'This room or seat has expired.');
    member.seen = now();
    return member;
  }

  async function request(action, body, key) {
    sweep();
    if (action === 'status') return { online: true };
    if (action === 'create') {
      if (rooms.size >= 128) throw new RoomError(503, 'All rooms are busy. Try again shortly.');
      const invite = token();
      const room = { invite, phase: 'waiting', expires: now() + roomLifetime * 1000, members: new Map() };
      room.host = add(room, body.name, true);
      rooms.set(invite, room);
      return { invite, key: room.host.key, player: profile(room.host), hostId: room.host.id, phase: room.phase };
    }
    if (action === 'join') {
      const room = rooms.get(body.invite);
      if (!room) throw new RoomError(410, 'This invite has expired.');
      if (room.phase !== 'waiting') throw new RoomError(409, 'This game has already started.');
      if (now() - room.host.seen > offlineAfter) throw new RoomError(409, 'The host is temporarily offline.');
      if (room.members.size >= colors.length) throw new RoomError(409, 'This room is full.');
      const member = add(room, body.name, false);
      return { invite: room.invite, key: member.key, player: profile(member), hostId: room.host.id, phase: room.phase };
    }
    const member = authenticate(key);
    const room = member.room;
    if (action === 'poll') {
      return { players: [...room.members.values()].map(profile), phase: room.phase };
    }
    if (action === 'ready') {
      if (member.host) throw new RoomError(403, 'The host uses Start Game.');
      if (room.phase !== 'waiting') throw new RoomError(409, 'This game has already started.');
      if (typeof body.ready !== 'boolean') throw new RoomError(400, 'Choose a ready status.');
      member.ready = body.ready;
      return { player: profile(member) };
    }
    if (action === 'start') {
      if (!member.host) throw new RoomError(403, 'Only the host can start the game.');
      if (room.phase === 'started') return { phase: room.phase };
      const guests = [...room.members.values()].filter(player => !player.host);
      if (!member.link || !guests.length || guests.some(guest => !guest.link || !guest.ready || now() - guest.seen > offlineAfter)) {
        throw new RoomError(409, 'Wait for every guest to be ready.');
      }
      room.phase = 'started';
      return { phase: room.phase };
    }
    if (action === 'leave') {
      if (member.host) end(room);
      else remove(room, member);
      return {};
    }
    if (action === 'reconnect' && !member.host) {
      member.generation++;
      if (room.phase === 'waiting') member.ready = false;
      const old = member.link;
      member.link = null;
      old?.close();
      return { player: profile(member), phase: room.phase };
    }
    throw new RoomError(404, 'Unknown room operation.');
  }

  request.connect = (key, link) => {
    sweep();
    const member = authenticate(key);
    const room = member.room;
    const old = member.link;
    member.link = link;
    old?.close();
    let windowStart = now();
    let count = 0;
    return {
      receive(packet) {
        if (!sessions.has(key) || member.link !== link || room.phase !== 'started') return;
        if (now() - windowStart >= 1000) { windowStart = now(); count = 0; }
        if (++count > (member.host ? 240 : 24)) return;
        const message = packet?.message;
        if (!member.host) {
          if (packet?.type === 'input' && ['aim', 'launch'].includes(message?.type)) {
            room.host.link?.send({ type: 'input', player: profile(member), message });
          }
          return;
        }
        if (packet?.type !== 'output') return;
        if (['aim-accepted', 'launch-denied'].includes(message?.type)) {
          const guest = room.members.get(packet.to);
          if (guest && !guest.host) guest.link?.send(message);
        } else if (['state', 'flight-event'].includes(message?.type)) {
          for (const guest of room.members.values()) if (!guest.host) guest.link?.send(message);
        }
      },
      disconnect() {
        if (member.link !== link) return;
        member.link = null;
        if (!member.host && room.phase === 'waiting') member.ready = false;
      },
    };
  };
  return request;
}
