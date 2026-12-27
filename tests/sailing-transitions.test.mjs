import test from 'node:test';
import assert from 'node:assert/strict';
import {createEncounter,defaults} from '../games/sailing/model.mjs';
import {createRoomCore} from '../games/sailing/room-core.mjs';
import {createLocalSession} from '../games/sailing/local-session.mjs';
const neutral={x:0,y:0};
const course=opts=>({left:-50,right:50,start:50,end:-50,reefs:[],mines:[],...opts});
const enemy=(id,x,z,attributes={})=>({id,type:'cannon',x,z,attributes:{activationRadius:0,...attributes}});
const tick=(g,n,dt=1/30)=>{for(let i=0;i<n;i++)g.step(neutral,dt);};
test('captain log counts direct and splash hits once, misses, unresolved and rejected launches',()=>{
  const g=createEncounter(defaults,course({enemies:[enemy(1,0,-5,{maxHp:10}),enemy(2,1.7,-5,{maxHp:10})],mines:[{id:9,x:12,z:0}]}));
  assert.ok(g.fire('a','#fff',0,.01,'mortar'));assert.equal(g.fire('a','#fff',90,1,'rapid'),false);
  tick(g,30);assert.equal(g.report().fired,1);assert.equal(g.report().hits,1);assert.equal(g.report().shipsSunk,2);
  assert.ok(g.fire('b','#fff',90,1,'rapid'));tick(g,60);
  assert.equal(g.report().minesDetonated,1);assert.equal(g.report().hits,2);
  assert.ok(g.fire('b','#fff',180,1,'rapid'));tick(g,90);assert.equal(g.report().misses,1);
  assert.ok(g.fire('a','#fff',270,1,'mortar'));assert.equal(g.report().unresolved,1);
  assert.deepEqual(g.report().gunners,[{owner:'a',fired:2,hits:1,misses:0,unresolved:1},{owner:'b',fired:2,hits:1,misses:1,unresolved:0}]);
});
test('torpedo expiration and armor-blocked shot count as misses; mine damage and overkill count actual hull loss',()=>{
  const g=createEncounter({...defaults,maxHp:10},course({enemies:[enemy(0,0,-4,{armor:100})]}));
  g.fire('a','#fff',0,1,'rapid');tick(g,40);assert.equal(g.report().misses,1);
  g.fire('b','#fff',180,1,'torpedo');tick(g,330);assert.equal(g.report().misses,2);
  const doomed=createEncounter({...defaults,maxHp:10},course({mines:[{id:0,x:0,z:0},{id:1,x:1,z:0}]}));
  doomed.step(neutral);assert.equal(doomed.phase,'failed');const r=doomed.report();assert.equal(r.hullHits,1);assert.equal(r.hullDamage,10);assert.equal(r.minesDetonated,2);doomed.step(neutral);assert.deepEqual(doomed.report(),r);
  const armored=createEncounter({...defaults,armor:100},course({mines:[{id:0,x:0,z:0}]}));armored.step(neutral);assert.equal(armored.report().hullHits,0);
});
function harness(start='chase',fail=false){
  let now=0,id=0,display,player,g,created=[];
  const core=createRoomCore({secret:()=>String(++id),makeInvite:()=>({}),RoomError:Error,clock:()=>now,countdownMs:1000,debriefMs:2000,rng:()=>0,progression:true,encounterFactory:(mode,config,round)=>{created.push(mode);return g=createEncounter(config,course(fail?{mines:[{id:0,x:0,z:0}],goal:null}:{goal:{x:0,z:0,r:3},pickups:[{id:0,x:0,z:0}]}));}});
  const room=core.create('https://example.com',start),helm=core.join({invite:room.invite,name:'Helm'});
  core.connect(room.key,{send:s=>display=structuredClone(s),close(){}});
  const connect=()=>core.connect(helm.key,{send:s=>player=structuredClone(s),close(){}});
  let h=connect();return {get display(){return display;},get player(){return player;},get g(){return g;},created,send:p=>h.receive(p),step(ms=0,dt=1/30){now+=ms;core.tick(dt);},disconnect(){h.disconnect();},reconnect(){h=connect();}};
}
for(const start of ['chase','battle','minefield'])test('fixed three-encounter itinerary, debrief, draft and permanent victory: '+start,()=>{
  const h=harness(start);h.send({type:'ready',ready:true});h.step();assert.equal(h.display.phase,'countdown');assert.equal(h.display.roundTotal,3);assert.ok(h.display.bounds);assert.equal(h.display.elapsed,0);
  const canceled=h.g,serial=h.display.encounterSerial;h.send({type:'helm',x:0,y:1});h.step(100);assert.equal(canceled.time,0);
  h.send({type:'ready',ready:false});h.step(500);assert.equal(h.display.phase,'lobby');assert.equal(h.display.ship,undefined);assert.equal(h.created.length,1);
  h.send({type:'ready',ready:true});h.step();assert.notEqual(h.display.encounterSerial,serial);assert.notEqual(h.g,canceled);h.send({type:'helm',x:0,y:1});h.step(1000);assert.equal(h.display.phase,'playing');assert.equal(h.g.ship.speed,0);assert.equal(h.display.goRemaining,1000);
  h.step();assert.equal(h.display.phase,'celebrating');assert.equal(h.display.remaining,3000);const successReport=h.display.report;h.disconnect();h.step(2999);h.reconnect();h.step();assert.equal(h.player.remaining,1);assert.equal(h.g.time,successReport.elapsed);h.step(1);assert.equal(h.display.phase,'debrief');assert.equal(h.display.reward.total,2);assert.equal(h.display.voyage.roundsCleared,1);const report=h.display.report;
  h.disconnect();h.step(1000);h.reconnect();h.step(500);assert.deepEqual(h.player.report,report);assert.equal(h.player.remaining,500);assert.equal(h.g.time,report.elapsed);
  h.step(500);assert.equal(h.display.phase,'upgrading');assert.equal(h.player.draft.remaining,2);
  for(let i=0;i<2;i++){h.send({type:'upgrade',rollId:h.player.draft.rollId,cardId:h.player.draft.options[0].id});h.step();}
  assert.equal(h.display.phase,'next');const expected=start==='chase'?['chase','minefield','battle']:start==='battle'?['battle','chase','minefield']:['minefield','chase','battle'];const other=expected[1];assert.equal(h.display.nextEncounter,other);assert.equal(h.display.round,2);assert.equal(h.display.elapsed,0);h.disconnect();h.step(2000);assert.equal(h.display.phase,'next');assert.equal(h.g.time,0);h.reconnect();h.step();
  h.step(1000);assert.equal(h.display.phase,'playing');assert.equal(h.display.round,2);assert.equal(h.g.report().treasure,0);
  h.step();assert.equal(h.display.phase,'celebrating');h.step(3000);assert.equal(h.display.phase,'debrief');h.step(2000);assert.equal(h.display.phase,'upgrading');
  for(let i=0;i<2;i++){h.send({type:'upgrade',rollId:h.player.draft.rollId,cardId:h.player.draft.options[0].id});h.step();}
  assert.equal(h.display.phase,'next');assert.equal(h.display.nextEncounter,expected[2]);h.step(1000);h.step();
  assert.equal(h.display.phase,'triumph');assert.equal(h.display.remaining,5000);assert.equal(h.display.voyage.roundsCleared,3);assert.equal(h.display.voyage.treasure,3);assert.equal(h.display.reward,undefined);assert.deepEqual(h.created,[start,...expected]);
  const frozen=h.display.report;h.step(4999);assert.equal(h.display.phase,'triumph');assert.equal(h.g.time,frozen.elapsed);assert.deepEqual(h.display.report,frozen);h.step(1);assert.equal(h.display.phase,'victory');
  const final=h.display.voyage;h.step(100000);assert.deepEqual(h.display.voyage,final);assert.equal(h.display.phase,'victory');
});
test('failed voyage freezes log without a draft',()=>{
  const h=harness('chase',true);h.send({type:'ready',ready:true});h.step();h.step(1000);h.g.ship.hp=1;h.step();
  assert.equal(h.display.phase,'sinking');assert.equal(h.player.phase,'sinking');assert.equal(h.display.remaining,5000);
  assert.equal(h.display.voyage.roundsCleared,0);assert.equal(h.display.voyage.hullDamage,1);assert.equal(h.player.draft,undefined);
  const report=h.display.report,ship={...h.g.ship};assert.equal(h.g.phase,'failed');
  assert.ok(h.display.explosions.some(e=>e.id==='crew'));
  h.send({type:'helm',x:1,y:1});h.step(1000);assert.equal(h.player.sinking.elapsed,1000);
  h.disconnect();h.step(2000);h.reconnect();h.step();assert.equal(h.display.phase,'sinking');assert.equal(h.player.remaining,2000);
  h.step(1999);assert.equal(h.display.phase,'sinking');assert.equal(h.display.remaining,1);
  assert.deepEqual(h.g.ship,ship);assert.equal(h.g.time,report.elapsed);assert.deepEqual(h.display.report,report);
  h.step(1);assert.equal(h.display.phase,'failed');assert.equal(h.player.phase,'failed');assert.equal(h.display.sinking,undefined);
  h.step(9999);assert.equal(h.display.phase,'failed');assert.deepEqual(h.display.report,report);assert.equal(h.display.voyage.rounds.length,1);
});
test('static voyage test fixture previews every phase, two rounds only',()=>{
  let now=0,state;const s=createLocalSession({mode:'dev-voyage',clock:()=>now,onState:v=>state=v});
  const step=(ms=0)=>{now+=ms;s.tick();};step();assert.equal(state.phase,'countdown');step(2000);assert.equal(state.phase,'playing');step();assert.equal(state.phase,'celebrating');step(3000);assert.equal(state.phase,'debrief');step(3500);assert.equal(state.phase,'upgrading');
  while(state.draft?.remaining){s.send({type:'upgrade',rollId:state.draft.rollId,cardId:state.draft.options[0].id});step();}
  assert.equal(state.phase,'next');step(2000);assert.equal(state.phase,'playing');step();assert.equal(state.phase,'triumph');step(5000);assert.equal(state.phase,'victory');s.close();
});
