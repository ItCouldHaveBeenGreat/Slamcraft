import {clamp,normalize} from './geometry.mjs';
import {specialWeapons,weaponProfile,isGuided} from './attributes.mjs';
import {weaponRole,validNumber,defaultWeapon} from './crew.mjs';

export function weaponType(room,member){
  if(room.seats?.[member.role])return room.seats[member.role].weapon;
  const type=room.game?.course.weaponsByRole?.[member.role];
  return !member.bot&&Object.hasOwn(specialWeapons,type)?type:defaultWeapon(member.role);
}
export function laserCharge(g,a,w,now){return a?.weapon==='laser'&&a.until>now&&a.chargeStarted!==null?clamp((g.time-a.chargeStarted)/w.chargeTime,0,1):0;}
// Shared role-command path for authenticated humans and server-owned bots.
export function gunnerCommand(room,member,packet,now){
  if(room.phase!=='playing'||!weaponRole(member.role))return false;
  const weapon=weaponType(room,member),g=room.game;
  if(packet.type==='cancel'){room.aims.delete(member.id);g.clearTorpedoInput(member.id);return true;}
  if(packet.type==='torpedo')return isGuided(weapon)&&validNumber(packet.x)&&validNumber(packet.y)&&g.steerTorpedo(member.id,packet.x,packet.y);
  if(weapon==='torpedo')return packet.type==='launch'&&g.launchTorpedo(member.id,member.color);
  if(weapon==='rapid'){
    if(packet.type!=='hold'||!validNumber(packet.angle))return false;
    const angle=normalize(packet.angle);
    room.aims.set(member.id,{angle,power:1,weapon,auto:true,until:now+500});
    g.fire(member.id,member.color,angle,1,weapon);return true;
  }
  if((packet.type!=='aim'&&packet.type!=='fire')||!validNumber(packet.angle)||!validNumber(packet.power))return false;
  const angle=normalize(packet.angle),power=clamp(packet.power,0,1);
  if(weapon==='laser'){
    const prior=room.aims.get(member.id),w=weaponProfile(weapon,g.config,member.id);
    if(packet.type==='aim'){
      if(power<=.02){room.aims.delete(member.id);return true;}
      const ready=g.weaponStatus(member.id,weapon).remaining===0;
      const chargeStarted=ready?(prior?.weapon==='laser'&&prior.until>now&&prior.chargeStarted!==null?prior.chargeStarted:g.time):null;
      room.aims.set(member.id,{angle,power:1,weapon,chargeStarted,until:now+1000});return true;
    }
    room.aims.delete(member.id);
    if(power<=.02)return false;
    return g.fire(member.id,member.color,angle,laserCharge(g,prior,w,now),weapon);
  }
  if(packet.type==='aim'){room.aims.set(member.id,{angle,power,weapon,until:now+1000});return true;}
  if(!room.aims.has(member.id)||room.aims.get(member.id).until<=now)return false;
  room.aims.delete(member.id);
  return g.fire(member.id,member.color,angle,power,weapon);
}
