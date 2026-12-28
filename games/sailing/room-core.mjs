import {createEncounter} from './model.mjs';
import {defaults} from './attributes.mjs';
import {courseFor} from './courses.mjs';
import {clamp} from './geometry.mjs';
import {normalizeHelmVector,directionalHelmInput} from './movement.mjs';
import {roles,colors,validNumber} from './crew.mjs';
import {weaponType,gunnerCommand} from './crew-controls.mjs';
import {startBots,cancelBots,updateBots,updateHarpoonBot} from './crew-bots.mjs';
import {snapshot,recordReport} from './room-snapshot.mjs';
import {redeemGold} from './economy.mjs';
export {roles,colors} from './crew.mjs';

import {makeSeat,draw,apply,runConfig} from './upgrades.mjs';

const neutral=()=>({x:0,y:0,until:0});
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
    const room={invite,display,encounter,itinerary,players:[],phase:'lobby',deadline:0,created:now,lastActive:now,game:null,input:neutral(),aims:new Map(),gunnerBots:[],harpoonBot:null,round:1,seats:null,drafts:null,rewards:null,rollSerial:0,reports:[],encounterSerial:0,goUntil:0};
    rooms.set(invite,room);sessions.set(key,{room,member:display});
    return {key,invite,...makeInvite(origin,invite)};
  }
  function join(body) {
    prune();const room=rooms.get(body.invite),name=safeName(body.name);
    if(!room) throw new RoomError(410,'Room expired.');
    if(!name) throw new RoomError(400,'Enter a display name.');
    if(room.phase!=='lobby'&&room.phase!=='countdown') throw new RoomError(409,'Encounter has started.');
    if(room.players.length>=roles.length) throw new RoomError(409,'Crew is full.');
    const key=secret(),id=secret(),color=colors.find(c=>!room.players.some(p=>p.color===c));
    const role=roles.find(r=>!room.players.some(p=>p.role===r));
    const member={key,id,name,color,role,ready:false,link:null,joined:clock(),lastSeen:clock()};
    room.players.push(member);room.lastActive=clock();room.phase='lobby';room.deadline=0;room.game=null;room.seats=null;
    sessions.set(key,{room,member});return {key,id};
  }
  function finishEncounter(r,now){
    recordReport(r);r.aims.clear();cancelBots(r);r.input=neutral();
    if(r.game.phase==='failed'){r.phase='sinking';r.deadline=now+sinkingMs;return;}
    if(!progression){r.phase=r.game.phase;return;}
    if(r.round>=r.itinerary.length){
      r.rewards=null;
      r.phase=victoryMs>0?'triumph':'victory';r.deadline=victoryMs>0?now+victoryMs:0;return;
    }
    // Settle once on success, before the cosmetic debrief or any draft choices.
    r.rewards=Object.fromEntries(Object.entries(r.seats).map(([role,seat])=>{
      const reward=redeemGold(seat.gold,r.game.gold);seat.gold=reward.carryOver;
      return [role,reward];
    }));
    if(debriefMs<=0){beginDraft(r);return;}
    if(celebrationMs>0){r.phase='celebrating';r.deadline=now+celebrationMs;}
    else beginDebrief(r,now);
  }
  function beginDebrief(r,now){
    r.phase='debrief';r.deadline=now+debriefMs;
  }
  function prepareEncounter(r){
    if(progression&&!r.seats)r.seats=Object.fromEntries(roles.map(role=>[role,makeSeat(role,!r.players.some(p=>p.role===role))]));
    r.game=factory(r.encounter,r.seats?runConfig(r.seats,r.players):defaults,r.round);
    r.encounterSerial++;r.input=neutral();r.aims.clear();r.drafts=null;r.rewards=null;r.gunnerBots=[];r.harpoonBot=null;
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
    r.phase='upgrading';r.deadline=0;r.drafts={};
    for(const [role,seat] of Object.entries(r.seats)){
      const d=r.drafts[role]={remaining:r.rewards[role].total,options:[],rollId:0};nextRoll(r,role,d);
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
      if(broadcast)for(const p of [r.display,...r.players])p.link?.send(snapshot(r,p,now,{progression,sinkingMs,celebrationMs,victoryMs,debriefMs}));
    }
  }
  return {create,join,connect,tick};
}
