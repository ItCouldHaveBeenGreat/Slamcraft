import test from 'node:test';
import assert from 'node:assert/strict';
import {createEncounter} from '../games/sailing/model.mjs';
import {createRoomCore} from '../games/sailing/room-core.mjs';
import {redeemGold} from '../games/sailing/economy.mjs';
import {redemptionProgress} from '../games/sailing/presentation.mjs';
import {createLocalSession} from '../games/sailing/local-session.mjs';

const pickups=(boxes,gold)=>[
  ...Array.from({length:boxes},(_,id)=>({id:'box:'+id,x:0,z:0,kind:'upgrade'})),
  ...Array.from({length:gold},(_,id)=>({id:'gold:'+id,x:0,z:0,kind:'gold'})),
  {id:'repair',x:0,z:0,kind:'repair'}
];
const course=(round)=>({left:-50,right:50,start:50,end:-50,reefs:[],mines:[],goal:{x:0,z:-5,r:1},
  pickups:round===1?pickups(2,5):round===2?pickups(0,5):pickups(1,0)});

test('redemption converts every hundred including completion gold and carries only the remainder',()=>{
  const r=redeemGold(0,250);
  assert.deepEqual(r,{carryIn:0,collectedGold:250,completionGold:100,available:350,spent:300,total:3,carryOver:50});
  assert.equal(redeemGold(r.carryOver,50).total,2);
  assert.equal(redeemGold(0,0).total,1);
  assert.deepEqual(redemptionProgress(r,0),{gold:350,rolls:0,done:false});
  assert.deepEqual(redemptionProgress(r,100),{gold:320,rolls:0,done:false});
  assert.deepEqual(redemptionProgress(r,500),{gold:200,rolls:1,done:false});
  assert.deepEqual(redemptionProgress(r,1000),{gold:50,rolls:3,done:true});
  assert.deepEqual(redemptionProgress(r,8000),{gold:50,rolls:3,done:true});
});

test('individual wallets receive equal shared gold, settle once, survive reconnect and carry into future encounters',()=>{
  let id=0,now=0,g,display,hstate,pstate;
  const core=createRoomCore({secret:()=>String(++id),makeInvite:()=>({}),RoomError:Error,countdownMs:0,debriefMs:2000,celebrationMs:0,victoryMs:0,
    clock:()=>now,rng:()=>0,progression:true,encounterFactory:(_mode,config,round)=>g=createEncounter(config,course(round))});
  const room=core.create(),helm=core.join({invite:room.invite,name:'Helm'}),gun=core.join({invite:room.invite,name:'Gunner'});
  const connect=(member,send)=>core.connect(member.key,{send:s=>send(structuredClone(s)),close(){}});
  connect(room,s=>display=s);const h=connect(helm,s=>hstate=s);let p=connect(gun,s=>pstate=s);
  const tick=(ms=0)=>{now+=ms;core.tick();};
  h.receive({type:'ready',ready:true});p.receive({type:'ready',ready:true});tick();tick();tick();
  assert.equal(display.phase,'playing');assert.equal(display.collected,2);assert.equal(g.gold,250);
  assert.equal(hstate.gold,250);assert.equal(pstate.gold,250);assert.ok(display.upgrades.every(s=>s.gold===250));
  const finish=()=>{Object.assign(g.ship,g.goal);tick();};
  finish();assert.equal(display.phase,'debrief');assert.deepEqual(display.reward,redeemGold(0,250));assert.equal(display.redemptionElapsed,0);
  assert.equal(hstate.gold,50);assert.equal(pstate.gold,50);assert.ok(display.upgrades.every(s=>s.gold===50));assert.equal(display.report.gold,250);
  tick(500);assert.equal(display.redemptionElapsed,500);p.disconnect();p=connect(gun,s=>pstate=s);tick(100);
  assert.equal(pstate.redemptionElapsed,600);assert.deepEqual(pstate.reward,display.reward);assert.equal(pstate.gold,50);
  tick(1400);assert.equal(display.phase,'upgrading');assert.equal(hstate.draft.remaining,3);assert.equal(pstate.draft.remaining,3);
  assert.ok(display.upgrades.filter(s=>s.bot).every(s=>s.gold===50&&s.history.length===3));
  const complete=(n)=>{for(let i=0;i<n;i++){for(const [actor,s] of [[h,hstate],[p,pstate]])actor.receive({type:'upgrade',rollId:s.draft.rollId,cardId:s.draft.options[0].id});tick();}};
  complete(3);assert.equal(display.phase,'next');assert.equal(hstate.gold,50);assert.equal(pstate.gold,50);
  tick();tick();assert.equal(display.round,2);assert.equal(display.phase,'playing');assert.equal(g.gold,50);assert.equal(display.gold,100);assert.equal(display.collected,0);
  finish();assert.deepEqual(display.reward,redeemGold(50,50));assert.equal(display.gold,0);tick(2000);
  assert.equal(pstate.draft.remaining,2);assert.ok(display.upgrades.filter(s=>s.bot).every(s=>s.gold===0&&s.history.length===5));
  complete(2);tick();tick();assert.equal(display.round,3);assert.equal(display.gold,100);
  finish();assert.equal(display.phase,'victory');assert.equal(display.reward,undefined);assert.equal(display.gold,100);
  assert.equal(display.voyage.gold,400);assert.equal(pstate.draft,undefined);tick(10000);assert.equal(display.gold,100);
});

test('voyage developer fixture previews fractional remainder without changing its two draft rolls',()=>{
  let state,now=0;
  const local=createLocalSession({mode:'dev-voyage',clock:()=>now,onState:s=>state=s});local.tick(0);
  for(let i=0;i<120&&state.phase!=='debrief';i++){now+=100;local.tick();}
  assert.equal(state.phase,'debrief');assert.equal(state.reward.available,250);assert.equal(state.reward.total,2);assert.equal(state.gold,50);
  local.close();
});

test('failed encounters preserve the gross gold report but award no completion or redemption',()=>{
  let id=0,g,state,now=0;
  const core=createRoomCore({secret:()=>String(++id),makeInvite:()=>({}),RoomError:Error,countdownMs:0,clock:()=>now,
    progression:true,encounterFactory:(_mode,config)=>g=createEncounter(config,course(1))});
  const room=core.create(),helm=core.join({invite:room.invite,name:'Helm'});
  const h=core.connect(helm.key,{send:s=>state=structuredClone(s),close(){}});
  h.receive({type:'ready',ready:true});core.tick();core.tick();core.tick();
  assert.equal(state.gold,250);g.ship.hp=0;core.tick();
  assert.equal(state.phase,'sinking');assert.equal(state.gold,250);assert.equal(state.report.gold,250);assert.equal(state.reward,undefined);
  now+=5000;core.tick();assert.equal(state.phase,'failed');assert.equal(state.draft,undefined);assert.equal(state.gold,250);
});
