import test from 'node:test';
import assert from 'node:assert/strict';
import {createEncounter, defaults, map, minefieldMap, battleMap} from '../games/sailing/model.mjs';
import {createRoomCore} from '../games/sailing/room-core.mjs';
const neutral={x:0,y:0};
for(const [name,course] of [['Chase',map],['Minefield',minefieldMap]])test(name+' reward boxes are reachable, unique and genuinely off the default route',()=>{
  assert.equal(course.pickups.length,name==='Chase'?2:5);
  assert.equal(new Set(course.pickups.map(p=>p.id)).size,course.pickups.length);
  for(const box of course.pickups){
    assert.ok(box.x>=course.left+defaults.radius&&box.x<=course.right-defaults.radius);
    assert.ok(box.z>=course.end+defaults.radius&&box.z<=course.start-defaults.radius);
    assert.ok(course.reefs.every(r=>Math.hypot(r.x-box.x,r.z-box.z)>r.r+defaults.radius));
    assert.ok(course.mines.every(m=>Math.hypot(m.x-box.x,m.z-box.z)>(m.r??defaults.mineRadius)+defaults.radius));
  }
  const extra=name==='Chase'?course.pickups:course.pickups.slice(3);
  assert.ok(extra.every(p=>Math.abs(p.x)>=(name==='Chase'?12.5:14.5)));
  assert.ok(extra.every(p=>Math.abs(p.x)>defaults.radius+p.r));
  const g=createEncounter(defaults,{...course,gunnerBots:false,enemies:[],towers:[],pursuit:null});
  for(const box of course.pickups){
    Object.assign(g.ship,{x:box.x,z:box.z});g.step(neutral);
    assert.ok(!g.pickups.some(p=>p.id===box.id));assert.equal(g.ship.hp,defaults.maxHp);
  }
  assert.equal(g.collected,course.pickups.length);g.step(neutral);assert.equal(g.collected,course.pickups.length);
  const fresh=createEncounter(defaults,course);assert.equal(fresh.collected,0);assert.equal(fresh.pickups.filter(p=>p.kind==='upgrade').length,course.pickups.length);
});
test('boss arena starts without floating reward boxes',()=>{
  assert.equal(createEncounter(defaults,battleMap).pickups.length,0);
});
for(const [mode,course] of [['chase',map],['minefield',minefieldMap]])test(mode+' reward box counter does not reveal hidden locations and each new box grants all roles a roll',()=>{
  let id=0,g,display,helm;
  const core=createRoomCore({secret:()=>String(++id),makeInvite:()=>({}),RoomError:Error,countdownMs:0,debriefMs:0,rng:()=>0,progression:true,encounterFactory:(_mode,config)=>g=createEncounter(config,{...course,enemies:[],towers:[],pursuit:null})});
  const room=core.create('https://example.com',mode),player=core.join({invite:room.invite,name:'Helm'});
  core.connect(room.key,{send:s=>display=structuredClone(s),close(){}});
  const h=core.connect(player.key,{send:s=>helm=structuredClone(s),close(){}});
  h.receive({type:'ready',ready:true});core.tick(0);core.tick(0);
  assert.equal(display.pickupTotal,course.pickups.length);assert.equal(display.collected,0);assert.equal(display.pickups.length,0);assert.equal(display.treasures,undefined);assert.equal(helm.pickups,undefined);
  for(const box of course.pickups.slice(-2)){
    Object.assign(g.ship,{x:box.x,z:box.z,speed:0});core.tick();
    assert.equal(display.pickupTotal,course.pickups.length);assert.ok(!display.pickups.some(p=>p.id===box.id));
  }
  assert.equal(display.collected,2);Object.assign(g.ship,course.goal);core.tick();
  assert.equal(display.phase,'upgrading');assert.deepEqual(display.reward,{carryIn:0,collectedGold:200,completionGold:100,available:300,spent:300,total:3,carryOver:0});assert.equal(display.gold,0);
  assert.equal(helm.draft.remaining,3);assert.ok(display.upgrades.filter(u=>u.bot).every(u=>u.history.length===3));
});

// Steer through the actual inlet without teleporting between waypoints. Stop
// and turn in place so this tests both the entrance clearance and real exit.
function pilotTo(g,x,z){
  for(let n=0;n<1500;n++){
    const s=g.ship,dx=x-s.x,dz=z-s.z,d=Math.hypot(dx,dz);
    if(d<.25&&s.speed<.12)return;
    const error=((Math.atan2(dx,-dz)*180/Math.PI-s.heading+540)%360)-180;
    const throttle=Math.abs(error)>8||d<=s.speed*s.speed/(2*defaults.activeBrake)+.15?-1:s.speed>2.2?0:1;
    g.step({x:Math.max(-1,Math.min(1,error/(defaults.turnSpeed/30))),y:throttle});
  }
  assert.fail('Unable to reach waypoint '+x+','+z+' from '+JSON.stringify(g.ship));
}
test('Chase inlet physically requires backtracking and can be navigated without damage',()=>{
  const [box]=map.pickups,g=createEncounter(defaults,{...map,gunnerBots:false,enemies:[],towers:[],pursuit:null});
  // Entry from south; east arm and north cap are connected to the west cliff.
  const wall=map.reefs.slice(16,21);
  for(let i=1;i<wall.length;i++)assert.ok(Math.hypot(wall[i].x-wall[i-1].x,wall[i].z-wall[i-1].z)<wall[i].r+wall[i-1].r);
  assert.ok(wall.at(-1).x-wall.at(-1).r<=map.left);
  // Box must be appreciably inside the arm; no pickup through wall/cap.
  assert.ok(box.z<wall[0].z-10);
  for(const r of wall)assert.ok(Math.hypot(r.x-box.x,r.z-box.z)>r.r+defaults.radius+box.r);
  Object.assign(g.ship,{x:box.x,z:-77.85,heading:0});
  pilotTo(g,box.x,box.z);assert.equal(g.collected,1);assert.equal(g.ship.hp,100);
  pilotTo(g,box.x,-79.85);assert.equal(g.ship.hp,100);assert.ok(g.ship.z>-80.85);
  pilotTo(g,-3,-79.85);assert.equal(g.ship.hp,100);
});
test('fortified cache has a closed chain-connected ring, two covering towers and a safe ranged clear',()=>{
  const box=map.pickups[1],ring=map.mines.filter(m=>m.rewardCache);assert.equal(ring.length,6);
  for(let i=0;i<ring.length;i++){
    const a=ring[i],b=ring[(i+1)%ring.length],d=Math.hypot(a.x-b.x,a.z-b.z);
    assert.ok(d<=defaults.mineChainRadius);assert.ok(d<2*(defaults.radius+defaults.mineRadius));
    assert.ok(Math.hypot(a.x-box.x,a.z-box.z)>defaults.radius+box.r);
  }
  const g=createEncounter(defaults,{...map,gunnerBots:false,enemies:[],pursuit:null});
  const towers=g.enemies.filter(e=>e.type==='tower'&&[21,22].includes(e.supportId));assert.equal(towers.length,2);
  assert.ok(towers.every(t=>Math.hypot(t.x-box.x,t.z-box.z)<t.attrs.fireDistance));
  const cleared=createEncounter(defaults,{...map,gunnerBots:false,enemies:[],towers:[],pursuit:null});
  Object.assign(cleared.ship,{x:-1.5,z:box.z,heading:270});
  const distance=cleared.ship.x-ring[0].x,range=distance-defaults.radius-.1;
  assert.ok(cleared.fire('g','#fff',270,(range-4)/20,'mortar'));
  for(let i=0;i<100;i++)cleared.step(neutral);
  assert.equal(cleared.mines.filter(m=>m.rewardCache).length,0);assert.equal(cleared.ship.hp,100);
  pilotTo(cleared,box.x,box.z);assert.equal(cleared.collected,1);assert.equal(cleared.ship.hp,100);
});
test('solo gunner bots can safely clear the marked Chase cache without targeting ordinary mines',()=>{
  let id=0,now=0,g,display;
  const core=createRoomCore({secret:()=>String(++id),makeInvite:()=>({}),RoomError:Error,countdownMs:0,clock:()=>now,encounterFactory:()=>g=createEncounter({...defaults,sight:14},{...map,enemies:[],towers:[],pursuit:null})});
  const room=core.create('https://example.com'),player=core.join({invite:room.invite,name:'Helm'});core.connect(room.key,{send:s=>display=s,close(){}});
  const h=core.connect(player.key,{send(){},close(){}});h.receive({type:'ready',ready:true});core.tick(0);core.tick(0);
  const box=map.pickups[1];Object.assign(g.ship,{x:-1.5,z:box.z,heading:270});
  for(let i=0;i<200;i++){now+=1000/30;core.tick();}
  assert.equal(g.mines.filter(m=>m.rewardCache).length,0);assert.equal(g.ship.hp,100);
  assert.equal(g.mines.length,map.mines.length-6);assert.ok(display.voyage===undefined);
});

test('full Chase with unupgraded solo bots: both challenge boxes are attainable under live pursuit',()=>{
  let g,now=0,id=0;
  const core=createRoomCore({clock:()=>now,secret:()=>String(++id),makeInvite:()=>({}),RoomError:Error,countdownMs:0,encounterFactory:()=>g=createEncounter({...defaults,sight:14},map)});
  const room=core.create('https://example.com'),player=core.join({invite:room.invite,name:'Helm'});
  const h=core.connect(player.key,{send(){},close(){}});h.receive({type:'ready',ready:true});core.tick(0);core.tick(0);
  const step=(x,y)=>{now+=1000/30;h.receive({type:'helm',x,y});core.tick(1/30,false);};
  function sail(x,z){
    for(let i=0;i<2500&&g.phase==='playing';i++){
      const s=g.ship,dx=x-s.x,dz=z-s.z,d=Math.hypot(dx,dz);
      if(d<.25&&s.speed<.12)return;
      const error=((Math.atan2(dx,-dz)*180/Math.PI-s.heading+540)%360)-180;
      step(Math.max(-1,Math.min(1,error/(defaults.turnSpeed/30))),Math.abs(error)>8||d<=s.speed*s.speed/(2*defaults.activeBrake)+.15?-1:s.speed>defaults.maxSpeed?0:1);
    }
    assert.equal(g.phase,'won','could not safely reach '+x+','+z);
  }
  for(const [x,z] of [[13,-9],[13,-68.5],[-15.4,-68.5],[-15.4,-77.85],[-15.4,-98.35],[-15.4,-79.85],[-3,-79.85],[13,-79.85],[13,-185.5],[-1.5,-185.5]])sail(x,z);
  assert.equal(g.collected,1);
  for(let i=0;i<600&&g.mines.some(m=>m.rewardCache)&&g.phase==='playing';i++){
    const error=((270-g.ship.heading+540)%360)-180;
    step(Math.max(-1,Math.min(1,error/(defaults.turnSpeed/30))),-1);
  }
  assert.equal(g.mines.filter(m=>m.rewardCache).length,0);
  for(const [x,z] of [[-12.5,-185.5],[-1.5,-185.5],[13,-185.5],[13,-248],[0,-273]])sail(x,z);
  assert.equal(g.phase,'won');assert.equal(g.collected,2);assert.ok(g.ship.hp>0);assert.ok(g.time>95);
});
