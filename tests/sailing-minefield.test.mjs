import test from 'node:test';
import assert from 'node:assert/strict';
import {createEncounter,defaults,minefieldMap,minefieldRows,clamp,mineGapWaypoint} from '../games/sailing/model.mjs';
import {createRoomCore} from '../games/sailing/room-core.mjs';
import {createLocalSession} from '../games/sailing/local-session.mjs';
const neutral={x:0,y:0};
const mineOnly={...minefieldMap,harpoonBots:false,reefs:[],enemies:[],pursuit:null};
function run(course,route){
  let id=0,now=0,g;
  const core=createRoomCore({secret:()=>String(++id),makeInvite:()=>({}),RoomError:Error,countdownMs:0,clock:()=>now,encounterFactory:()=>g=createEncounter({...defaults,sight:14},course)});
  const room=core.create('https://example.com','minefield'),p=core.join({invite:room.invite,name:'Helm'});
  const h=core.connect(p.key,{send(){},close(){}});h.receive({type:'ready',ready:true});core.tick(0);core.tick(0);
  let waypoint=0;
  for(let tick=0;tick<6500&&g.phase==='playing';tick++){
    now+=1000/30;
    let [x,z]=route[waypoint],dx=x-g.ship.x,dz=z-g.ship.z;
    if(Math.hypot(dx,dz)<1.3&&waypoint<route.length-1){[x,z]=route[++waypoint];dx=x-g.ship.x;dz=z-g.ship.z;}
    const error=((Math.atan2(dx,-dz)*180/Math.PI-g.ship.heading+540)%360)-180;
    if(tick%2===0)h.receive({type:'helm',x:clamp(error/8,-1,1),y:Math.abs(error)>30?0:1});
    core.tick(1/30,false);
  }
  return g;
}
test('seven fixed rows alternate wide detours, while center route is blocked and clusters are independent',()=>{
  assert.equal(minefieldRows.length,7);assert.equal(minefieldMap.mines.length,63);
  for(const row of minefieldRows){
    const xs=minefieldMap.mines.filter(m=>m.z===row.z).map(m=>m.x*row.side).sort((a,b)=>a-b);
    assert.equal(xs.length,9);assert.ok(Math.abs(xs[6])<1);assert.ok(xs.at(-1)<6);assert.ok(xs[0]<-16);
    for(let i=1;i<xs.length;i++){const gap=xs[i]-xs[i-1];assert.ok(i%3===0?gap>defaults.mineChainRadius&&gap<2*(defaults.mineRadius+defaults.radius):gap<defaults.mineChainRadius);}
  }
  const zigzag=[...minefieldRows.map(r=>[r.side*12,r.z]),[0,-245]];
  const detour=run({...mineOnly,gunnerBots:false},zigzag);assert.equal(detour.phase,'won');assert.equal(detour.ship.hp,100);assert.equal(detour.mines.length,63);
  const blocked=run({...mineOnly,gunnerBots:false},[[0,-245]]);assert.equal(blocked.phase,'failed');assert.ok(blocked.report().minesDetonated>0);
  const direct=run(mineOnly,[[0,-245]]);assert.equal(direct.phase,'won');assert.equal(direct.ship.hp,100);assert.equal(direct.report().minesDetonated,21);assert.equal(direct.report().fired,7);assert.equal(direct.report().hits,7);assert.ok(direct.time<detour.time);
});
test('pursuer navigates an intact mine row through a gap without detonating it; cleared opening changes waypoint',()=>{
  const row=minefieldRows[0],mines=minefieldMap.mines.slice(0,9);
  const c={...mineOnly,goal:null,mineRows:[row],mines,enemies:[{id:0,type:'chaser',x:0,z:row.z+18,heading:0,attributes:{fireDistance:0,resumeDistance:0}}]};
  const g=createEncounter(defaults,c);g.ship.z=row.z-22;
  const e=g.enemies[0];assert.ok(mineGapWaypoint(e,g.ship,c,g.mines,e.r).x>5);
  assert.equal(mineGapWaypoint(e,g.ship,c,g.mines.slice(0,6),e.r),null);
  for(let i=0;i<900&&e.z>row.z-5;i++)g.step(neutral);
  assert.ok(e.z<row.z-5);assert.equal(g.mines.length,9);assert.equal(e.hp,e.maxHp);
});
test('minefield local fixture and solo start both select actual minefield map',()=>{
  let now=0,state;const s=createLocalSession({mode:'dev-minefield',clock:()=>now,onState:v=>state=v});
  s.tick();assert.equal(state.encounter,'minefield');assert.equal(state.phase,'playing');assert.equal(state.ship.sight,14);assert.equal(state.goal.z,-245);s.close();
  const solo=createLocalSession({mode:'solo-minefield',clock:()=>now,onState:v=>state=v});
  solo.tick(0);assert.equal(state.encounter,'minefield');assert.equal(state.roundTotal,3);solo.send({type:'ready',ready:true});solo.tick(0);now+=5000;solo.tick();assert.equal(state.goal.z,-245);solo.close();
});
test('fully populated minefield is traversable at baseline with bot gunners',()=>{
  const direct=run(minefieldMap,[[0,-245]]);assert.equal(direct.phase,'won');assert.ok(direct.ship.hp>0);assert.ok(direct.report().minesDetonated>=21);
  const detour=run(minefieldMap,[...minefieldRows.map(r=>[r.side*12,r.z]),[0,-245]]);
  assert.equal(detour.phase,'won');assert.ok(detour.mines.length>direct.mines.length);assert.ok(detour.time>direct.time);
});

test('shortened navigation courses preserve 70% goal distance, valid terrain and reward offsets',async()=>{
  const {map}=await import('../games/sailing/model.mjs');
  assert.equal(map.goal.z,-390*7/10);assert.equal(minefieldMap.goal.z,-350*7/10);
  for(const c of [map,minefieldMap]){
    const g=createEncounter(defaults,c);
    for(const m of g.mines)assert.ok(c.reefs.every(r=>Math.hypot(m.x-r.x,m.z-r.z)>r.r+m.r));
    for(const e of g.enemies.filter(e=>e.type!=='tower'))assert.ok(c.reefs.every(r=>Math.hypot(e.x-r.x,e.z-r.z)>r.r+e.r));
  }
  for(const box of minefieldMap.pickups)assert.ok(minefieldRows.some(row=>Math.abs(box.z-row.z+5)<1e-7));
});
