import test from 'node:test';
import assert from 'node:assert/strict';
import {createEncounter,defaults,weaponProfile} from '../games/sailing/model.mjs';
import {makeSeat,apply,draw,runConfig,sharedHull} from '../games/sailing/upgrades.mjs';
import {createRoomCore} from '../games/sailing/room-core.mjs';
const course=opts=>({left:-50,right:50,start:50,end:-50,reefs:[],mines:[],...opts});
const neutral={x:0,y:0};
test('both decks offer repeatable shared hull and armor, including bots and all weapon branches',()=>{
  const helm=makeSeat('helm'),gun=makeSeat('gunner-1'),bot=makeSeat('gunner-2',true);
  for(const seat of [helm,gun,bot]){
    const offered=draw(seat,()=>.999).map(c=>c.id);
    assert.ok(offered.includes('reinforced-hull'));assert.ok(offered.includes('iron-bands'));
  }
  assert.ok(apply(helm,'reinforced-hull'));assert.ok(apply(gun,'reinforced-hull'));assert.ok(apply(bot,'reinforced-hull'));
  assert.ok(apply(helm,'iron-bands'));assert.ok(apply(gun,'iron-bands'));assert.ok(apply(bot,'iron-bands'));assert.ok(apply(bot,'iron-bands'));
  assert.ok(apply(gun,'rapid'));assert.ok(apply(gun,'reinforced-hull'));
  const seats={helm,'gunner-1':gun,'gunner-2':bot};
  assert.deepEqual(sharedHull(seats),{maxHp:180,armor:4,regeneration:0});
  const config=runConfig(seats,[{role:'gunner-1',id:'human'}]);
  assert.equal(config.maxHp,180);assert.equal(config.armor,4);assert.equal(config.maxSpeed,defaults.maxSpeed);assert.equal(weaponProfile('rapid',config,'human').shotDamage,6);
  const g=createEncounter(config,course({mines:[{id:0,x:0,z:0}]}));
  assert.equal(g.ship.hp,180);g.step(neutral);assert.equal(g.ship.hp,154);assert.equal(g.report().hullDamage,26);
  assert.deepEqual(sharedHull({helm:makeSeat('helm'),'gunner-1':makeSeat('gunner-1')}),{maxHp:100,armor:0,regeneration:0});
});
test('authority previews combined shared durability across human and bot choices and applies it only next encounter',()=>{
  let id=0,g,display,hstate,pstate,drawCalls=0;
  // First two human offers consume 6 samples. Each bot offer uses 3 then chooses.
  const rng=()=>{drawCalls++;return [10,14].includes(drawCalls)?0:.999;};
  const core=createRoomCore({secret:()=>String(++id),makeInvite:()=>({}),RoomError:Error,countdownMs:0,debriefMs:0,rng,progression:true,encounterFactory:(mode,config,round)=>g=createEncounter(config,course(round===1?{goal:{x:0,z:0,r:3}}:{goal:null,mines:[{id:0,x:0,z:0}]}))});
  const room=core.create('https://example.com'),helm=core.join({invite:room.invite,name:'Helm'}),gun=core.join({invite:room.invite,name:'Gunner'});
  const connect=(member,send)=>core.connect(member.key,{send:v=>send(structuredClone(v)),close(){}});
  connect(room,s=>display=s);const h=connect(helm,s=>hstate=s),p=connect(gun,s=>pstate=s);
  h.receive({type:'ready',ready:true});p.receive({type:'ready',ready:true});core.tick(0);core.tick(0);core.tick();
  assert.equal(display.phase,'upgrading');assert.deepEqual(display.nextHull,{maxHp:100,armor:2,regeneration:0});
  assert.equal(display.ship.maxHp,100);assert.equal(display.hullArmor,0);assert.equal(display.report.maxHp,100);
  h.receive({type:'upgrade',rollId:hstate.draft.rollId,cardId:'reinforced-hull'});
  p.receive({type:'upgrade',rollId:pstate.draft.rollId,cardId:'iron-bands'});core.tick();
  assert.equal(display.phase,'next');assert.equal(display.nextHull,undefined);assert.equal(display.ship.hp,120);assert.equal(display.hullArmor,3);assert.equal(display.report.hullHp,100);assert.equal(display.elapsed,0);
  core.tick();assert.equal(display.phase,'playing');assert.equal(display.round,2);assert.equal(display.ship.hp,120);assert.equal(display.hullArmor,3);assert.equal(display.nextHull,undefined);
  core.tick();assert.equal(display.ship.hp,93);assert.equal(g.report().hullDamage,27);
});
