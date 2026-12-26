import { createEncounter, shotParameters, clamp, normalize, direction, leadShot, segmentHitsCircle, damage } from './model.mjs';

export const roles=['helm','gunner-1','gunner-2','gunner-3','carpenter'];
export const colors=['#62b9ff','#ffcc79','#d4a4ff','#9add9c','#ff8fa9'];
const validNumber=v=>typeof v==='number'&&Number.isFinite(v);
const neutral=()=>({x:0,y:0,until:0});
const botColor='#b6d7d2';
const safeName=v=>typeof v==='string'?v.trim().slice(0,24):'';
export function createRoomCore({secret,makeInvite,RoomError,clock=()=>Date.now(),maxRooms=64,countdownMs=5000,roomLifetimeMs=7200000,encounterFactory=createEncounter}={}) {
  const rooms=new Map(), sessions=new Map();
  const validCrew=r=>r.players.length>0&&r.players.some(p=>p.role==='helm'&&p.link)&&
    r.players.every(p=>p.role&&p.ready&&p.link);
  function destroy(r) {
    rooms.delete(r.invite);
    for(const p of [r.display,...r.players]) {sessions.delete(p.key);p.link?.close();}
  }
  function prune() {const now=clock();for(const r of rooms.values()) {
    if(now-r.created>roomLifetimeMs || (now-r.created>60000 && ![r.display,...r.players].some(p=>p.link) && now-r.lastActive>60000)) destroy(r);
  }}
  function create(origin) {
    prune();if(rooms.size>=maxRooms) throw new RoomError(429,'Room capacity reached.');
    const invite=secret(),key=secret(),now=clock();
    const display={key,id:'display',link:null};
    const room={invite,display,players:[],phase:'lobby',deadline:0,created:now,lastActive:now,game:null,input:neutral(),aims:new Map(),gunnerBots:[]};
    rooms.set(invite,room);sessions.set(key,{room,member:display});
    return {key,invite,...makeInvite(origin,invite)};
  }
  function join(body) {
    prune();const room=rooms.get(body.invite),name=safeName(body.name);
    if(!room) throw new RoomError(410,'Room expired.');
    if(!name) throw new RoomError(400,'Enter a display name.');
    if(room.phase!=='lobby'&&room.phase!=='countdown') throw new RoomError(409,'Encounter has started.');
    if(room.players.length>=5) throw new RoomError(409,'Crew is full.');
    const key=secret(),id=secret(),color=colors.find(c=>!room.players.some(p=>p.color===c));
    const role=roles.find(r=>!room.players.some(p=>p.role===r));
    const member={key,id,name,color,role,ready:false,link:null,joined:clock(),lastSeen:clock()};
    room.players.push(member);room.lastActive=clock();room.phase='lobby';room.deadline=0;
    sessions.set(key,{room,member});return {key,id};
  }
  function snapshot(room, member) {
    const g=room.game, now=clock();
    const players=room.players.map(({id,name,color,role,ready,link})=>({id,name,color,role,ready,connected:!!link}));
    const state={type:'state',phase:room.phase,players,you:member.id,remaining:Math.max(0,room.deadline-now),
      bots:roles.filter(role=>!players.some(p=>p.role===role)&&role!=='helm')};
    if(member===room.display) state.invite=room.invite;
    if(g) {
      state.ship={...g.ship};state.elapsed=g.time;state.goal=g.course.goal;
      if(member.role?.startsWith("gunner-"))state.weapon=g.weaponStatus(member.id);
      if(member===room.display) {
        const visible=c=>Math.hypot(c.x-g.ship.x,c.z-g.ship.z)<=g.ship.sight+(c.r??0);
        state.bounds={left:g.course.left,right:g.course.right,start:g.course.start,end:g.course.end};
        state.reefs=g.course.reefs.filter(visible);
        state.shots=g.shots.filter(visible);
        state.mines=g.mines.filter(visible);
        state.enemies=g.enemies.filter(visible).map(({id,type,x,z,heading,speed,hp,maxHp,r,active})=>({id,type,x,z,heading,speed,hp,maxHp,r,active}));
        state.explosions=g.explosions.filter(visible);
        state.aims=[...room.aims].map(([id,a])=>({id,color:(room.players.find(p=>p.id===id)??room.gunnerBots.find(p=>p.id===id))?.color,angle:a.angle,power:a.power,range:shotParameters(a.power,g.config).range}));
      }
    }
    return state;
  }
  // Shared role-command path for authenticated humans and server-owned bots.
  function gunnerCommand(room,member,packet,now){
    if(room.phase!=='playing'||!member.role?.startsWith('gunner-'))return false;
    if(packet.type==='cancel'){room.aims.delete(member.id);return true;}
    if((packet.type!=='aim'&&packet.type!=='fire')||!validNumber(packet.angle)||!validNumber(packet.power))return false;
    const angle=normalize(packet.angle),power=clamp(packet.power,0,1);
    if(packet.type==='aim'){room.aims.set(member.id,{angle,power,until:now+1000});return true;}
    if(!room.aims.has(member.id)||room.aims.get(member.id).until<=now)return false;
    room.aims.delete(member.id);
    return room.game.fire(member.id,member.color,angle,power);
  }
  function startBots(room){
    room.gunnerBots=room.game.course.gunnerBots===true?roles.filter(role=>role.startsWith('gunner-')&&!room.players.some(p=>p.role===role))
      .map(role=>({id:'bot:'+role,role,color:botColor,reaction:.45+.12*(Number(role.at(-1))-1),pending:null})):[];
  }
  function cancelBots(room){
    for(const bot of room.gunnerBots){bot.pending=null;room.aims.delete(bot.id);}
  }
  function botAim(room,bot,target){
    const g=room.game,ship=g.ship;
    const visible=c=>Math.hypot(c.x-ship.x,c.z-ship.z)<=ship.sight+(c.r??0);
    if(!target||!visible(target))return null;
    let reserved=0;
    for(const other of room.gunnerBots)if(other!==bot&&other.pending?.targetId===target.id)reserved+=damage(g.config.shotDamage,target.attrs.armor);
    for(const shot of g.shots)if(shot.botTargetId===target.id)reserved+=damage(shot.damage,target.attrs.armor);
    if(reserved>=target.hp)return null;
    const aim=leadShot(ship,target,g.config);
    if(!aim)return null;
    const d=direction(aim.angle),offset=g.config.radius+.1,x=ship.x+d.x*offset,z=ship.z+d.z*offset;
    if([...g.course.reefs,...g.mines].some(c=>visible(c)&&segmentHitsCircle(x,z,aim.x-x,aim.z-z,c)))return null;
    return aim;
  }
  function updateBots(room,now){
    const g=room.game;
    for(const bot of room.gunnerBots){
      if(g.weaponStatus(bot.id).remaining>0)continue;
      let target=g.enemies.find(e=>e.id===bot.pending?.targetId),aim=botAim(room,bot,target);
      if(!aim){
        if(bot.pending)gunnerCommand(room,bot,{type:'cancel'},now);
        bot.pending=null;
        // Deterministic nearest viable target. Reserve a pending shot as soon as aiming begins.
        const candidates=[...g.enemies].sort((a,b)=>Math.hypot(a.x-g.ship.x,a.z-g.ship.z)-Math.hypot(b.x-g.ship.x,b.z-g.ship.z)||a.id-b.id);
        for(const e of candidates){aim=botAim(room,bot,e);if(aim){target=e;break;}}
        if(!aim)continue;
        bot.pending={targetId:target.id,fireAt:g.time+bot.reaction};
      }
      gunnerCommand(room,bot,{type:'aim',...aim},now);
      if(g.time+1e-8>=bot.pending.fireAt){
        if(gunnerCommand(room,bot,{type:'fire',...aim},now))g.shots.at(-1).botTargetId=target.id;
        bot.pending=null;
      }
    }
  }
  function connect(key,link) {
    prune();const session=sessions.get(key);
    if(!session) throw new RoomError(410,'Session expired.');
    const {room,member}=session;
    if(member.link&&member.link!==link) member.link.close();
    member.link=link;member.lastSeen=clock();room.lastActive=clock();
    let budget=60, last=clock();
    const active=()=>member.link===link&&rooms.has(room.invite);
    const error=message=>link.send({type:'error',message});
    function receive(packet) {
      if(!active()||!packet||typeof packet!=='object'||Array.isArray(packet))return;
      const now=clock();budget=Math.min(60,budget+Math.max(0,now-last)*.045);last=now;
      if(budget<1)return;budget--;room.lastActive=now;member.lastSeen=now;
      if(member===room.display)return;
      const lobby=room.phase==='lobby'||room.phase==='countdown';
      if(packet.type==='role'&&lobby) {
        if(!roles.includes(packet.role)||room.players.some(p=>p!==member&&p.role===packet.role))return error('Role unavailable.');
        member.role=packet.role;member.ready=false;
      } else if(packet.type==='ready'&&lobby&&typeof packet.ready==='boolean') member.ready=packet.ready;
      else if(room.phase==='playing') {
        if(packet.type==='helm'&&member.role==='helm'&&validNumber(packet.x)&&validNumber(packet.y)) {
          room.input={x:clamp(packet.x,-1,1),y:clamp(packet.y,-1,1),until:now+500};
        } else gunnerCommand(room,member,packet,now);
      }
    }
    function disconnect() {
      if(!active())return;
      member.link=null;member.lastSeen=clock();room.lastActive=clock();
      if(member===room.display)return;
      if(room.phase==='lobby'||room.phase==='countdown')member.ready=false;
      room.aims.delete(member.id);
      if(member.role==='helm') {room.input=neutral();if(room.phase==='playing'){room.phase='paused';room.aims.clear();cancelBots(room);}}
    }
    return {receive,disconnect};
  }
  function tick(dt=1/30,broadcast=true) {
    prune();const now=clock();
    for(const r of rooms.values()) {
      if(r.phase==='lobby'||r.phase==='countdown') {
        // Expire abandoned lobby seats, preserving reconnect ability during a short grace period.
        for(const p of [...r.players]) if(!p.link&&now-p.lastSeen>30000) {
          r.players.splice(r.players.indexOf(p),1);sessions.delete(p.key);
        }
        if(!validCrew(r)){r.phase='lobby';r.deadline=0;}
        else if(r.phase==='lobby'){r.phase='countdown';r.deadline=now+countdownMs;}
        else if(now>=r.deadline){r.phase='playing';r.deadline=0;r.game=encounterFactory();r.input=neutral();startBots(r);}
      } else if(r.phase==='paused'&&r.players.some(p=>p.role==='helm'&&p.link)) {
        r.phase='playing';r.input=neutral();r.aims.clear();
      } else if(r.phase==='playing') {
        if(r.input.until<=now)r.input=neutral();
        for(const [id,a] of r.aims)if(a.until<=now)r.aims.delete(id);
        r.game.step(r.input,dt);
        if(r.game.phase!=='playing'){r.phase=r.game.phase;r.aims.clear();cancelBots(r);r.input=neutral();}
        else updateBots(r,now);
      }
      if(broadcast)for(const p of [r.display,...r.players])p.link?.send(snapshot(r,p));
    }
  }
  return {create,join,connect,tick};
}
