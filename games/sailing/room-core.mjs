import { createEncounter, defaults, courseFor, direction, normalizeHelmVector, directionalHelmInput, shotParameters, mortarSalvo, clamp, normalize, leadMortar, damage, specialWeapons, weaponProfile, segmentCircleEntry } from './model.mjs';

import {makeSeat,draw,apply,runConfig,sharedHull} from './upgrades.mjs';

export const roles=['helm','gunner-1','gunner-2','gunner-3','harpooner'];
export const colors=['#ff5829','#ffe15a','#ff668e','#c39bff','#b8f35a'];
const weaponRole=role=>role==='harpooner'||role?.startsWith('gunner-');
const validNumber=v=>typeof v==='number'&&Number.isFinite(v);
const neutral=()=>({x:0,y:0,until:0});
const botColor='#b6d7d2';
const safeName=v=>typeof v==='string'?v.trim().slice(0,24):'';
const sinkingMs=5000;
export function createRoomCore({secret,makeInvite,RoomError,clock=()=>Date.now(),maxRooms=64,countdownMs=5000,roomLifetimeMs=7200000,encounterFactory,progression=!encounterFactory,rng=Math.random,debriefMs=8000,celebrationMs=3000,victoryMs=5000,itineraries={chase:['chase','minefield','battle'],battle:['battle','chase','minefield'],minefield:['minefield','chase','battle']}}={}) {
  const factory=encounterFactory??((mode,config)=>createEncounter(config,courseFor(mode)));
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
  function create(origin,encounter='chase') {
    if(!Object.hasOwn(itineraries,encounter))throw new RoomError(400,'Unknown encounter.');
    prune();if(rooms.size>=maxRooms) throw new RoomError(429,'Room capacity reached.');
    const invite=secret(),key=secret(),now=clock();
    const display={key,id:'display',link:null};
    const itinerary=[...itineraries[encounter]];
    const room={invite,display,encounter,itinerary,players:[],phase:'lobby',deadline:0,created:now,lastActive:now,game:null,input:neutral(),aims:new Map(),gunnerBots:[],harpoonBot:null,round:1,seats:null,drafts:null,rollSerial:0,reports:[],encounterSerial:0,goUntil:0};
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
    room.players.push(member);room.lastActive=clock();room.phase='lobby';room.deadline=0;room.game=null;room.seats=null;
    sessions.set(key,{room,member});return {key,id};
  }
  function weaponType(room,member){
    if(room.seats?.[member.role])return room.seats[member.role].weapon;
    const type=room.game?.course.weaponsByRole?.[member.role];
    return !member.bot&&Object.hasOwn(specialWeapons,type)?type:member.role==='harpooner'?'harpoon':'mortar';
  }
  function laserCharge(g,a,w,now){return a?.weapon==='laser'&&a.until>now&&a.chargeStarted!==null?clamp((g.time-a.chargeStarted)/w.chargeTime,0,1):0;}
  function snapshot(room, member) {
    const g=room.game, now=clock();
    const players=room.players.map(({id,name,color,role,ready,link})=>({id,name,color,role,ready,connected:!!link}));
    const state={type:'state',phase:room.phase,encounter:room.encounter,players,you:member.id,remaining:Math.max(0,room.deadline-now),
      encounterSerial:room.encounterSerial,bots:roles.filter(role=>!players.some(p=>p.role===role)&&role!=='helm')};
    if(room.phase==='sinking')state.sinking={duration:sinkingMs,elapsed:Math.max(0,sinkingMs-state.remaining)};
    if(member===room.display) state.invite=room.invite;
    if(progression){state.round=room.round;state.roundTotal=room.itinerary.length;}
    if(room.phase==='next')state.nextEncounter=room.encounter;
    if(room.phase==='playing')state.goRemaining=Math.max(0,room.goUntil-now);
    if(room.phase==='celebrating'||room.phase==='triumph'){
      const duration=room.phase==='triumph'?victoryMs:celebrationMs;
      state.celebration={duration,elapsed:Math.max(0,duration-state.remaining)};
    }
    if(room.reports.length){
      state.report=room.reports.at(-1);
      state.voyage=voyageReport(room.reports);
    }
    if(room.seats){state.round=room.round;state.upgrades=Object.values(room.seats).map(({role,history,bot})=>({role,history,bot,remaining:room.drafts?.[role]?.remaining??0}));}
    if(room.phase==='debrief')state.reward=room.reward;
    if(room.drafts){state.reward=room.reward;state.nextHull=sharedHull(room.seats);if(member!==room.display)state.draft=room.drafts[member.role];}
    if(g) {
      state.ship={...g.ship};state.hullArmor=g.config.armor;state.hullRegeneration=g.config.regeneration??0;state.elapsed=g.time;state.goal=g.goal;state.objective=g.objective;state.pursuit=g.pursuit;state.collected=g.collected;state.pickupTotal=g.collected+g.pickups.filter(p=>p.kind==='upgrade').length;state.gold=room.reports.filter(report=>report.round!==room.round).reduce((total,report)=>total+(report.gold??0),0)+g.gold;
      if(g.config.treasureSpotter)state.treasures=g.pickups.map(({id,x,z})=>({id,x,z}));
      if(weaponRole(member.role)){const type=weaponType(room,member);state.weapon=g.weaponStatus(member.id,type);if(type==='laser')state.weapon.charge=laserCharge(g,room.aims.get(member.id),weaponProfile(type,g.config,member.id),now);}
      if(member===room.display) {
        const visible=c=>Math.hypot(c.x-g.ship.x,c.z-g.ship.z)<=g.ship.sight+(c.r??0);
        state.bounds={left:g.course.left,right:g.course.right,start:g.course.start,end:g.course.end};
        state.reefs=g.course.reefs.filter(visible);state.walls=g.walls.filter(visible);state.pickups=g.pickups.filter(visible);
        state.shots=g.shots.filter(visible).map(({profile,input,controlUntil,...shot})=>shot);
        state.mines=g.mines.filter(visible);
        state.enemies=g.enemies.filter(visible).map(({id,type,x,z,heading,speed,hp,maxHp,r,active,burn,cargo})=>({id,type,x,z,heading,speed,hp,maxHp,r,active,cargo,burnStacks:burn?.stacks??0}));
        state.explosions=g.explosions.filter(visible);state.beams=g.beams.filter(visible);
        state.sounds=g.soundEvents.filter(e=>g.time-e.at<=.35&&visible(e));
        state.aims=[...room.aims].map(([id,a])=>{
          const actor=room.players.find(p=>p.id===id)??room.gunnerBots.find(p=>p.id===id)??(room.harpoonBot?.id===id?room.harpoonBot:null),w=weaponProfile(a.weapon,g.config,id);
          return {id,color:actor?.color,angle:a.angle,power:a.power,range:shotParameters(a.power,w).range,
            launchOffset:a.weapon.startsWith('harpoon')?0:g.config.radius+.1,weapon:a.weapon==='heavy-mortar'?'mortar':a.weapon,...(a.weapon==='laser'?{charge:laserCharge(g,a,w,now)}:{}),...(['mortar','heavy-mortar'].includes(a.weapon)?{blastRadius:w.blastRadius,landings:mortarSalvo(a.angle,a.power,w,g.config.radius+.1).map(({x,z})=>({x,z})),coolingDown:g.weaponStatus(id,a.weapon).remaining>0}: {})};
        });
      }
    }
    return state;
  }
  // Shared role-command path for authenticated humans and server-owned bots.
  function gunnerCommand(room,member,packet,now){
    if(room.phase!=='playing'||!weaponRole(member.role))return false;
    const weapon=weaponType(room,member),g=room.game;
    if(packet.type==='cancel'){room.aims.delete(member.id);g.clearTorpedoInput(member.id);return true;}
    if(packet.type==='torpedo')return (weapon==='torpedo'||weapon==='harpoon-ii')&&validNumber(packet.x)&&validNumber(packet.y)&&g.steerTorpedo(member.id,packet.x,packet.y);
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
  function startBots(room){
    room.gunnerBots=room.game.course.gunnerBots===true?roles.filter(role=>role.startsWith('gunner-')&&!room.players.some(p=>p.role===role))
      .map(role=>({id:'bot:'+role,role,bot:true,color:botColor,reaction:.45+.12*(Number(role.at(-1))-1),pending:null})):[];
    room.harpoonBot=room.game.course.harpoonBots===true&&!room.players.some(p=>p.role==='harpooner')?{id:'bot:harpooner',role:'harpooner',bot:true,color:botColor}:null;
  }
  function cancelBots(room){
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
    if(!target||(!g.course.clearMines&&!target.rewardCache)||!w.blastRadius)return null;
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
    const margin=g.config.mineBlastRadius+g.config.radius+.35+travel;
    if(cluster.some(m=>Math.hypot(m.x-ship.x,m.z-ship.z)<=margin))return null;
    const reserved=new Set([...room.gunnerBots.filter(b=>b!==bot).flatMap(b=>b.pending?.mineIds??[]),...g.shots.flatMap(s=>s.botMineIds??[])]);
    if(cluster.some(m=>reserved.has(m.id)))return null;
    return {...aim,mineIds:cluster.map(m=>m.id)};
  }
  function updateHarpoonBot(room,now){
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
  function updateBots(room,now){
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
  function voyageReport(reports){
    const totals={roundsCleared:0,elapsed:0,distance:0,hullHits:0,hullDamage:0,shipsSunk:0,towersDestroyed:0,minesDetonated:0,treasure:0,gold:0,repairs:0,fired:0,hits:0,misses:0,unresolved:0};
    const gunners=new Map();
    for(const report of reports){
      if(report.outcome==='won')totals.roundsCleared++;
      for(const k of Object.keys(totals))if(k!=='roundsCleared')totals[k]+=report[k]??0;
      for(const row of report.gunners){
        if(!gunners.has(row.owner))gunners.set(row.owner,{...row,fired:0,hits:0,misses:0,unresolved:0});
        for(const k of ['fired','hits','misses','unresolved'])gunners.get(row.owner)[k]+=row[k];
      }
    }
    return {...totals,gunners:[...gunners.values()],rounds:reports.map(({round,encounter,outcome,elapsed})=>({round,encounter,outcome,elapsed}))};
  }
  function recordReport(r){
    const report=r.game.report(),crew=[...r.players.filter(p=>weaponRole(p.role)),...r.gunnerBots,...(r.harpoonBot?[r.harpoonBot]:[])];
    report.gunners=crew.map(p=>({...report.gunners.find(row=>row.owner===p.id)??{owner:p.id,fired:0,hits:0,misses:0,unresolved:0},role:p.role,name:p.bot?'Bot':p.name,color:p.color}));
    r.reports.push({...report,round:r.round,encounter:r.encounter,outcome:r.game.phase});
  }
  function finishEncounter(r,now){
    recordReport(r);r.aims.clear();cancelBots(r);r.input=neutral();
    if(r.game.phase==='failed'){r.phase='sinking';r.deadline=now+sinkingMs;return;}
    if(!progression){r.phase=r.game.phase;return;}
    if(r.round>=r.itinerary.length){
      r.reward=null;
      r.phase=victoryMs>0?'triumph':'victory';r.deadline=victoryMs>0?now+victoryMs:0;return;
    }
    if(debriefMs<=0){beginDraft(r);return;}
    r.reward={base:1,pickups:r.game.collected,total:1+r.game.collected};
    if(celebrationMs>0){r.phase='celebrating';r.deadline=now+celebrationMs;}
    else beginDebrief(r,now);
  }
  function beginDebrief(r,now){
    r.phase='debrief';r.deadline=now+debriefMs;
  }
  function prepareEncounter(r){
    if(progression&&!r.seats)r.seats=Object.fromEntries(roles.map(role=>[role,makeSeat(role,!r.players.some(p=>p.role===role))]));
    r.game=factory(r.encounter,r.seats?runConfig(r.seats,r.players):defaults,r.round);
    r.encounterSerial++;r.input=neutral();r.aims.clear();r.drafts=null;r.reward=null;r.gunnerBots=[];r.harpoonBot=null;
  }
  function startEncounter(r,now){
    r.phase='playing';r.deadline=0;r.goUntil=countdownMs>0?now+1000:0;startBots(r);
  }
  function nextRoll(r,role,d){
    d.options=d.remaining?draw(r.seats[role],rng):[];d.rollId=++r.rollSerial;
  }
  function resolveDraft(r,role,id,rollId){
    const d=r.drafts?.[role];if(r.phase!=='upgrading'||!d?.remaining||d.rollId!==rollId||!d.options.some(c=>c.id===id))return false;
    if(!apply(r.seats[role],id))return false;
    d.remaining--;nextRoll(r,role,d);return true;
  }
  function beginDraft(r){
    r.phase='upgrading';r.deadline=0;r.reward={base:1,pickups:r.game.collected,total:1+r.game.collected};r.drafts={};
    for(const [role,seat] of Object.entries(r.seats)){
      const d=r.drafts[role]={remaining:r.reward.total,options:[],rollId:0};nextRoll(r,role,d);
      while(seat.bot&&d.remaining){const c=d.options[Math.min(d.options.length-1,Math.floor(rng()*d.options.length))];resolveDraft(r,role,c.id,d.rollId);}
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
        member.role=packet.role;member.ready=false;if(room.phase==='countdown'){room.phase='lobby';room.game=null;room.seats=null;room.deadline=0;}
      } else if(packet.type==='ready'&&lobby&&typeof packet.ready==='boolean'){member.ready=packet.ready;if(!member.ready&&room.phase==='countdown'){room.phase='lobby';room.game=null;room.seats=null;room.deadline=0;}}
      else if(packet.type==='upgrade'&&room.phase==='upgrading')resolveDraft(room,member.role,packet.cardId,packet.rollId);
      else if(room.phase==='playing') {
        if(['helm','helm-direction'].includes(packet.type)&&member.role==='helm'&&validNumber(packet.x)&&validNumber(packet.y)) {
          const directional=packet.type==='helm-direction';
          room.input={...(directional?normalizeHelmVector(packet.x,packet.y):{x:clamp(packet.x,-1,1),y:clamp(packet.y,-1,1)}),directional,until:now+500};
        } else gunnerCommand(room,member,packet,now);
      }
    }
    function disconnect() {
      if(!active())return;
      member.link=null;member.lastSeen=clock();room.lastActive=clock();
      if(member===room.display)return;
      if(room.phase==='lobby'||room.phase==='countdown')member.ready=false;
      room.aims.delete(member.id);room.game?.clearTorpedoInput(member.id);
      if(member.role==='helm') {room.input=neutral();if(room.phase==='playing'){room.phase='paused';room.aims.clear();room.game.clearTorpedoInput();cancelBots(room);}}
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
        if(!validCrew(r)){r.phase='lobby';r.deadline=0;r.game=null;r.seats=null;}
        else if(r.phase==='lobby'){prepareEncounter(r);r.phase='countdown';r.deadline=now+countdownMs;}
        else if(now>=r.deadline)startEncounter(r,now);
      } else if(r.phase==='sinking'){
        if(now>=r.deadline){r.phase='failed';r.deadline=0;}
      } else if(r.phase==='celebrating'){
        if(now>=r.deadline)beginDebrief(r,now);
      } else if(r.phase==='triumph'){
        if(now>=r.deadline){r.phase='victory';r.deadline=0;}
      } else if(r.phase==='debrief'){
        if(now>=r.deadline)beginDraft(r);
      } else if(r.phase==='upgrading'&&Object.values(r.drafts).every(d=>!d.remaining)){
        r.encounter=r.itinerary[r.round];r.round++;prepareEncounter(r);r.phase='next';r.deadline=now+countdownMs;
      } else if(r.phase==='next'){
        if(!r.players.some(p=>p.role==='helm'&&p.link))r.deadline=now+countdownMs;
        else if(now>=r.deadline)startEncounter(r,now);
      } else if(r.phase==='paused'&&r.players.some(p=>p.role==='helm'&&p.link)) {
        r.phase='playing';r.input=neutral();r.aims.clear();
      } else if(r.phase==='playing') {
        if(r.input.until<=now)r.input=neutral();
        for(const [id,a] of r.aims)if(a.until<=now)r.aims.delete(id);
        r.game.step(r.input.directional?directionalHelmInput(r.game.ship,r.input,dt,r.game.config):r.input,dt);
        if(r.game.phase!=='playing')finishEncounter(r,now);
        else {
          for(const [id,a] of r.aims)if(a.auto){
            const member=r.players.find(p=>p.id===id&&p.link);
            if(member&&weaponType(r,member)==='rapid')r.game.fire(member.id,member.color,a.angle,1,'rapid');
          }
          updateBots(r,now);updateHarpoonBot(r,now);
        }
      }
      if(broadcast)for(const p of [r.display,...r.players])p.link?.send(snapshot(r,p));
    }
  }
  return {create,join,connect,tick};
}
