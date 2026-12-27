import test from 'node:test';
import assert from 'node:assert/strict';
import { blastDamage, createEncounter, defaults, map, segmentCircleEntry } from '../games/sailing/model.mjs';
import { createSailingRooms } from '../multiplayer/sailing-rooms.mjs';
import { createLocalSession } from '../games/sailing/local-session.mjs';

const neutral={x:0,y:0};
const course=(mines,reefs=[],goal=null)=>({left:-50,right:50,start:50,end:-50,goal,reefs,mines});
const mine=(id,x,z)=>({id,x,z});
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);
const northShot=(g,id='gun')=>assert.equal(g.fire(id,'#fff',0,1,'cannon'),true);

test('swept hull contact detonates once without a bounce, and a mine outside chain range stays inert',()=>{
  const fixture=course([mine(0,0,-3.5),mine(1,3.5,-3.5)]);
  const g=createEncounter(defaults,fixture);
  g.ship.speed=defaults.maxSpeed;
  g.step({x:0,y:1},2);
  assert.deepEqual(g.mines.map(m=>m.id),[1]);
  assert.equal(g.explosions.length,1);assert.equal(g.explosions[0].id,0);
  near(g.ship.hp,100-blastDamage(defaults.radius+defaults.mineRadius,defaults.radius,defaults.mineBlastRadius,defaults.mineDamage));
  assert.equal(g.ship.speed,defaults.maxSpeed);assert.equal(g.ship.z,-7);
  const hp=g.ship.hp;
  g.step(neutral,1);assert.equal(g.explosions.length,0);assert.equal(g.ship.hp,hp);
  assert.equal(fixture.mines.length,2);
  assert.equal(createEncounter(defaults,fixture).mines.length,2);
});

test('mine blast falloff uses hull edge distance and flat armor, and sinking overrides goal',()=>{
  assert.equal(blastDamage(0,.9,4.5,30),30);
  near(blastDamage(3.15,.9,4.5,30),15);
  near(blastDamage(3.15,.9,4.5,30,5),10);
  assert.equal(blastDamage(5.4,.9,4.5,30),0);
  assert.equal(blastDamage(8,.9,4.5,30),0);
  assert.equal(blastDamage(3.15,.9,4.5,30,20),0);
  const g=createEncounter(defaults,course([mine(0,0,-3.5)],[],{x:0,z:-7,r:1}));
  g.ship.hp=5;g.ship.speed=defaults.maxSpeed;
  g.step({x:0,y:1},2);
  assert.equal(g.ship.hp,0);assert.equal(g.phase,'failed');
});

test('projectiles detonate first intersected mine, stop on cover, and cannot detonate a mine twice',()=>{
  const reef={id:0,x:0,z:-8,r:.65};
  const far=createEncounter(defaults,course([mine(0,0,-6),mine(1,0,-11)],[reef]));
  northShot(far);far.step(neutral,2);
  assert.deepEqual(far.mines.map(m=>m.id),[1]);assert.equal(far.shots.length,0);
  assert.equal(far.explosions.length,1);assert.equal(far.ship.hp,100);
  const blocked=createEncounter(defaults,course([mine(0,0,-10)],[reef]));
  northShot(blocked);blocked.step(neutral,2);assert.equal(blocked.mines.length,1);assert.equal(blocked.shots.length,0);assert.equal(blocked.explosions.length,0);
  const tie=createEncounter(defaults,course([mine(0,0,-8)],[reef]));
  northShot(tie);tie.step(neutral,2);assert.equal(tie.mines.length,1);assert.equal(tie.shots.length,0);
  const close=createEncounter(defaults,course([mine(0,0,-3.5)]));
  northShot(close,'one');northShot(close,'two');close.step(neutral,1);
  assert.equal(close.mines.length,0);assert.equal(close.explosions.length,1);
  near(close.ship.hp,100-blastDamage(3.5,.9,4.5,30));
  const hp=close.ship.hp;close.step(neutral,1);assert.equal(close.ship.hp,hp);
  assert.equal(close.explosions.length,0);
  // Even a fast segment that passes completely through a small mine must register.
  near(segmentCircleEntry(0,0,0,-10,{x:0,z:-5,r:.5}),.45);
  assert.equal(segmentCircleEntry(0,0,0,-10,{x:2,z:-5,r:.5}),null);
  assert.equal(segmentCircleEntry(0,0,0,0,{x:0,z:0,r:.5}),0);
});

test('hull contact takes priority over a simultaneous projectile',()=>{
  const g=createEncounter(defaults,course([mine(0,0,-3.5)]));
  northShot(g);g.ship.speed=defaults.maxSpeed;g.step({x:0,y:1},1);
  assert.equal(g.mines.length,0);assert.equal(g.explosions.length,1);
  near(g.ship.hp,100-blastDamage(defaults.radius+defaults.mineRadius,.9,4.5,30));
});

test('Chase mine placements are in open water and island variants preserve the solid footprint',()=>{
  assert.equal(map.mines.length,26);
  assert.deepEqual(new Set(map.reefs.map(r=>r.kind)),new Set(['rock','palm','coral']));
  for(const m of map.mines){
    assert.ok(m.x-defaults.mineRadius>map.left&&m.x+defaults.mineRadius<map.right);
    assert.ok(m.z-defaults.mineRadius>map.end&&m.z+defaults.mineRadius<map.start);
    assert.ok(map.reefs.every(r=>Math.hypot(m.x-r.x,m.z-r.z)>r.r+defaults.mineRadius));
  }
});

test('room snapshots expose only visible mines and explosions to the shared display',()=>{
  let now=0,game;
  const rooms=createSailingRooms({clock:()=>now,countdownMs:0,encounterFactory:()=>game=createEncounter(defaults,
    course([mine(0,8,-6),mine(1,0,-24),mine(2,22.5,0)]))});
  const room=rooms.create('https://example.test'),helm=rooms.join({invite:room.invite,name:'Helm'});
  let displayState,helmState;
  rooms.connect(room.key,{send:s=>displayState=s,close(){}});
  const player=rooms.connect(helm.key,{send:s=>helmState=s,close(){}});
  player.receive({type:'ready',ready:true});rooms.tick();rooms.tick();
  assert.deepEqual(displayState.mines.map(m=>m.id),[0,2]);
  assert.equal(helmState.mines,undefined);
  northShot(game);game.step(neutral,5);rooms.tick(0);
  assert.deepEqual(game.explosions.map(e=>e.id),[1]);assert.deepEqual(displayState.explosions,[]);
  assert.equal(helmState.explosions,undefined);
  game.fire('another','#fff',Math.atan2(8,6)*180/Math.PI,1,'cannon');game.step(neutral,2);rooms.tick(0);
  assert.deepEqual(displayState.explosions.map(e=>e.id),[0]);
  assert.equal(displayState.mines.some(m=>m.id===0),false);
  now+=1000;rooms.tick(1);assert.deepEqual(displayState.explosions,[]);
});

test('static sea mine scenario uses real aim and fire, then restores all mines on reset',()=>{
  let now=0,state;
  function start(){const session=createLocalSession({mode:'dev-mines',clock:()=>now,onState:s=>state=s});session.tick(0);return session;}
  let local=start();
  assert.equal(state.phase,'playing');assert.equal(state.mines.length,7);assert.equal(state.ship.hp,100);
  assert.equal(state.players.find(p=>p.id===state.you).role,'gunner-1');
  local.send({type:'aim',angle:0,power:.03});local.send({type:'fire',angle:0,power:.03});
  let blastSeen=false;
  for(let i=0;i<40;i++){now+=1000/30;local.tick();blastSeen||=state.explosions.length>0;}
  assert.equal(blastSeen,true);assert.equal(state.mines.length,6);assert.ok(state.ship.hp<100);
  assert.deepEqual([state.ship.x,state.ship.z,state.ship.speed],[0,0,0]);
  for(let i=0;i<70;i++){now+=1000/30;local.tick();}
  const health=state.ship.hp,angle=Math.atan2(8,6)*180/Math.PI;
  local.send({type:'aim',angle,power:.25});local.send({type:'fire',angle,power:.25});
  let clusterSeen=false;
  for(let i=0;i<100;i++){now+=1000/30;local.tick();clusterSeen||=state.explosions.filter(e=>e.kind==='mine').length===3;}
  assert.equal(clusterSeen,true);assert.equal(state.mines.length,3);assert.equal(state.ship.hp,health);
  local.close();local=start();
  assert.equal(state.mines.length,7);assert.equal(state.ship.hp,100);assert.deepEqual(state.explosions,[]);
  local.close();
});

test('a deliberate three-mine chain is transitive, never spontaneous, and applies each blast once',()=>{
  const fixture=course([mine(0,0,-3.5),mine(1,2.5,-3.5),mine(2,5,-3.5),mine(3,8.5,-3.5)]);
  const g=createEncounter(defaults,fixture);
  g.step(neutral,1);assert.equal(g.mines.length,4);assert.deepEqual(g.explosions,[]);
  northShot(g);g.step(neutral,1);
  assert.deepEqual(g.explosions.map(e=>e.id),[0,1,2]);
  assert.deepEqual(g.mines.map(m=>m.id),[3]);
  assert.equal(new Set(g.explosions.map(e=>e.startedAt)).size,1);
  const damage=[Math.hypot(0,3.5),Math.hypot(2.5,3.5),Math.hypot(5,3.5)]
    .reduce((sum,d)=>sum+blastDamage(d,defaults.radius,defaults.mineBlastRadius,defaults.mineDamage),0);
  near(g.ship.hp,100-damage);
  const hp=g.ship.hp;g.step(neutral,1);assert.equal(g.ship.hp,hp);assert.equal(g.explosions.length,0);
  const disabled=createEncounter({...defaults,mineChainRadius:0},fixture);
  northShot(disabled);disabled.step(neutral,1);assert.equal(disabled.mines.length,3);
});
