import {roles,botColor} from './crew.mjs';
import {weaponType,gunnerCommand} from './crew-controls.mjs';
import {direction,normalize,segmentCircleEntry} from './geometry.mjs';
import {weaponProfile} from './attributes.mjs';
import {leadMortar,mortarSalvo,damage} from './ballistics.mjs';

// Bots submit the same validated commands as humans. Reservations and reaction
// times belong here, not in the weapon or room transport implementations.
export function startBots(room){
  room.gunnerBots=room.game.course.gunnerBots===true?roles.filter(role=>role.startsWith('gunner-')&&!room.players.some(p=>p.role===role))
    .map(role=>({id:'bot:'+role,role,bot:true,color:botColor,reaction:.45+.12*(Number(role.at(-1))-1),pending:null})):[];
  room.harpoonBot=room.game.course.harpoonBots===true&&!room.players.some(p=>p.role==='harpooner')?{id:'bot:harpooner',role:'harpooner',bot:true,color:botColor}:null;
}
export function cancelBots(room){
  for(const bot of room.gunnerBots){bot.pending=null;room.aims.delete(bot.id);}
  if(room.harpoonBot)room.aims.delete(room.harpoonBot.id);
}
function botAim(room,bot,target){
  const g=room.game,ship=g.ship;
  const visible=c=>Math.hypot(c.x-ship.x,c.z-ship.z)<=ship.sight+(c.r??0);
  if(!target||!visible(target))return null;
  let reserved=0;
  for(const other of room.gunnerBots)if(other!==bot&&other.pending?.kind!=='mine'&&other.pending?.targetId===target.id){const w=weaponProfile(weaponType(room,other),g.config,other.id);reserved+=(w.salvoCount??1)*damage(w.shotDamage,target.attrs.armor);}
  for(const shot of g.shots)if(shot.botTargetId===target.id)reserved+=damage(shot.damage,target.attrs.armor);
  if(reserved>=target.hp)return null;
  const aim=leadMortar(ship,target,g.config,bot.id,weaponType(room,bot));
  if(!aim||aim.x<g.course.left||aim.x>g.course.right||aim.z<g.course.end||aim.z>g.course.start)return null;
  return aim;
}
// Identify the connected blast cluster at the actual predicted landing point.
function mineAim(room,bot,target){
  const g=room.game,ship=g.ship,w=weaponProfile(weaponType(room,bot),g.config,bot.id);
  if(!target||target.deployed||(!g.course.clearMines&&!target.rewardCache)||!w.blastRadius)return null;
  const dx=target.x-ship.x,dz=target.z-ship.z,d=direction(ship.heading);
  const forward=dx*d.x+dz*d.z,lateral=Math.abs(dx*d.z-dz*d.x);
  if(forward<=0||lateral>2.5||Math.hypot(dx,dz)>ship.sight+target.r)return null;
  const aim=leadMortar(ship,{...target,heading:0,speed:0},g.config,bot.id,weaponType(room,bot));
  if(!aim)return null;
  const landings=mortarSalvo(aim.angle,aim.power,w,g.config.radius+.1);
  const cluster=g.mines.filter(m=>landings.some(p=>Math.hypot(m.x-ship.x-p.x,m.z-ship.z-p.z)<=w.blastRadius+m.r));
  if(!cluster.includes(target))return null;
  const included=new Set(cluster);
  for(let i=0;i<cluster.length;i++)for(const m of g.mines){
    if(!included.has(m)&&Math.hypot(m.x-cluster[i].x,m.z-cluster[i].z)<=g.config.mineChainRadius){included.add(m);cluster.push(m);}
  }
  // Account for remaining reaction time and worst-case travel toward a blast.
  const reaction=bot.pending?.kind==='mine'?Math.max(0,bot.pending.fireAt-g.time):bot.reaction;
  const t=aim.time+reaction,accel=g.config.acceleration,cap=g.config.maxSpeed,up=Math.min(t,Math.max(0,(cap-ship.speed)/accel));
  const travel=ship.speed*up+.5*accel*up*up+cap*(t-up);
  const margin=g.config.radius+.35+travel;
  if(cluster.some(m=>Math.hypot(m.x-ship.x,m.z-ship.z)<=margin+(m.blastRadius??g.config.mineBlastRadius)))return null;
  const reserved=new Set([...room.gunnerBots.filter(b=>b!==bot).flatMap(b=>b.pending?.mineIds??[]),...g.shots.flatMap(s=>s.botMineIds??[])]);
  if(cluster.some(m=>reserved.has(m.id)))return null;
  return {...aim,mineIds:cluster.map(m=>m.id)};
}
export function updateHarpoonBot(room,now){
  const bot=room.harpoonBot,g=room.game;if(!bot||g.weaponStatus(bot.id,'harpoon').remaining>0)return;
  const ship=g.ship,w=weaponProfile('harpoon',g.config,bot.id);
  const reachable=p=>Math.hypot(p.x-ship.x,p.z-ship.z)<=Math.min(w.maxRange,ship.sight)&&!g.obstructed(ship.x,ship.z,p.x,p.z);
  const rank=p=>p.kind==='repair'?(ship.maxHp-ship.hp>=ship.maxHp*.1?0:4):p.kind==='upgrade'?1:p.kind==='gold'?2:3;
  const targets=[...g.pickups.filter(p=>rank(p)<4),...g.enemies].filter(reachable).sort((a,b)=>rank(a)-rank(b)||Math.hypot(a.x-ship.x,a.z-ship.z)-Math.hypot(b.x-ship.x,b.z-ship.z));
  for(const target of targets){
    const d=Math.hypot(target.x-ship.x,target.z-ship.z);
    if(d<g.config.radius+(target.r??0))continue;
    const t=d/w.maxShotSpeed,h=direction(target.heading??0),x=target.x+h.x*(target.speed??0)*t,z=target.z+h.z*(target.speed??0)*t;
    if(!reachable({x,z})||g.mines.some(m=>segmentCircleEntry(ship.x,ship.z,x-ship.x,z-ship.z,m)!==null))continue;
    const angle=normalize(Math.atan2(x-ship.x,ship.z-z)*180/Math.PI);
    gunnerCommand(room,bot,{type:'aim',angle,power:1},now);gunnerCommand(room,bot,{type:'fire',angle,power:1},now);break;
  }
}
export function updateBots(room,now){
  const g=room.game;
  for(const bot of room.gunnerBots){
    if(g.weaponStatus(bot.id,weaponType(room,bot)).remaining>0)continue;
    let kind=bot.pending?.kind??'enemy',target=(kind==='mine'?g.mines:g.enemies).find(e=>e.id===bot.pending?.targetId),aim=kind==='mine'?mineAim(room,bot,target):botAim(room,bot,target);
    if(!aim){
      if(bot.pending)gunnerCommand(room,bot,{type:'cancel'},now);
      bot.pending=null;
      // Deterministic nearest viable target. Reserve a pending shot as soon as aiming begins.
      const candidates=[...g.enemies].sort((a,b)=>Math.hypot(a.x-g.ship.x,a.z-g.ship.z)-Math.hypot(b.x-g.ship.x,b.z-g.ship.z)||a.id-b.id);
      kind='enemy';for(const e of candidates){aim=botAim(room,bot,e);if(aim){target=e;break;}}
      if(!aim&&(g.course.clearMines||g.mines.some(m=>m.rewardCache))){kind='mine';for(const m of [...g.mines].sort((a,b)=>Math.hypot(a.x-g.ship.x,a.z-g.ship.z)-Math.hypot(b.x-g.ship.x,b.z-g.ship.z))){aim=mineAim(room,bot,m);if(aim){target=m;break;}}}
      if(!aim)continue;
      bot.pending={kind,targetId:target.id,fireAt:g.time+bot.reaction,mineIds:aim.mineIds};
    }
    gunnerCommand(room,bot,{type:'aim',...aim},now);
    if(g.time+1e-8>=bot.pending.fireAt){
      const before=g.shots.length;
      if(gunnerCommand(room,bot,{type:'fire',...aim},now))for(const shot of g.shots.slice(before)){if(kind==='mine')shot.botMineIds=aim.mineIds;else shot.botTargetId=target.id;}
      bot.pending=null;
    }
  }
}
