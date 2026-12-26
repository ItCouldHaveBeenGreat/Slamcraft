import { randomBytes } from 'node:crypto';
import qrcode from 'qrcode-generator';
import { RoomError } from './rooms.mjs';
import { createRoomCore } from '../games/sailing/room-core.mjs';
export { roles, colors } from '../games/sailing/room-core.mjs';

function makeInvite(origin,invite) {
  const url=new URL('/games/sailing/',origin);url.hash='join='+invite;
  const code=qrcode(0,'M');code.addData(url.href);code.make();
  return {url:url.href,qr:code.createDataURL(5,20)};
}
export function createSailingRooms(options={}) {
  return createRoomCore({...options,secret:()=>randomBytes(24).toString('base64url'),makeInvite,RoomError});
}
