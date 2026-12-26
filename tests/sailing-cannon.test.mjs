import test from 'node:test';
import assert from 'node:assert/strict';
import { createEncounter, defaults, cannonDefaults } from '../games/sailing/model.mjs';
import { createLocalSession } from '../games/sailing/local-session.mjs';
import { createSailingRooms } from '../multiplayer/sailing-rooms.mjs';

const neutral={x:0,y:0};
const cannon=(id,x,z,attributes={})=>({id,x,z,type:'cannon',heading:180,attributes});
const course=(enemies=[],reefs=[],mines=[])=>({left:-50,right:50,start:50,end:-50,goal:null,enemies,reefs,mines});
const step=(g,n,input=neutral)=>{for(let i=0;i<n;i++)g.step(input);};
function local(mode){
  let now=0,state;
  const session=createLocalSession({mode,clock:()=>now,onState:s=>state=s});
  session.tick(0);
  return {session,get state(){return state;},step(n,command){for(let i=0;i<n;i++){now+=1000/30;if(command&&i%2===0)session.send(command);session.tick();}}};
}
test('weapon stats and cooldown are per-owner authoritative, and rejected shots do not restart reload',()=>{
  const g=createEncounter(defaults,course());
  assert.deepEqual(g.weaponStatus('a'),{name:'Cannon',damage:20,minSpeed:4,maxSpeed:5.5,reload:2,remaining:0});
  assert.equal(g.fire('a','#fff',90,1),true);
  assert.equal(g.weaponStatus('a').remaining,2);
  step(g,30);assert.ok(Math.abs(g.weaponStatus('a').remaining-1)<1e-8);
  assert.equal(g.fire('a','#fff',90,1),false);
  assert.equal(g.weaponStatus('b').remaining,0);
  step(g,30);assert.equal(g.weaponStatus('a').remaining,0);
  const h=local('dev-gunner');assert.equal(h.state.weapon.remaining,0);
  h.session.send({type:'aim',angle:90,power:1});h.session.send({type:'fire',angle:90,power:1});
  h.step(1);assert.ok(h.state.weapon.remaining>1.9);
  h.step(60);assert.equal(h.state.weapon.remaining,0);h.session.close();
});
test('weapon data is private to each gunner snapshot',()=>{
  const rooms=createSailingRooms({clock:()=>0,countdownMs:0,encounterFactory:()=>createEncounter(defaults,course())});
  const room=rooms.create('https://example.test');
  const states={};
  rooms.connect(room.key,{send:s=>states.display=s,close(){}});
  const peers=['helm','gunner1','gunner2'].map(name=>{
    const m=rooms.join({invite:room.invite,name});
    return rooms.connect(m.key,{send:s=>states[name]=s,close(){}});
  });
  for(const p of peers)p.receive({type:'ready',ready:true});
  rooms.tick();rooms.tick();
  assert.equal(states.helm.weapon,undefined);assert.equal(states.display.weapon,undefined);
  assert.equal(states.gunner1.weapon.remaining,0);
  peers[1].receive({type:'aim',angle:0,power:1});peers[1].receive({type:'fire',angle:0,power:1});
  rooms.tick();assert.ok(states.gunner1.weapon.remaining>1.9);assert.equal(states.gunner2.weapon.remaining,0);
});
test('explosive developer scenario spawns at 20-second intervals with fresh IDs; reset restores schedule',()=>{
  const h=local('dev-attacker');
  h.step(599);assert.equal(h.state.enemies.length,0);
  h.step(1);assert.deepEqual(h.state.enemies.map(e=>e.id),[1]);
  h.step(600);assert.deepEqual(h.state.enemies.map(e=>e.id),[2]);h.session.close();
  const reset=local('dev-attacker');assert.deepEqual(reset.state.enemies.map(e=>e.id),[0]);
  reset.step(599);assert.equal(reset.state.enemies.length,0);reset.session.close();
});
test('cannon attacker closes, brakes, fires dodgeable shots on its own cooldown and damages stationary crew',()=>{
  const g=createEncounter(defaults,course([cannon(0,0,-16)])),e=g.enemies[0];
  const times=[];let last=-Infinity;
  for(let i=0;i<450;i++){g.step(neutral);if(e.lastFire!==last){times.push(e.lastFire);last=e.lastFire;}}
  assert.ok(times.length>=3);assert.ok(times.every((t,i)=>i===0||Math.abs(t-times[i-1]-cannonDefaults.reload)<1e-7));
  assert.ok(Math.hypot(e.x,e.z)>=9.5&&Math.hypot(e.x,e.z)<=10.5);
  assert.equal(e.speed,0);assert.ok(g.ship.hp<100);
  const dodge=createEncounter(defaults,course([cannon(0,0,-10)]));
  dodge.ship.heading=90;dodge.step(neutral);
  assert.equal(dodge.shots[0].speed,4.5);
  step(dodge,80,{x:0,y:1});assert.equal(dodge.ship.hp,100);
});
test('enemy cannon hits use armor, can hit other enemies, never hit launching hull and respect terrain',()=>{
  const g=createEncounter({...defaults,armor:5},course([cannon(0,0,-10)]));
  step(g,85);assert.equal(g.ship.hp,93);assert.equal(g.enemies[0].hp,60);
  const friendly=createEncounter(defaults,course([cannon(0,0,-10),cannon(1,0,-5,{activationRadius:0})]));
  step(friendly,40);assert.equal(friendly.enemies[1].hp,48);assert.equal(friendly.ship.hp,100);
  const blocked=createEncounter(defaults,course([cannon(0,0,-10)],[{id:0,x:0,z:-5,r:2}]));
  step(blocked,1);assert.equal(blocked.shots.length,0);
  const mined=createEncounter(defaults,course([cannon(0,0,-10)],[],[{id:0,x:0,z:-5}]));
  step(mined,40);assert.equal(mined.mines.length,0);assert.ok(mined.explosions.some(e=>e.id===0));
});
test('ordinary cannon ships sink without explosion, and fresh hull collision damages both',()=>{
  const g=createEncounter(defaults,course([cannon(0,0,-8,{activationRadius:0})]));
  for(const owner of ['a','b','c'])assert.equal(g.fire(owner,'#fff',0,1),true);
  step(g,60);assert.equal(g.enemies.length,0);assert.equal(g.explosions.length,0);assert.equal(g.ship.hp,100);
  const ram=createEncounter(defaults,course([cannon(0,0,-2,{activationRadius:0})]));
  ram.ship.speed=3;step(ram,10,{x:0,y:1});
  assert.ok(ram.ship.hp<100&&ram.enemies[0].hp<60);assert.equal(ram.explosions.length,0);
  assert.ok(Math.hypot(ram.ship.x-ram.enemies[0].x,ram.ship.z-ram.enemies[0].z)>=defaults.radius+cannonDefaults.radius-1e-8);
});
test('both cannon developer scenarios start directly in their respective role',()=>{
  const gun=local('dev-cannon');assert.equal(gun.state.phase,'playing');assert.equal(gun.state.enemies[0].type,'cannon');
  assert.equal(gun.state.players.find(p=>p.id===gun.state.you).role,'gunner-1');
  const helm=local('dev-cannon-helm');assert.equal(helm.state.phase,'playing');assert.equal(helm.state.players.find(p=>p.id===helm.state.you).role,'helm');
  helm.step(30,{type:'helm',x:0,y:1});assert.ok(helm.state.ship.speed>0);assert.equal(helm.state.weapon,undefined);
  gun.session.close();helm.session.close();
});
