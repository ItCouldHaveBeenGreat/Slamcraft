import test from 'node:test';
import assert from 'node:assert/strict';
import { createEncounter, defaults, chaserDefaults, chaserMovementAttributes, cannonDefaults, explosiveDefaults, towerDefaults, bossDefaults, chaserWave, map, clamp, leadShot, leadMortar, direction, shotParameters } from '../games/sailing/model.mjs';
import { createLocalSession } from '../games/sailing/local-session.mjs';
import { createSailingRooms } from '../multiplayer/sailing-rooms.mjs';
const neutral={x:0,y:0};
const course=(options={})=>({left:-50,right:50,start:50,end:-500,goal:null,reefs:[],mines:[],enemies:[],...options});
const enemy=(id,x,z,type='cannon',attributes={activationRadius:0})=>({id,x,z,type,heading:180,attributes});
const step=(g,n,input=neutral)=>{for(let i=0;i<n;i++)g.step(input);};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
function local(mode){
  let now=0,state;
  const session=createLocalSession({mode,clock:()=>now,onState:s=>state=s});session.tick(0);
  return {session,get state(){return state;},step(n,command){for(let i=0;i<n;i++){now+=1000/30;if(command&&i%2===0)session.send(command);session.tick();}}};
}
function hosted(c,humanGunner=false){
  let now=0,state,game,gunnerState;
  const service=createSailingRooms({clock:()=>now,countdownMs:0,encounterFactory:()=>game=createEncounter(c.pursuit===map.pursuit?{...defaults,sight:14}:defaults,c)});
  const room=service.create('https://example.test'),helm=service.join({invite:room.invite,name:'Helm'});
  service.connect(room.key,{send:s=>state=s,close(){}});
  const connectHelm=()=>service.connect(helm.key,{send(){},close(){}});
  let h=connectHelm(),gun;
  if(humanGunner){const member=service.join({invite:room.invite,name:'Human gunner'});
    gun=service.connect(member.key,{send:s=>gunnerState=s,close(){}});gun.receive({type:'ready',ready:true});}
  h.receive({type:'ready',ready:true});service.tick(0);service.tick(0);
  return {get state(){return state;},get game(){return game;},get gunnerState(){return gunnerState;},gun,
    pause(){h.disconnect();},resume(){h=connectHelm();service.tick(0);},
    step(n,command){for(let i=0;i<n;i++){now+=1000/30;if(command&&i%2===0)h.receive(command);service.tick();}}};
}
test('One-off delayed fixture appears once at 30 simulation seconds at the original start, not at the current crew',()=>{
  const g=createEncounter(defaults,course({delayedEnemies:chaserWave(),enemies:[enemy(7,35,-50)]}));
  step(g,899,{x:0,y:1});assert.equal(g.enemies.filter(e=>e.type==='chaser').length,0);
  g.step({x:0,y:1});
  assert.deepEqual(g.enemies.filter(e=>e.type==='chaser').map(e=>[e.id,e.x,e.z,e.speed,e.active]),[[8,-1.8,0,0,true],[9,1.8,0,0,true]]);
  const z=g.ship.z;assert.ok(z<-90);
  g.step({x:0,y:1});assert.ok(g.enemies.filter(e=>e.type==='chaser').every(e=>e.speed>0));
  step(g,899,{x:0,y:1});assert.equal(g.enemies.filter(e=>e.type==='chaser').length,2);
  const terminal=createEncounter(defaults,course({goal:{x:0,z:0,r:1},delayedEnemies:chaserWave(.1)}));
  step(terminal,10);assert.equal(terminal.phase,'won');assert.equal(terminal.enemies.length,0);
});
test('standard Chase repeats waves from original start, escalates at 44s, and countdown is authoritative',()=>{
  const g=createEncounter({...defaults,maxHp:1000},course({pursuit:map.pursuit,enemies:[enemy(7,35,-50)]}));
  assert.deepEqual(g.pursuit,{remaining:18,count:2});g.ship.z=-200;
  let elapsed=0,id=8,waveIndex=0;
  for(const [at,count] of [[18,2],[31,2],[44,3],[68,3],[92,3],[116,3]]){
    step(g,Math.round((at-elapsed)*30)-1);near(g.pursuit.remaining,1/30);assert.equal(g.pursuit.count,count);
    assert.equal(g.enemies.filter(e=>e.type==='chaser').length,0);
    g.step(neutral);
    const wave=g.enemies.filter(e=>e.type==='chaser');
    assert.equal(wave.length,count);assert.deepEqual(wave.map(e=>e.id),Array.from({length:count},()=>id++));
    assert.deepEqual(wave.map(e=>[e.x,e.z,e.speed]),count===2?[[-1.8,0,0],[1.8,0,0]]:[[-1.8,0,0],[1.8,0,0],[0,0,0]]);
    assert.ok(wave.every(e=>e.hp===52&&e.active));
    assert.ok(wave.every(e=>e.pursuitWave===waveIndex+1));
    if(count===3)assert.equal(wave[2].lane,2+waveIndex%2);
    near(g.pursuit.remaining,count===3?24:13);waveIndex++;
    // Destroy prior wave without advancing the schedule: future waves are independent.
    for(const e of wave)e.hp=0;g.step(neutral);elapsed=at+1/30;
  }
});
test('pursuit stops when encounter resolves and other scenarios have no countdown',()=>{
  const terminal=createEncounter(defaults,course({goal:{x:0,z:0,r:1},pursuit:{firstAt:.1,interval:20,tripleAt:70}}));
  step(terminal,20);assert.equal(terminal.phase,'won');assert.equal(terminal.enemies.length,0);assert.equal(terminal.pursuit,null);
  assert.equal(createEncounter(defaults,course()).pursuit,null);
  assert.deepEqual([explosiveDefaults.maxHp,cannonDefaults.maxHp,chaserDefaults.maxHp,towerDefaults.maxHp,bossDefaults.maxHp],[25,80,52,130,1200]);
});
test('chaser delay freezes during helm disconnect; reset creates a fresh schedule',()=>{
  const c=course({pursuit:{firstAt:1,interval:20,tripleAt:41}});
  const h=hosted(c);h.step(29);assert.equal(h.state.enemies.length,0);near(h.state.pursuit.remaining,1/30);
  h.pause();h.step(90);assert.equal(h.state.phase,'paused');assert.equal(h.game.enemies.length,0);near(h.game.time,29/30);near(h.state.pursuit.remaining,1/30);
  h.resume();h.step(1);assert.equal(h.game.enemies.length,2);assert.equal(h.state.enemies.length,2);near(h.state.pursuit.remaining,20);
  const fresh=hosted(c);assert.equal(fresh.game.enemies.length,0);fresh.step(30);assert.equal(fresh.state.enemies.length,2);
});
test('fast chasers close on a moving crew and fire normal cannonballs',()=>{
  const g=createEncounter({...defaults,maxHp:1000},course({delayedEnemies:chaserWave(5)}));
  step(g,150,{x:0,y:1});const first=g.enemies[0],initial=Math.hypot(first.x-g.ship.x,first.z-g.ship.z);
  let shotSeen=false,closest=initial,maxSpeed=0;
  for(let i=0;i<900;i++){g.step({x:0,y:1});
    maxSpeed=Math.max(maxSpeed,first.speed);closest=Math.min(closest,Math.hypot(first.x-g.ship.x,first.z-g.ship.z));
    shotSeen||=g.shots.some(s=>s.faction==='enemy'&&s.damage===10&&s.speed===4.95);}
  assert.ok(maxSpeed>defaults.maxSpeed&&maxSpeed<=chaserDefaults.pursuitMaxSpeed);
  assert.ok(closest<10&&closest<initial);assert.ok(shotSeen);
});
test('long-range pursuit boosts smoothly only when distant and aligned with the lane',()=>{
  const a=chaserDefaults;
  assert.equal(chaserMovementAttributes(a,25,0),a);
  assert.equal(chaserMovementAttributes(a,80,4),a);
  const full=chaserMovementAttributes(a,40,1);
  assert.equal(full.maxSpeed,12);assert.equal(full.acceleration,5);assert.equal(full.activeBrake,8);near(full.neutralBrake,2.65);
  const halfway=chaserMovementAttributes(a,32.5,0);
  near(halfway.maxSpeed,(4.8+12)/2);near(halfway.acceleration,3.5);
  const laneBlend=chaserMovementAttributes(a,40,2.5);near(laneBlend.maxSpeed,halfway.maxSpeed);
  assert.equal(chaserMovementAttributes(a,80).maxSpeed,12);
});
test('constant-velocity lead meets the predicted moving target with launch offset and rejects unreachable targets',()=>{
  const ship={x:0,z:0},target={x:0,z:-10,heading:90,speed:2};
  const aim=leadShot(ship,target);assert.ok(aim.angle>0&&aim.angle<90);
  const d=direction(aim.angle),shot=shotParameters(1),distance=defaults.radius+.1+shot.speed*aim.time;
  near(d.x*distance,target.x+2*aim.time);near(d.z*distance,target.z);
  assert.equal(leadShot(ship,{x:0,z:-40,heading:0,speed:0}),null);
  assert.equal(leadShot(ship,{x:0,z:-10,heading:0,speed:7}),null);
});
test('bots reserve sufficient damage rather than overfire, respect cooldown and share regular weapon mechanics',()=>{
  const h=hosted(course({gunnerBots:true,enemies:[enemy(0,0,-12,'explosive')]}));
  h.step(1);assert.equal(h.state.aims.length,1);assert.equal(h.state.aims[0].id,'bot:gunner-1');
  h.step(20);assert.equal(h.game.shots.length,1);
  assert.equal(h.game.shots[0].owner,'bot:gunner-1');assert.equal(h.game.shots[0].damage,36);
  assert.equal(h.game.weaponStatus('bot:gunner-1').remaining>0,true);
  h.step(100);assert.equal(h.game.enemies.length,0);assert.equal(h.game.ship.hp,100);
  assert.equal(h.game.weaponStatus('bot:gunner-2').remaining,0);
});
test('bots skip invisible targets and mines alone, but mortars can overfly obstacles',()=>{
  for(const c of [
    course({gunnerBots:true,enemies:[enemy(0,0,-24)]}),
    course({gunnerBots:true,mines:[{id:0,x:0,z:-6}]}),
  ]){
    const h=hosted(c);h.step(60);assert.equal(h.state.aims.length,0);assert.equal(h.game.shots.length,0);
  }
  const h=hosted(course({gunnerBots:true,enemies:[enemy(0,0,-12)],reefs:[{id:0,x:0,z:-6,r:2}],mines:[{id:0,x:0,z:-5}]}));
  h.step(120);assert.equal(h.game.enemies.length,0);assert.equal(h.game.mines.length,1);
});
test('mortar lead aims landing at a moving target, with charge matching its range',()=>{
  const ship={x:0,z:0,heading:0},target={x:0,z:-10,heading:90,speed:2,r:.6};
  const aim=leadMortar(ship,target);
  assert.ok(aim.power>0&&aim.power<1);near(aim.x,target.x+2*aim.time);near(aim.z,target.z);
  near(Math.hypot(aim.x,aim.z),defaults.radius+.1+4+20*aim.power);
});
test('human gunner seat remains owned by human, even disconnected; bot aims clear on pause and reacquire',()=>{
  const h=hosted(course({gunnerBots:true,enemies:[enemy(0,0,-12)]}),true);
  h.step(1);assert.deepEqual(h.state.aims.map(a=>a.id),['bot:gunner-2','bot:gunner-3']);
  assert.equal(h.gunnerState.weapon.remaining,0);h.gun.disconnect();
  h.pause();h.step(90);assert.equal(h.state.aims.length,0);assert.equal(h.game.shots.length,0);
  h.resume();h.step(1);assert.deepEqual(h.state.aims.map(a=>a.id),['bot:gunner-2','bot:gunner-3']);
  h.step(60);assert.ok(h.game.shots.every(s=>s.owner!=='bot:gunner-1'));
});
test('developer chaser and bot scenarios start with the proper roles, timing and isolated bot setting',()=>{
  const chasers=local('dev-chasers');assert.equal(chasers.state.enemies.length,0);chasers.step(149);
  assert.equal(chasers.state.enemies.length,0);chasers.step(1);assert.equal(chasers.state.enemies.length,2);
  chasers.step(40);assert.ok(chasers.state.shots.every(s=>s.faction==='enemy'));chasers.session.close();
  const bot=local('dev-bots');let seen=new Set();for(let i=0;i<450;i++){bot.step(1);for(const s of bot.state.shots)if(s.owner.startsWith('bot:'))seen.add(s.owner);}
  assert.equal(seen.size,3);assert.equal(bot.state.enemies.length,0);assert.ok(bot.state.ship.hp>0);bot.session.close();
  const isolated=local('dev-cannon');isolated.step(120);assert.ok(isolated.state.shots.every(s=>s.faction==='enemy'));isolated.session.close();
});
function runChase(cruise,course=map,waypoints=[[13,-9],[13,-248],[0,-273]]){
  const h=hosted(course),waveByEnemy=new Map(),engaged=new Set();
  let index=0,waves=0,previousCountdown=h.state.pursuit.remaining;
  for(let i=0;i<8100&&h.game.phase==='playing';i++){
    const ship=h.game.ship;
    let [x,z]=waypoints[index],dx=x-ship.x,dz=z-ship.z;
    if(Math.hypot(dx,dz)<1.5&&index<waypoints.length-1){[x,z]=waypoints[++index];dx=x-ship.x;dz=z-ship.z;}
    const error=((Math.atan2(dx,-dz)*180/Math.PI-ship.heading+540)%360)-180;
    h.step(1,i%2===0?{type:'helm',x:clamp(error/8,-1,1),y:Math.abs(error)>30||ship.speed>cruise?0:1}:undefined);
    if(h.state.pursuit&&h.state.pursuit.remaining>previousCountdown+1)waves++;
    previousCountdown=h.state.pursuit?.remaining??0;
    for(const e of h.game.enemies)if(e.pursuitWave)waveByEnemy.set(e.id,e.pursuitWave);
    for(const shot of h.game.shots){
      const wave=waveByEnemy.get(shot.botTargetId??shot.sourceEnemyId);
      if(wave)engaged.add(wave);
    }
  }
  assert.equal(h.state.phase,'won');assert.ok(h.state.ship.hp>0);
  const schedule=course.pursuit;let expected=0;for(let at=schedule.firstAt;at<=h.state.elapsed;at+=at>=schedule.tripleAt?(schedule.lateInterval??schedule.interval):schedule.interval)expected++;assert.equal(waves,expected);assert.equal(h.state.pursuit,null);
  return {time:h.state.elapsed,engaged:[...engaged].sort((a,b)=>a-b)};
}
test('full Chase: fast route engages at least three waves, slower cruising engages more waves',()=>{
  assert.deepEqual(map.pursuit,{firstAt:18,interval:13,tripleAt:44,lateInterval:24});
  const fast=runChase(3.5),medium=runChase(2.7),slow=runChase(2.3);
  assert.ok(fast.time>=75&&fast.time<=95);
  assert.ok(fast.engaged.length>=3,JSON.stringify(fast));
  assert.deepEqual(fast.engaged.slice(0,3),[1,2,3]);
  assert.ok(medium.time>fast.time&&medium.engaged.length>fast.engaged.length,JSON.stringify({fast,medium}));
  assert.ok(slow.time>medium.time&&slow.engaged.length>medium.engaged.length,JSON.stringify({medium,slow}));
});

test('even an unobstructed straight-line lower-bound traversal engages three waves',()=>{
  const straight=runChase(3.5,{...map,reefs:[],mines:[],towers:[],enemies:[]},[[0,-273]]);
  assert.ok(straight.time>=76&&straight.time<82,JSON.stringify(straight));
  assert.deepEqual(straight.engaged.slice(0,3),[1,2,3]);
});
