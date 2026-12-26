import test from 'node:test';
import assert from 'node:assert/strict';
import { createEncounter, defaults, explosiveDefaults, cannonDefaults, map, blastDamage, leadMortar } from '../games/sailing/model.mjs';
import { createLocalSession } from '../games/sailing/local-session.mjs';
import { createSailingRooms } from '../multiplayer/sailing-rooms.mjs';

const neutral={x:0,y:0};
const enemy=(id,x,z,attributes={})=>({id,x,z,type:'explosive',heading:180,attributes});
const course=(enemies=[],reefs=[],mines=[])=>({left:-50,right:50,start:50,end:-50,goal:null,enemies,reefs,mines});
function step(g,count,input=neutral){for(let i=0;i<count;i++)g.step(input);}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const fire=(g,angle,id='gun')=>assert.equal(g.fire(id,'#fff',angle,1,'cannon'),true);

test('explosive attacker is dormant outside range, then pursues and rams at its own movement limits',()=>{
  const g=createEncounter(defaults,course([enemy(0,0,-22)])),e=g.enemies[0];
  step(g,30);assert.equal(e.active,false);assert.equal(e.z,-22);
  g.ship.z=-5;step(g,1);assert.equal(e.active,true);
  const speed=e.speed;assert.ok(speed>0&&speed<=explosiveDefaults.acceleration/30+1e-8);
  g.ship.z=0;step(g,15);assert.equal(e.active,true);
  const initialDistance=Math.hypot(e.x-g.ship.x,e.z-g.ship.z);
  step(g,60);assert.ok(Math.hypot(e.x-g.ship.x,e.z-g.ship.z)<initialDistance);
  assert.ok(e.speed<=explosiveDefaults.maxSpeed);
  for(let i=0;i<600&&g.enemies.length;i++)g.step(neutral);
  assert.equal(g.enemies.length,0);assert.equal(g.explosions.length,1);
  assert.equal(g.explosions[0].id,'enemy:0');assert.equal(g.explosions[0].kind,'explosive');
  near(g.ship.hp,100-blastDamage(defaults.radius+explosiveDefaults.radius,defaults.radius,explosiveDefaults.blastRadius,explosiveDefaults.blastDamage));
  const hp=g.ship.hp;step(g,30);assert.equal(g.ship.hp,hp);assert.deepEqual(g.explosions,[]);
});

test('enemy uses shared steering and goes around a reef without crossing its collision circle',()=>{
  const reef={id:0,x:0,z:-7,r:2},g=createEncounter(defaults,course([enemy(0,0,-15)],[reef]));
  let maxHeadingChange=0,previous=g.enemies[0].heading,sideways=false;
  for(let i=0;i<450&&g.enemies.length;i++){
    g.step(neutral);const e=g.enemies[0];if(!e)break;
    assert.ok(Math.hypot(e.x-reef.x,e.z-reef.z)>=reef.r+e.r-1e-7);
    assert.ok(e.speed<=explosiveDefaults.maxSpeed);
    maxHeadingChange=Math.max(maxHeadingChange,Math.abs((e.heading-previous+540)%360-180));
    previous=e.heading;sideways||=Math.abs(e.x)>2;
  }
  assert.ok(sideways);assert.ok(maxHeadingChange<=explosiveDefaults.turnSpeed/30+1e-7);
  assert.equal(g.enemies.length,0);assert.ok(g.ship.hp<100);
});

test('two moving-target surface hits destroy an unarmored explosive attacker safely; terrain blocks shots',()=>{
  const target={...enemy(0,-10,-16,{activationRadius:22}),heading:120};
  const g=createEncounter(defaults,course([target]));fire(g,Math.atan2(-10,16)*180/Math.PI);fire(g,Math.atan2(-10,16)*180/Math.PI,'second');
  let moved=false;
  for(let i=0;i<160&&g.enemies.length;i++){g.step(neutral);moved||=g.enemies[0]?.speed>0;}
  assert.equal(moved,true);assert.equal(g.enemies.length,0);assert.equal(g.ship.hp,100);
  assert.equal(g.explosions[0].id,'enemy:0');assert.equal(g.shots.length,0);
  const shield=createEncounter(defaults,course([enemy(0,0,-12,{activationRadius:0})],[{id:0,x:0,z:-6,r:1}]));
  fire(shield,0);step(shield,120);assert.equal(shield.enemies[0].hp,25);assert.equal(shield.shots.length,0);
});

test('cannon damage respects enemy armor and no double detonation on concurrent hits',()=>{
  const g=createEncounter(defaults,course([enemy(0,0,-9,{activationRadius:0,armor:5})]));
  fire(g,0);step(g,60);assert.equal(g.enemies[0].hp,10);assert.equal(g.shots.length,0);
  fire(g,0,'other');fire(g,0,'third');step(g,60);
  assert.equal(g.enemies.length,0);
  assert.equal(g.explosions.filter(b=>b.id==='enemy:0').length,1);assert.equal(g.ship.hp,100);
});

test('enemy contact triggers mines and shared blasts damage enemies, trigger chains, and keep event identity',()=>{
  const g=createEncounter(defaults,course([enemy(0,0,-10),enemy(1,2.5,-10,{activationRadius:0})],[],[
    {id:0,x:0,z:-7},{id:1,x:2.5,z:-7},{id:2,x:12,z:-7},
  ]));
  for(let i=0;i<150&&g.enemies.length===2;i++)g.step(neutral);
  assert.equal(g.enemies.length,0);
  assert.deepEqual(new Set(g.explosions.map(b=>b.id)),new Set([0,1,'enemy:0','enemy:1']));
  assert.deepEqual(g.mines.map(m=>m.id),[2]);assert.equal(g.ship.hp,100);
  const ram=createEncounter(defaults,course([enemy(0,0,-1.4,{activationRadius:0})],[],[{id:0,x:2.7,z:-1.4}]));
  ram.step(neutral);assert.equal(ram.enemies.length,0);assert.equal(ram.mines.length,0);
  assert.equal(ram.explosions.length,2);assert.ok(ram.ship.hp<65);
});

test('explosive attacker fixture can be shot down, doing nothing rams, and reset restores the enemy',()=>{
  let now=0,state;
  function start(){const local=createLocalSession({mode:'dev-attacker',clock:()=>now,onState:s=>state=s});local.tick(0);return local;}
  function tick(local,n){for(let i=0;i<n;i++){now+=1000/30;local.tick();}}
  let local=start();
  assert.equal(state.phase,'playing');assert.equal(state.enemies.length,1);assert.equal(state.ship.hp,100);
  // Wait for the attacker to reach cruising speed before leading the tighter mortar splash.
  tick(local,60);
  const {angle,power}=leadMortar(state.ship,state.enemies[0]);
  local.send({type:'aim',angle,power});local.send({type:'fire',angle,power});
  tick(local,80);assert.equal(state.enemies.length,0);assert.equal(state.ship.hp,100);
  local.close();local=start();assert.equal(state.enemies.length,1);
  tick(local,300);assert.equal(state.enemies.length,0);assert.ok(state.ship.hp<100);
  local.close();local=start();assert.equal(state.enemies.length,1);assert.equal(state.ship.hp,100);local.close();
});

test('enemy snapshots are limited to display visibility and Chase spawns are clear of terrain and mines',()=>{
  const rooms=createSailingRooms({clock:()=>0,countdownMs:0,encounterFactory:()=>createEncounter(defaults,course([
    enemy(0,0,-20),enemy(1,0,-30),
  ]))});
  const room=rooms.create('https://example.test'),helm=rooms.join({invite:room.invite,name:'Helm'});
  let displayState,playerState;rooms.connect(room.key,{send:s=>displayState=s,close(){}});
  const peer=rooms.connect(helm.key,{send:s=>playerState=s,close(){}});peer.receive({type:'ready',ready:true});
  rooms.tick();rooms.tick();assert.deepEqual(displayState.enemies.map(e=>e.id),[0]);assert.equal(playerState.enemies,undefined);
  assert.equal(displayState.enemies[0].attrs,undefined);
  assert.equal(map.enemies.length,7);
  for(const e of map.enemies){
    const radius=e.type==="cannon"?cannonDefaults.radius:explosiveDefaults.radius;
    assert.ok(map.reefs.every(r=>Math.hypot(e.x-r.x,e.z-r.z)>r.r+radius));
    assert.ok(map.mines.every(m=>Math.hypot(e.x-m.x,e.z-m.z)>defaults.mineRadius+radius));
  }
});
