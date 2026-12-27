import test from 'node:test';
import assert from 'node:assert/strict';
import { createEncounter, defaults, map, moveShip, damage, shotParameters, segmentHitsCircle, clamp } from '../multiplayer/sailing-model.mjs';
import { createSailingRooms } from '../multiplayer/sailing-rooms.mjs';

test('helm accelerates, caps speed, turns in place, and brakes without reversing',()=>{
  const s={x:0,z:0,speed:0,heading:0};
  moveShip(s,{x:1,y:0},1);
  assert.equal(s.heading,70);assert.equal(s.speed,0);assert.equal(s.x,0);assert.equal(s.z,0);
  moveShip(s,{x:0,y:.5},1);assert.equal(s.speed,.6);
  moveShip(s,{x:0,y:1},10);assert.equal(s.speed,defaults.maxSpeed);
  const neutral={...s},active={...s};moveShip(neutral,{x:0,y:0},1);moveShip(active,{x:0,y:-1},1);
  assert.equal(neutral.speed,defaults.maxSpeed-defaults.neutralBrake);
  assert.equal(active.speed,defaults.maxSpeed-defaults.activeBrake);
  moveShip(active,{x:0,y:-1},10);assert.equal(active.speed,0);
});
test('north heading moves toward negative z; solid reef damage and goal outcome',()=>{
  const course={left:-5,right:5,start:2,end:-12,goal:{x:0,z:-10,r:1},reefs:[{id:0,x:0,z:-3,r:1}]};
  const g=createEncounter(defaults,course);
  for(let i=0;i<100;i++)g.step({x:0,y:1});
  assert.ok(g.ship.z>=-3+1+defaults.terrainRadius-1e-7);assert.ok(g.ship.hp<100);assert.ok(g.ship.hp>75);
  assert.ok(g.ship.speed<1);
  g.ship.x=0;g.ship.z=-9.5;g.step({x:0,y:0});assert.equal(g.phase,'won');
  const dead=createEncounter(defaults,course);dead.ship.hp=0;dead.ship.z=-10;dead.step({x:0,y:0});assert.equal(dead.phase,'failed');
  const wall=createEncounter(defaults,course);wall.ship.x=4.2;wall.ship.heading=90;wall.ship.speed=3;wall.step({x:0,y:1},.1);assert.ok(wall.ship.x<=5-defaults.terrainRadius);assert.ok(wall.ship.hp<100);
});
test('charge controls range separately, shots use world direction and weapon cooldown, hit testing crosses obstacles',()=>{
  const a=shotParameters(.2),b=shotParameters(1);assert.ok(b.range>a.range);assert.ok(b.speed>a.speed);assert.ok(b.range/a.range>b.speed/a.speed);
  const g=createEncounter();g.ship.heading=90;
  assert.equal(g.fire('gun','#ff0000',0,1,'cannon'),true);assert.equal(g.shots[0].dx,0);assert.equal(g.shots[0].dz,-1);
  assert.equal(g.fire('gun','#ff0000',0,1,'cannon'),false);
  assert.equal(g.fire('other','#00ff00',90,1,'cannon'),true);
  for(let i=0;i<30;i++)g.step({x:0,y:0});assert.equal(g.fire('gun','#ff0000',0,1,'cannon'),false);
  for(let i=0;i<30;i++)g.step({x:0,y:0});assert.equal(g.fire('gun','#ff0000',0,1,'cannon'),true);
  assert.ok(segmentHitsCircle(0,0,0,-10,{x:0,z:-5,r:.5}));assert.equal(segmentHitsCircle(0,0,0,-10,{x:2,z:-5,r:.5}),false);
  assert.equal(damage(12,5),7);assert.equal(damage(3,5),0);
});
test('rooms gate readiness, lock roles, separate credentials and preserve encounter on helm reconnect',()=>{
  let now=0;const service=createSailingRooms({clock:()=>now});
  const room=service.create('https://example.test'),helm=service.join({invite:room.invite,name:'Helm'}),gun=service.join({invite:room.invite,name:'Gunner'});
  assert.match(room.qr,/^data:image\/gif;base64,/);
  const open=(key)=>{let state;const link={send:p=>{if(p.type==='state')state=p},close(){}};
    const peer=service.connect(key,link);return {peer,get state(){return state}};};
  const display=open(room.key),h=open(helm.key),g=open(gun.key);
  service.tick();assert.equal(display.state.phase,'lobby');assert.equal(display.state.players.length,2);assert.notEqual(display.state.players[0].color,display.state.players[1].color);
  h.peer.receive({type:'ready',ready:true});g.peer.receive({type:'ready',ready:true});service.tick();assert.equal(display.state.phase,'countdown');
  now=2000;g.peer.receive({type:'ready',ready:false});service.tick();assert.equal(display.state.phase,'lobby');
  g.peer.receive({type:'ready',ready:true});service.tick();now=7000;service.tick();assert.equal(display.state.phase,'playing');
  assert.throws(()=>service.join({invite:room.invite,name:'Late'}),/started/);
  g.peer.receive({type:'helm',x:1,y:1});service.tick();assert.equal(display.state.ship.speed,0);
  g.peer.receive({type:'role',role:'helm'});service.tick();assert.equal(g.state.players.find(p=>p.id===gun.id).role,'gunner-1');
  h.peer.receive({type:'helm',x:0,y:1});g.peer.receive({type:'aim',angle:60,power:.8});service.tick();assert.ok(display.state.ship.speed>0);assert.equal(display.state.aims[0].angle,60);
  g.peer.receive({type:'fire',angle:60,power:.8});service.tick();assert.equal(display.state.aims.length,0);assert.equal(display.state.shots.length,1);
  h.peer.disconnect();service.tick();assert.equal(display.state.phase,'paused');const elapsed=display.state.elapsed;now+=3000;service.tick();assert.equal(display.state.elapsed,elapsed);
  const rejoin=open(helm.key);service.tick();assert.equal(display.state.phase,'playing');assert.equal(rejoin.state.you,helm.id);assert.equal(rejoin.state.players.find(p=>p.id===helm.id).color,display.state.players[0].color);
});
test('rooms enforce five human seats, unique roles, invalid credentials and cross-room isolation',()=>{
  const rooms=createSailingRooms(),a=rooms.create('https://example.test'),b=rooms.create('https://example.test');
  const members=Array.from({length:5},(_,i)=>rooms.join({invite:a.invite,name:'Player '+i}));
  assert.throws(()=>rooms.join({invite:a.invite,name:'sixth'}),/full/);
  assert.throws(()=>rooms.connect('invalid',{send(){},close(){}}),/expired/);
  let stateA,stateB;
  rooms.connect(a.key,{send:v=>stateA=v,close(){}});
  rooms.connect(b.key,{send:v=>stateB=v,close(){}});
  rooms.tick();assert.equal(stateA.players.length,5);assert.equal(stateB.players.length,0);
  assert.equal(new Set(stateA.players.map(p=>p.color)).size,5);assert.equal(new Set(stateA.players.map(p=>p.role)).size,5);
  assert.equal(members.length,5);
});

test('the shorter Chase course has a collision-free navigation route in about 80–90 seconds',()=>{
  const g=createEncounter(defaults,{...map,pursuit:null}),waypoints=[[13,-9],[13,-248],[0,-273]];
  let index=0;
  while(g.phase==='playing'&&g.time<140){
    const [x,z]=waypoints[index],dx=x-g.ship.x,dz=z-g.ship.z;
    if(Math.hypot(dx,dz)<1.5&&index<waypoints.length-1){index++;continue;}
    const target=Math.atan2(dx,-dz)*180/Math.PI;
    const error=((target-g.ship.heading+540)%360)-180;
    g.step({x:clamp(error/8,-1,1),y:Math.abs(error)>30?0:1});
  }
  assert.equal(g.phase,'won');
  assert.equal(g.ship.hp,defaults.maxHp);
  assert.ok(g.time>=75&&g.time<=95, 'route took '+g.time+' seconds');
  assert.equal(g.collected,0);
});

test('crew terrain radius is 30% smaller without changing combat or pickup radius',()=>{
  assert.equal(defaults.terrainRadius,defaults.radius*.7);
  const course={left:-5,right:5,start:4,end:-20,reefs:[{id:0,x:0,z:-4,r:1}],pickups:[{id:0,x:3.1,z:-8,r:.7}]};
  const g=createEncounter(defaults,course);g.ship.x=1.74;
  for(let i=0;i<150;i++)g.step({x:0,y:1});
  assert.ok(g.ship.z<-8);assert.equal(g.ship.hp,100);
  // 1.36 from the collectible: outside terrain radius + pickup radius (1.33)
  // but inside the unchanged combat/pickup radius + pickup radius (1.6).
  assert.equal(g.collected,1);
  const old=createEncounter({...defaults,terrainRadius:defaults.radius},course);old.ship.x=1.74;
  for(let i=0;i<150;i++)old.step({x:0,y:1});
  assert.ok(old.ship.hp<100);
  const cliff=createEncounter(defaults,{...course,reefs:[],pickups:[]});
  cliff.ship.x=4.3;cliff.step({x:0,y:1});assert.equal(cliff.ship.x,4.3);assert.equal(cliff.ship.hp,100);
});
