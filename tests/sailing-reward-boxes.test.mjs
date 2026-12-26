import test from 'node:test';
import assert from 'node:assert/strict';
import {createEncounter, defaults, map, minefieldMap, battleMap} from '../games/sailing/model.mjs';
import {createRoomCore} from '../games/sailing/room-core.mjs';
const neutral={x:0,y:0};
for(const [name,course] of [['Chase',map],['Minefield',minefieldMap]])test(name+' reward boxes are reachable, unique and genuinely off the default route',()=>{
  assert.equal(course.pickups.length,5);
  assert.equal(new Set(course.pickups.map(p=>p.id)).size,5);
  for(const box of course.pickups){
    assert.ok(box.x>=course.left+defaults.radius&&box.x<=course.right-defaults.radius);
    assert.ok(box.z>=course.end+defaults.radius&&box.z<=course.start-defaults.radius);
    assert.ok(course.reefs.every(r=>Math.hypot(r.x-box.x,r.z-box.z)>r.r+defaults.radius));
    assert.ok(course.mines.every(m=>Math.hypot(m.x-box.x,m.z-box.z)>(m.r??defaults.mineRadius)+defaults.radius));
  }
  const extra=course.pickups.slice(3);
  assert.ok(extra.every(p=>Math.abs(p.x)>=14.5));
  assert.ok(extra.every(p=>Math.abs(p.x)>defaults.radius+p.r));
  const g=createEncounter(defaults,{...course,gunnerBots:false,enemies:[],towers:[],pursuit:null});
  for(const box of course.pickups){
    Object.assign(g.ship,{x:box.x,z:box.z});g.step(neutral);
    assert.ok(!g.pickups.some(p=>p.id===box.id));assert.equal(g.ship.hp,defaults.maxHp);
  }
  assert.equal(g.collected,5);g.step(neutral);assert.equal(g.collected,5);
  const fresh=createEncounter(defaults,course);assert.equal(fresh.collected,0);assert.equal(fresh.pickups.length,5);
});
test('boss arena has no floating reward boxes while a separate reward mechanic is deferred',()=>{
  assert.equal(createEncounter(defaults,battleMap).pickups.length,0);
});
for(const [mode,course] of [['chase',map],['minefield',minefieldMap]])test(mode+' reward box counter does not reveal hidden locations and each new box grants all roles a roll',()=>{
  let id=0,g,display,helm;
  const core=createRoomCore({secret:()=>String(++id),makeInvite:()=>({}),RoomError:Error,countdownMs:0,debriefMs:0,rng:()=>0,progression:true,encounterFactory:(_mode,config)=>g=createEncounter(config,{...course,enemies:[],towers:[],pursuit:null})});
  const room=core.create('https://example.com',mode),player=core.join({invite:room.invite,name:'Helm'});
  core.connect(room.key,{send:s=>display=structuredClone(s),close(){}});
  const h=core.connect(player.key,{send:s=>helm=structuredClone(s),close(){}});
  h.receive({type:'ready',ready:true});core.tick(0);core.tick(0);
  assert.equal(display.pickupTotal,5);assert.equal(display.collected,0);assert.equal(display.pickups.length,0);assert.equal(display.treasures,undefined);assert.equal(helm.pickups,undefined);
  for(const box of course.pickups.slice(3)){
    Object.assign(g.ship,{x:box.x,z:box.z,speed:0});core.tick();
    assert.equal(display.pickupTotal,5);assert.ok(!display.pickups.some(p=>p.id===box.id));
  }
  assert.equal(display.collected,2);Object.assign(g.ship,course.goal);core.tick();
  assert.equal(display.phase,'upgrading');assert.deepEqual(display.reward,{base:1,pickups:2,total:3});
  assert.equal(helm.draft.remaining,3);assert.ok(display.upgrades.filter(u=>u.bot).every(u=>u.history.length===3));
});
