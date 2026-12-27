import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,moveShip,normalizeHelmVector,directionalHelmInput,createEncounter} from '../games/sailing/model.mjs';
import {directionStickPoint,createHelmLever} from '../games/sailing/helm-input.mjs';
import {createLocalSession} from '../games/sailing/local-session.mjs';
import {createRoomCore} from '../games/sailing/room-core.mjs';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const dt=1/30;
const course={left:-100,right:100,start:100,end:-100,reefs:[],mines:[]};
test('directional pad preserves physical compass angle, radial saturation and dead zone',()=>{
  const rect={left:10,top:20,width:200,height:400};
  assert.deepEqual(directionStickPoint(110,220,rect),{x:0,y:0});
  const diagonal=directionStickPoint(155,175,rect);
  close(diagonal.x,.5);close(diagonal.y,.5);
  const far=directionStickPoint(210,120,rect);
  close(far.x,Math.SQRT1_2);close(far.y,Math.SQRT1_2);
  close(Math.hypot(...Object.values(normalizeHelmVector(1e308,1e308))),1);
  assert.deepEqual(directionalHelmInput({heading:0},{x:.03,y:.03},dt),{x:0,y:0});
  close(directionalHelmInput({heading:0},{x:0,y:.53},dt).y,.5);
  close(directionalHelmInput({heading:0},{x:1,y:1},dt).y,1);
});
test('authority turns at the configured rate, follows shortest compass path, converges without spin',()=>{
  const config={...defaults,turnSpeed:45,acceleration:2},ship={x:0,z:0,heading:0,speed:0};
  const south={x:0,y:-1};
  assert.deepEqual(directionalHelmInput(ship,south,dt,config),{x:-1,y:1});
  moveShip(ship,directionalHelmInput(ship,south,dt,config),dt,config);
  close(ship.heading,358.5);assert.ok(ship.z<0);close(ship.speed,2*dt);
  for(let i=1;i<120;i++)moveShip(ship,directionalHelmInput(ship,south,dt,config),dt,config);
  close(ship.heading,180);
  for(let i=0;i<120;i++)moveShip(ship,directionalHelmInput(ship,south,dt,config),dt,config);
  close(ship.heading,180);close(ship.speed,config.maxSpeed);
  const northEast={x:Math.sin(Math.PI/180),y:Math.cos(Math.PI/180)};
  ship.heading=359.5;moveShip(ship,directionalHelmInput(ship,northEast,dt,config),dt,config);close(ship.heading,1);
  assert.equal(directionalHelmInput(ship,northEast,dt,config).x,0);
  const northWest={x:-Math.sin(Math.PI/180),y:Math.cos(Math.PI/180)};
  ship.heading=.5;moveShip(ship,directionalHelmInput(ship,northWest,dt,config),dt,config);close(ship.heading,359);
  const west=directionalHelmInput({heading:0},{x:-.5,y:0},dt,config);assert.equal(west.x,-1);assert.ok(west.y>0&&west.y<1);
});
test('local helm release holds world heading, then center brakes without spinning',()=>{
  let now=0,state;const s=createLocalSession({mode:'solo',clock:()=>now,onState:v=>state=v}),lever=createHelmLever();
  const advance=n=>{for(let i=0;i<n;i++){now+=1000/30;const v=lever.command();if(v&&i%2===0)s.send({type:'helm-direction',...v});s.tick();}};
  s.tick(0);s.send({type:'ready',ready:true});advance(153);assert.equal(state.phase,'playing');
  lever.set(1,0);lever.release();advance(90);close(state.ship.heading,90);assert.ok(state.ship.speed>3);
  const x=state.ship.x;advance(30);close(state.ship.heading,90);assert.ok(state.ship.x>x);
  lever.set(0,0);lever.release();advance(180);close(state.ship.heading,90);close(state.ship.speed,0);
  s.close();
});
test('directional network command role gating, expiry, legacy switch and reconnect reset',()=>{
  let id=0,now=0,g,state;
  const service=createRoomCore({secret:()=>String(++id),makeInvite:()=>({}),RoomError:Error,clock:()=>now,countdownMs:0,encounterFactory:()=>g=createEncounter(defaults,course)});
  const r=service.create('https://example.com'),h=service.join({invite:r.invite,name:'Helm'}),gun=service.join({invite:r.invite,name:'Gunner'});
  const display=service.connect(r.key,{send:s=>state=structuredClone(s),close(){}}),connect=()=>service.connect(h.key,{send(){},close(){}});
  let helm=connect();const other=service.connect(gun.key,{send(){},close(){}});
  helm.receive({type:'ready',ready:true});other.receive({type:'ready',ready:true});service.tick(0);service.tick(0);
  const tick=(ms=1000/30)=>{now+=ms;service.tick(dt);};
  other.receive({type:'helm-direction',x:1,y:0});tick();close(g.ship.heading,0);close(g.ship.speed,0);
  helm.receive({type:'helm-direction',x:Infinity,y:0});tick();close(g.ship.speed,0);
  for(let i=0;i<60;i++){if(i%2===0)helm.receive({type:'helm-direction',x:1,y:0});tick();}
  close(g.ship.heading,90);assert.ok(g.ship.speed>2);
  helm.receive({type:'helm-direction',x:0,y:1});tick();const heading=g.ship.heading;
  tick(600);close(g.ship.heading,heading);assert.ok(g.ship.speed<2.5);
  // Both modes share neutral; switching does not reinterpret the old target.
  helm.receive({type:'helm',x:0,y:0});tick();close(g.ship.heading,heading);
  helm.receive({type:'helm',x:-1,y:0});tick();close(g.ship.heading,heading-defaults.turnSpeed*dt);
  helm.receive({type:'helm-direction',x:1,y:0});tick();const pausedHeading=g.ship.heading;
  helm.disconnect();tick(600);assert.equal(state.phase,'paused');close(g.ship.heading,pausedHeading);
  helm=connect();tick();assert.equal(state.phase,'playing');tick();close(g.ship.heading,pausedHeading);
  display.disconnect();other.disconnect();helm.disconnect();
});
