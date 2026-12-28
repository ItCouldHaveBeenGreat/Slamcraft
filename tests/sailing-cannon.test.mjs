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
  assert.deepEqual(g.weaponStatus('a'),{name:'Mortar',damage:36,minSpeed:7.125,maxSpeed:7.125,reload:3.5,remaining:0,type:'mortar',blastRadius:1.9});
  assert.equal(g.fire('a','#fff',90,1),true);
  assert.equal(g.weaponStatus('a').remaining,3.5);
  step(g,30);assert.ok(Math.abs(g.weaponStatus('a').remaining-2.5)<1e-8);
  assert.equal(g.fire('a','#fff',90,1),false);
  assert.equal(g.weaponStatus('b').remaining,0);
  step(g,75);assert.equal(g.weaponStatus('a').remaining,0);
  const h=local('dev-gunner');assert.equal(h.state.weapon.remaining,0);
  h.session.send({type:'aim',angle:90,power:1});h.session.send({type:'fire',angle:90,power:1});
  h.step(1);assert.ok(h.state.weapon.remaining>3.4);
  h.step(105);assert.equal(h.state.weapon.remaining,0);h.session.close();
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
  rooms.tick();assert.ok(states.gunner1.weapon.remaining>3.4);assert.equal(states.gunner2.weapon.remaining,0);
});
test('mortar landing preview indicates only its owner cooldown and updates while aim is held',()=>{
  let now=0;
  const rooms=createSailingRooms({clock:()=>now,countdownMs:0,encounterFactory:()=>createEncounter(defaults,course())});
  const room=rooms.create('https://example.test'),states={};
  rooms.connect(room.key,{send:s=>states.display=s,close(){}});
  const peers=['helm','gunner1','gunner2'].map(name=>{
    const m=rooms.join({invite:room.invite,name});
    return rooms.connect(m.key,{send:s=>states[name]=s,close(){}});
  });
  for(const p of peers)p.receive({type:'ready',ready:true});
  rooms.tick();rooms.tick();
  const aim={type:'aim',angle:90,power:.5};
  const fire={...aim,type:'fire'};
  const preview=name=>states.display.aims.find(a=>a.id===states[name].you);
  peers[1].receive(aim);peers[1].receive(fire);peers[1].receive(aim);peers[2].receive(aim);
  rooms.tick();
  assert.equal(preview('gunner1').coolingDown,true);
  assert.equal(preview('gunner2').coolingDown,false);
  assert.equal(preview('gunner1').blastRadius,1.9);
  assert.ok(states.gunner1.weapon.remaining>0);
  // A premature release cancels the preview, does not fire and does not queue.
  peers[1].receive(fire);rooms.tick();
  assert.equal(preview('gunner1'),undefined);assert.equal(states.display.shots.length,1);
  for(let i=0;i<106;i++){
    now+=1000/30;if(i%12===0)peers[1].receive(aim);rooms.tick();
  }
  assert.equal(states.gunner1.weapon.remaining,0);
  assert.equal(preview('gunner1').coolingDown,false);
  assert.equal(states.display.shots.length,0);
  peers[1].receive(fire);rooms.tick();assert.equal(states.display.shots.length,1);
  assert.equal(preview('gunner1'),undefined);
});
test('explosive developer scenario spawns at 20-second intervals with fresh IDs; reset restores schedule',()=>{
  const h=local('dev-attacker');
  h.step(599);assert.equal(h.state.enemies.length,0);
  h.step(1);assert.deepEqual(h.state.enemies.map(e=>e.id),[1]);
  h.step(600);assert.deepEqual(h.state.enemies.map(e=>e.id),[2]);h.session.close();
  const reset=local('dev-attacker');assert.deepEqual(reset.state.enemies.map(e=>e.id),[0]);
  reset.step(599);assert.equal(reset.state.enemies.length,0);reset.session.close();
});
test('cannon attacker closes, continuously orbits, fires on its cooldown and damages stationary crew',()=>{
  const g=createEncounter({...defaults,maxHp:1000},course([cannon(0,0,-16)])),e=g.enemies[0];
  const times=[],quadrants=new Set();let last=-Infinity;
  for(let i=0;i<900;i++){
    g.step(neutral);if(e.lastFire!==last){times.push(e.lastFire);last=e.lastFire;}
    if(i>180){
      assert.ok(e.speed>2);
      assert.ok(Math.hypot(e.x,e.z)>9.5&&Math.hypot(e.x,e.z)<10.5);
      quadrants.add((e.x>=0?'E':'W')+(e.z>=0?'S':'N'));
    }
  }
  assert.equal(quadrants.size,4);assert.ok(times.length>=9);
  assert.ok(times.every((t,i)=>i===0||Math.abs(t-times[i-1]-cannonDefaults.reload)<1e-7));
  assert.ok(g.ship.hp<1000);
  // The orbit is not anchored to the original player location.
  g.ship.x=30;g.step(neutral);assert.equal(e.circling,false);
  const distance=Math.hypot(e.x-g.ship.x,e.z-g.ship.z);step(g,120);
  assert.ok(Math.hypot(e.x-g.ship.x,e.z-g.ship.z)<distance-5);
});
test('10% faster enemy cannon remains dodgeable; crew uses the slower mortar',()=>{
  const dodge=createEncounter(defaults,course([cannon(0,0,-10)]));
  dodge.ship.heading=90;dodge.step(neutral);
  assert.equal(dodge.shots[0].speed,4.95);
  assert.equal(dodge.weaponStatus('gun').maxSpeed,7.125);
  step(dodge,80,{x:0,y:1});assert.equal(dodge.ship.hp,100);
});
test('circling attacker respects nearby reef and cliff boundaries',()=>{
  const reef={id:0,x:-8,z:-5,r:2};
  const g=createEncounter({...defaults,maxHp:1000},{...course([cannon(0,0,-12)],[reef]),left:-11,right:11});
  for(let i=0;i<900&&g.enemies.length;i++){
    g.step(neutral);
    const e=g.enemies[0];if(!e)break;
    assert.ok(e.x>=-11+e.r-1e-7&&e.x<=11-e.r+1e-7);
    assert.ok(Math.hypot(e.x-reef.x,e.z-reef.z)>=reef.r+e.r-1e-7);
  }
});
test('enemy cannon hits use armor, can hit other enemies, never hit launching hull and respect terrain',()=>{
  const g=createEncounter({...defaults,armor:5},course([cannon(0,0,-10)]));
  step(g,85);assert.equal(g.ship.hp,93);assert.equal(g.enemies[0].hp,80);
  const friendly=createEncounter(defaults,course([cannon(0,0,-10),cannon(1,0,-5,{activationRadius:0})]));
  step(friendly,40);assert.equal(friendly.enemies[1].hp,68);assert.equal(friendly.ship.hp,100);
  const blocked=createEncounter(defaults,course([cannon(0,0,-10)],[{id:0,x:0,z:-5,r:2}]));
  step(blocked,1);assert.equal(blocked.shots.length,0);
  const mined=createEncounter(defaults,course([cannon(0,0,-10)],[],[{id:0,x:0,z:-5}]));
  step(mined,40);assert.equal(mined.mines.length,0);assert.ok(mined.explosions.some(e=>e.id===0));
});
test('ordinary cannon ships produce only a cosmetic burst, and fresh hull collision damages both',()=>{
  const g=createEncounter(defaults,course([cannon(0,0,-8,{activationRadius:0})]));
  for(const owner of ['a','b','c','d'])assert.equal(g.fire(owner,'#fff',0,1,'cannon'),true);
  for(let i=0;i<60&&g.enemies.length;i++)g.step(neutral);
  assert.equal(g.enemies.length,0);assert.equal(g.explosions.length,1);assert.equal(g.explosions[0].kind,'ship');assert.equal(g.explosions[0].id,'enemy:0');assert.equal(g.ship.hp,100);
  step(g,30);assert.equal(g.explosions.length,0);assert.equal(g.ship.hp,100);
  const ram=createEncounter(defaults,course([cannon(0,0,-2,{activationRadius:0})]));
  ram.ship.speed=3;step(ram,10,{x:0,y:1});
  assert.ok(ram.ship.hp<100&&ram.enemies[0].hp<80);assert.equal(ram.explosions.length,2);assert.ok(ram.explosions.every(e=>e.kind==='impact'));
  assert.ok(Math.hypot(ram.ship.x-ram.enemies[0].x,ram.ship.z-ram.enemies[0].z)>=defaults.radius+cannonDefaults.radius-1e-8);
});
test('both cannon developer scenarios start directly in their respective role',()=>{
  const gun=local('dev-cannon');assert.equal(gun.state.phase,'playing');assert.equal(gun.state.enemies[0].type,'cannon');
  assert.equal(gun.state.players.find(p=>p.id===gun.state.you).role,'gunner-1');
  const helm=local('dev-cannon-helm');assert.equal(helm.state.phase,'playing');assert.equal(helm.state.players.find(p=>p.id===helm.state.you).role,'helm');
  helm.step(30,{type:'helm',x:0,y:1});assert.ok(helm.state.ship.speed>0);assert.equal(helm.state.weapon,undefined);
  gun.session.close();helm.session.close();
});

test('ordinary ship destruction cannot trigger nearby mines or hurt other ships; crew destruction is cosmetic',()=>{
  const g=createEncounter(defaults,course([cannon(0,0,-8,{activationRadius:0}),cannon(1,2,-8,{activationRadius:0})],[],[{id:0,x:0,z:-10}]));
  for(const owner of ['a','b','c','d'])g.fire(owner,'#fff',0,1,'cannon');
  for(let i=0;i<60&&g.enemies.length===2;i++)g.step(neutral);
  assert.deepEqual(g.enemies.map(e=>[e.id,e.hp]),[[1,80]]);
  assert.equal(g.mines.length,1);assert.equal(g.explosions[0].kind,'ship');
  const dead=createEncounter({...defaults,maxHp:5},course([cannon(0,0,-10)]));
  step(dead,100);assert.equal(dead.phase,'failed');
  assert.equal(dead.explosions.filter(e=>e.id==='crew'&&e.kind==='ship').length,1);
  const time=dead.time;step(dead,30);assert.equal(dead.time,time);
});
