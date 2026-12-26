import test from 'node:test';
import assert from 'node:assert/strict';
import {createEncounter,defaults,specialWeapons,weaponProfile,blastDamage} from '../games/sailing/model.mjs';
import {createLocalSession} from '../games/sailing/local-session.mjs';
import {createSailingRooms} from '../multiplayer/sailing-rooms.mjs';
import {createShotInterpolator} from '../games/sailing/presentation.mjs';
const neutral={x:0,y:0};
const enemy=(id,x,z,attributes={})=>({id,type:'cannon',x,z,heading:180,attributes:{activationRadius:0,...attributes}});
const course=(options={})=>({left:-50,right:50,start:50,end:-50,goal:null,reefs:[],mines:[],enemies:[],...options});
const step=(g,n)=>{for(let i=0;i<n;i++)g.step(neutral);};
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-7,`${x} != ${y}`);
function local(mode){
  let now=0,state;const session=createLocalSession({mode,clock:()=>now,onState:s=>state=s});session.tick(0);
  return {session,get state(){return state;},step(n,command){for(let i=0;i<n;i++){now+=1000/30;if(command&&i%2===0)session.send(command);session.tick();}}};
}
function fire(l,angle,power=1){l.session.send({type:'aim',angle,power});l.session.send({type:'fire',angle,power});l.step(1);}
test('special weapon profiles are independent and Mortar is the default',()=>{
  const g=createEncounter({...defaults,weaponOverrides:{rapid:{shotDamage:8}}},course());
  assert.equal(g.weaponStatus('gun').damage,36);assert.equal(g.weaponStatus('gun','rapid').damage,8);
  assert.equal(g.weaponStatus('gun','torpedo').minSpeed,2.8);
  assert.equal(g.weaponStatus('second','mortar').blastRadius,1.9);
  assert.equal(weaponProfile('invalid').name,'Mortar');
  assert.ok(Object.isFrozen(specialWeapons.rapid));
});
test('guided torpedo launches, steers only for owner, obeys turn/speed, and expires harmlessly',()=>{
  const g=createEncounter(defaults,course({left:-200,right:200,start:200,end:-200}));
  assert.equal(g.fire('gun','#fff',0,1,'torpedo'),true);
  const t=g.shots[0];assert.equal(t.speed,2.8);assert.equal(t.heading,0);
  assert.equal(g.fire('gun','#fff',0,1,'torpedo'),false);
  assert.equal(g.steerTorpedo('other',1,1),false);
  assert.equal(g.steerTorpedo('gun',1,1),true);
  step(g,10);near(t.heading,125/3);assert.ok(t.speed>2.8);
  for(let i=0;i<30;i++){g.steerTorpedo('gun',0,1);g.step(neutral);}
  assert.equal(t.speed,3);
  const heading=t.heading;g.steerTorpedo('gun',1,1);step(g,30);
  const h=t.heading;assert.notEqual(h,heading);step(g,30);near(t.heading,h);
  assert.ok(t.speed<3);
  step(g,300);assert.equal(g.shots.length,0);assert.equal(g.explosions.length,0);assert.equal(g.ship.hp,100);
  assert.equal(g.weaponStatus('gun','torpedo').remaining,0);assert.equal(g.fire('gun','#fff',90,1,'torpedo'),true);
});
test('torpedo swept contact splashes clustered hulls with flat armor, no direct crew damage',()=>{
  const g=createEncounter(defaults,course({enemies:[enemy(0,0,-6),enemy(1,2.5,-6,{armor:5}),enemy(2,12,-6)]}));
  assert.ok(g.fire('gun','#fff',0,1,'torpedo'));
  for(let i=0;i<90&&g.shots.length;i++){g.steerTorpedo('gun',0,1);g.step(neutral);}
  const blast=g.explosions.find(e=>e.kind==='weapon');assert.ok(blast);assert.equal(blast.radius,4.5);
  const e=g.enemies.find(e=>e.id===1);near(e.hp,80-blastDamage(Math.hypot(e.x-blast.x,e.z-blast.z),e.r,4.5,65,5));
  const hit=g.enemies.find(e=>e.id===0);near(hit.hp,80-blastDamage(Math.hypot(hit.x-blast.x,hit.z-blast.z),hit.r,4.5,65));assert.equal(g.enemies.find(e=>e.id===2).hp,80);assert.equal(g.ship.hp,100);
  const reef=createEncounter(defaults,course({reefs:[{id:0,x:0,z:-3,r:.8}],mines:[{id:0,x:1,z:-3.5}]}));
  reef.fire('gun','#fff',0,1,'torpedo');step(reef,30);
  assert.equal(reef.mines.length,0);assert.ok(reef.ship.hp<100);assert.ok(reef.explosions.some(e=>e.kind==='weapon'));
  const wall=createEncounter(defaults,course({right:3}));
  wall.fire('gun','#fff',90,1,'torpedo');step(wall,20);
  assert.equal(wall.shots.length,0);near(wall.explosions[0].x,3-specialWeapons.torpedo.radius);
  assert.equal(wall.ship.hp,100);
});
test('mortar ignores overflown objects and applies landing-time splash only',()=>{
  const g=createEncounter(defaults,course({reefs:[{id:0,x:0,z:-7,r:2}],enemies:[enemy(0,0,-5),enemy(1,0,-14),enemy(2,2.5,-14),enemy(3,10,-14)]}));
  assert.ok(g.fire('gun','#fff',0,.45,'mortar'));
  step(g,20);assert.ok(g.shots[0].height>2);assert.equal(g.enemies[0].hp,80);assert.equal(g.explosions.length,0);
  step(g,17);assert.equal(g.enemies[1].hp,80);
  // Move a target away before landing and another into the circle.
  g.enemies[2].x=10;g.enemies[3].x=2;
  step(g,20);assert.equal(g.shots.length,0);
  const b=g.explosions.find(e=>e.kind==='weapon');assert.ok(b);near(b.z,-14);
  assert.equal(g.enemies[0].hp,80);assert.equal(g.enemies[1].hp,44);assert.equal(g.enemies[2].hp,80);assert.ok(g.enemies[3].hp<80);assert.equal(g.ship.hp,100);
  assert.equal(g.fire('gun','#fff',0,1,'mortar'),false);
});
test('mortar has a half-radius splash and 5% slower travel, with precise landing falloff',()=>{
  const g=createEncounter(defaults,course({enemies:[enemy(0,0,-14),enemy(1,2,-14),enemy(2,-2.8,-14)]}));
  assert.ok(g.fire('gun','#fff',0,.45));
  assert.equal(g.shots[0].speed,7.125);assert.equal(g.shots[0].blastRadius,1.9);
  const ticks=Math.ceil(13/7.125*30);
  step(g,ticks-1);assert.ok(g.shots.length);assert.equal(g.enemies[0].hp,80);
  step(g,1);assert.equal(g.shots.length,0);
  const b=g.explosions.find(e=>e.kind==='weapon');assert.equal(b.radius,1.9);near(b.z,-14);
  assert.equal(g.enemies[0].hp,44);
  near(g.enemies[1].hp,80-blastDamage(2,g.enemies[1].r,1.9,36));
  assert.equal(g.enemies[2].hp,80);
});
test('rapid hold sends repeated rate-limited cannon rounds, release and input timeout stop emission',()=>{
  const l=local('dev-rapid');assert.equal(l.state.weapon.type,'rapid');
  // Ordinary aim/fire does not authorize rapid firing.
  fire(l,90);assert.equal(l.state.shots.filter(s=>s.faction==='crew').length,0);
  l.step(31,{type:'hold',angle:90});const shots=l.state.shots.filter(s=>s.faction==='crew');
  assert.equal(shots.length,4);assert.ok(shots.every(s=>s.damage===6&&s.speed===8));
  l.session.send({type:'cancel'});l.step(15);assert.equal(l.state.shots.filter(s=>s.faction==='crew').length,4);
  l.session.send({type:'hold',angle:90});l.step(30);
  const lastId=Math.max(...l.state.shots.filter(s=>s.faction==='crew').map(s=>s.id));
  l.step(30);assert.ok(l.state.shots.filter(s=>s.faction==='crew').every(s=>s.id<=lastId));
  l.session.close();
});
test('real developer fixtures equip each special controller, reset and authority expose only own torpedo',()=>{
  const t=local('dev-torpedo');fire(t,0);assert.equal(t.state.weapon.torpedo,undefined);
  t.session.send({type:'launch'});t.step(1);
  assert.ok(t.state.weapon.torpedo);assert.equal(t.state.weapon.type,'torpedo');
  t.step(10,{type:'torpedo',x:1,y:1});assert.ok(t.state.weapon.torpedo.heading>0);
  assert.ok(t.state.shots.every(s=>s.profile===undefined&&s.input===undefined));
  t.session.close();const fresh=local('dev-torpedo');assert.equal(fresh.state.weapon.torpedo,undefined);assert.equal(fresh.state.weapon.remaining,0);fresh.session.close();
  const m=local('dev-mortar');assert.equal(m.state.weapon.type,'mortar');fire(m,0,.45);m.step(60);assert.ok(m.state.enemies.some(e=>e.hp<80));m.session.close();
  const tower=local('dev-tower');assert.equal(tower.state.enemies[0].type,'tower');assert.equal(tower.state.weapon.type,'mortar');tower.session.close();
});
test('tower stays on its supporting island, fires beyond ship range and can be destroyed from exposed side',()=>{
  const reef={id:0,x:0,z:-23,r:3},g=createEncounter(defaults,course({reefs:[reef],towers:[{id:0,reefId:0,bearing:180}]}));
  const t=g.enemies[0],x=t.x,z=t.z;g.step(neutral);
  assert.ok(Math.hypot(x,z)>12);assert.equal(g.shots[0].owner,'enemy:0');
  assert.ok(Math.hypot(g.shots[0].x-reef.x,g.shots[0].z-reef.z)>reef.r);
  step(g,150);assert.equal(t.x,x);assert.equal(t.z,z);assert.equal(t.speed,0);assert.ok(g.ship.hp<100);
  for(const owner of ['a','b','c','d','e','f','g','h'])assert.ok(g.fire(owner,'#fff',0,1,'cannon'));
  step(g,140);assert.equal(g.enemies.length,0);assert.equal(g.course.reefs[0],reef);
  const blocked=createEncounter(defaults,course({reefs:[reef,{id:1,x:0,z:-10,r:2}],towers:[{id:0,reefId:0,bearing:180}]}));
  step(blocked,30);assert.equal(blocked.shots.length,0);
});
test('mortar height interpolates between authoritative snapshots without overshooting',()=>{
  const i=createShotInterpolator();i.update([{id:1,x:0,z:0,height:0}],0,100);
  i.update([{id:1,x:0,z:-1,height:2}],.067,167);
  const middle=i.sample(200)[0];assert.ok(middle.height>0&&middle.height<2);
  assert.equal(i.sample(300)[0].height,2);
});
test('different human slots use assigned weapons, cannot spoof or steer other owner torpedo, and pause clears holds',()=>{
  let now=0,game,display,gunState,rapidState;
  const service=createSailingRooms({clock:()=>now,countdownMs:0,encounterFactory:()=>game=createEncounter(defaults,course({weaponsByRole:{'gunner-1':'torpedo','gunner-2':'rapid'}}))});
  const room=service.create('https://example.test');
  const connect=(name,receive)=>{const member=service.join({invite:room.invite,name});const peer=service.connect(member.key,{send:receive,close(){}});peer.receive({type:'ready',ready:true});return {member,peer};};
  service.connect(room.key,{send:s=>display=s,close(){}});
  const h=connect('Helm',()=>{}),g=connect('Torpedo',s=>gunState=s),r=connect('Rapid',s=>rapidState=s);
  service.tick(0);service.tick(0);
  g.peer.receive({type:'aim',angle:0,power:1});g.peer.receive({type:'fire',angle:0,power:1,weapon:'rapid'});
  assert.equal(game.shots.length,0);g.peer.receive({type:'launch',angle:90,weapon:'rapid'});
  assert.equal(game.shots[0].heading,game.ship.heading);
  r.peer.receive({type:'torpedo',x:1,y:1});r.peer.receive({type:'hold',angle:90});
  service.tick();assert.ok(gunState.weapon.torpedo);assert.equal(rapidState.weapon.torpedo,undefined);
  assert.equal(display.weapon,undefined);assert.equal(game.shots.find(s=>s.kind==='torpedo').input.x,0);
  h.peer.disconnect();const elapsed=game.time;for(let i=0;i<60;i++){now+=1000/30;service.tick();}
  assert.equal(game.time,elapsed);assert.equal(display.aims.length,0);assert.equal(game.shots.find(s=>s.kind==='torpedo').input.y,0);
});
