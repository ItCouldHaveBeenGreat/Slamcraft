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

export function createRooms({ now = Date.now, rtcConfig }) {
  const rooms = new Map();
  const sessions = new Map();

  function remove(room, member) {
    sessions.delete(member.key);
    room.members.delete(member.id);
    room.offers.delete(member.id);
    room.answers.delete(member.id);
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

  const profile = ({ id, name, color, host, generation, ready, seen }) =>
    ({ id, name, color, host, generation, ready, online: now() - seen <= offlineAfter });

  function authenticate(key) {
    const member = sessions.get(key);
    if (!member) throw new RoomError(410, 'This room or seat has expired.');
    member.seen = now();
    return member;
  }

  return async function request(action, body, key) {
    sweep();
    if (action === 'status') return { online: true };
    if (action === 'create') {
      if (rooms.size >= 128) throw new RoomError(503, 'All rooms are busy. Try again shortly.');
      const invite = token();
      const room = { invite, phase: 'waiting', expires: now() + roomLifetime * 1000, members: new Map(),
        offers: new Map(), answers: new Map() };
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
      const signals = member.host ? [...room.answers.values()] : [room.offers.get(member.id)].filter(Boolean);
      return { players: [...room.members.values()].map(profile), signals, phase: room.phase };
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
      if (!guests.length || guests.some(guest => !guest.ready || now() - guest.seen > offlineAfter)) {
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
      room.offers.delete(member.id);
      room.answers.delete(member.id);
      return { player: profile(member), phase: room.phase };
    }
    if (action === 'ice') {
      // Coalesce concurrent peer setup and reuse credentials for this room.
      member.ice ??= Promise.resolve().then(rtcConfig).catch(error => {
        member.ice = null;
        throw error;
      });
      return member.ice;
    }
    if (action === 'signal') {
      const guest = member.host ? room.members.get(body.to) : member;
      const kind = member.host ? 'offer' : 'answer';
      if (!guest || guest.host || guest.generation !== body.generation) {
        throw new RoomError(409, 'This connection attempt has expired.');
      }
      if (body.type !== kind || typeof body.sdp !== 'string' || !body.sdp.length || body.sdp.length > 16_384) {
        throw new RoomError(400, 'Invalid connection description.');
      }
      const messages = member.host ? room.offers : room.answers;
      messages.set(guest.id, { from: member.id, generation: guest.generation, type: kind, sdp: body.sdp });
      return {};
    }
    throw new RoomError(404, 'Unknown room operation.');
  };
}
