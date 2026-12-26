import test from 'node:test';
import assert from 'node:assert/strict';
import {battleMap,bossDefaults,createEncounter,defaults,clamp} from '../games/sailing/model.mjs';
import {createLocalSession} from '../games/sailing/local-session.mjs';
import {createSailingRooms} from '../multiplayer/sailing-rooms.mjs';

const neutral={x:0,y:0};
const step=(g,n,input=neutral)=>{for(let i=0;i<n;i++)g.step(input);};
const near=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<=tol,`${a} != ${b}`);
const fixture=(attributes={})=>({...battleMap,enemies:[{...battleMap.enemies[0],attributes}]});
test('Battle starts with one large slow-moving boss, no destination, and independent encounter state',()=>{
  const a=createEncounter(defaults,battleMap),b=createEncounter(defaults,battleMap);
  assert.equal(a.goal,null);assert.equal(a.objective,'defeat-boss');
  assert.equal(a.enemies.length,1);const boss=a.enemies[0];
  assert.equal(boss.type,'boss');assert.equal(boss.r,defaults.radius*2.5);
  assert.equal(boss.hp,1200);assert.ok(boss.attrs.maxSpeed<defaults.maxSpeed/2);
  step(a,120,{x:1,y:1});
  assert.ok(boss.speed<=bossDefaults.maxSpeed);assert.notEqual(boss.z,-14);
  assert.equal(a.phase,'playing');assert.equal(b.enemies[0].z,-14);assert.equal(b.goal,null);
});
test('boss shoots five sequential straight projectiles on a locked bearing, then reloads from last shot',()=>{
  const g=createEncounter({...defaults,maxHp:1000},fixture({maxSpeed:0})),seen=new Set(),fired=[];
  for(let i=0;i<230;i++){
    // Move across the bearing after its first shot; follow-up shots must not track us.
    if(i===3)g.ship.x=5;
    g.step(neutral);
    for(const s of g.shots)if(!seen.has(s.id)){
      seen.add(s.id);fired.push({time:g.time,...s});
    }
  }
  assert.ok(fired.length>=10);
  const first=fired.slice(0,5),next=fired.slice(5,10);
  for(const [i,s] of first.entries()){
    near(s.dx,0);near(s.dz,1);assert.equal(s.speed,4.95);assert.equal(s.damage,8);
    assert.equal(s.kind,undefined);assert.equal(s.height,undefined);
    assert.equal(s.faction,'enemy');assert.equal(s.sourceEnemyId,0);
    near(s.time-first[0].time,Math.ceil(i*.25*30-1e-8)/30);
  }
  near(next[0].time-first[4].time,4.5);
  assert.ok(next[0].dx>0);
  assert.ok(next.every(s=>s.dx===next[0].dx&&s.dz===next[0].dz));
});
test('in-progress salvo completes even after crew moves out of range; terrain blocks surface rounds',()=>{
  const g=createEncounter(defaults,fixture({maxSpeed:0}));g.step(neutral);
  assert.equal(g.shots.length,1);
  g.ship.x=25;step(g,32);
  assert.equal(g.shots.length,5);step(g,160);assert.equal(g.enemies[0].salvo.left,0);
  const blocked=createEncounter(defaults,{...fixture({maxSpeed:0}),reefs:[{id:1,x:0,z:-7,r:1}]});
  step(blocked,180);assert.equal(blocked.shots.length,0);assert.equal(blocked.ship.hp,100);
});
test('mortars kill boss, stop its salvo, and create a goal at the actual position without winning remotely',()=>{
  const g=createEncounter(defaults,fixture({maxSpeed:0,maxHp:36})),other=createEncounter(defaults,battleMap);
  const boss=g.enemies[0];boss.x=5;boss.z=-10;
  const d=Math.hypot(boss.x,boss.z),angle=Math.atan2(boss.x,-boss.z)*180/Math.PI;
  assert.ok(g.fire('human','#fff',angle,(d-defaults.radius-.1-4)/20));
  for(let i=0;i<100&&g.enemies.length;i++)g.step(neutral);
  assert.equal(g.enemies.length,0);assert.equal(g.phase,'playing');assert.equal(g.objective,'reach-goal');
  assert.deepEqual(g.goal,{x:5,z:-10,r:3});assert.equal(other.goal,null);assert.equal(battleMap.goal,null);
  const shotIds=new Set(g.shots.map(s=>s.id));assert.ok(shotIds.size>0);
  step(g,180);assert.ok(g.shots.every(s=>shotIds.has(s.id)));
  g.ship.x=g.goal.x;g.ship.z=g.goal.z;g.step(neutral);assert.equal(g.phase,'won');
});
test('mid-salvo death cancels future shots but existing ones can still sink the crew; sinking beats goal',()=>{
  const g=createEncounter(defaults,fixture({maxSpeed:0}));g.step(neutral);
  assert.equal(g.shots.length,1);const first=g.shots[0],boss=g.enemies[0];
  boss.hp=0;g.step(neutral);assert.equal(g.enemies.length,0);assert.equal(g.shots[0],first);
  g.ship.hp=8;for(let i=0;i<150&&g.phase==='playing';i++)g.step(neutral);
  assert.equal(g.phase,'failed');assert.equal(g.ship.hp,0);
  const inside=createEncounter(defaults,fixture({activationRadius:0}));
  inside.ship.z=-12;inside.enemies[0].hp=0;inside.step(neutral);
  assert.equal(inside.phase,'playing');assert.ok(Math.hypot(inside.ship.x-inside.goal.x,inside.ship.z-inside.goal.z)<=inside.goal.r);
  inside.step(neutral);assert.equal(inside.phase,'won');
  const simultaneous=createEncounter(defaults,fixture({activationRadius:0}));
  simultaneous.ship.z=-12;simultaneous.ship.hp=0;simultaneous.enemies[0].hp=0;simultaneous.step(neutral);
  assert.ok(simultaneous.goal);assert.equal(simultaneous.phase,'failed');
});
function local(mode){
  let now=0,state;const session=createLocalSession({mode,clock:()=>now,onState:s=>state=s});
  session.tick(0);
  return {session,get state(){return state;},tick(command){now+=1000/30;if(command)session.send(command);session.tick();}};
}
test('solo Battle uses the standard ready lobby; developer Battle starts directly and resets cleanly',()=>{
  const solo=local('solo-battle');assert.equal(solo.state.encounter,'battle');assert.equal(solo.state.phase,'lobby');
  solo.session.send({type:'ready',ready:true});
  for(let i=0;i<153;i++)solo.tick();
  assert.equal(solo.state.phase,'playing');assert.equal(solo.state.enemies[0].type,'boss');
  assert.equal(solo.state.objective,'defeat-boss');assert.equal(solo.state.goal,null);
  const dev=local('dev-battle');assert.equal(dev.state.phase,'playing');assert.equal(dev.state.elapsed,0);assert.equal(dev.state.enemies[0].hp,1200);
  const initialShots=structuredClone(dev.state.shots);
  assert.deepEqual(dev.state.bots,['gunner-1','gunner-2','gunner-3','carpenter']);
  for(let i=0;i<120;i++)dev.tick();
  assert.ok(dev.state.elapsed>0);dev.session.close();
  const reset=local('dev-battle');assert.equal(reset.state.enemies[0].hp,1200);assert.equal(reset.state.elapsed,0);assert.deepEqual(reset.state.shots,initialShots);
  reset.session.close();solo.session.close();
});
test('full Battle: steer around salvo fire while bots attack, then reach the boss wreck alive',()=>{
  const h=local('dev-battle');let deathSeen=false,enemyShotSeen=false,botShotSeen=false;
  for(let i=0;i<2850&&h.state.phase==='playing';i++){
    const s=h.state,enemy=s.enemies.find(e=>e.type==='boss'),target=enemy??s.goal;
    if(!enemy){assert.equal(s.objective,'reach-goal');assert.ok(s.goal);deathSeen=true;}
    const dx=target.x-s.ship.x,dz=target.z-s.ship.z,dist=Math.hypot(dx,dz);
    const desired=Math.atan2(dx,-dz)*180/Math.PI+(enemy?clamp(90-(dist-10)*12,20,160):0);
    const error=((desired-s.ship.heading+540)%360)-180;
    h.tick(i%2===0?{type:'helm',x:clamp(error/8,-1,1),y:Math.abs(error)>50?0:1}:undefined);
    enemyShotSeen||=h.state.shots.some(s=>s.faction==='enemy');
    botShotSeen||=h.state.shots.some(s=>s.owner.startsWith('bot:'));
  }
  assert.ok(deathSeen&&enemyShotSeen&&botShotSeen);assert.equal(h.state.phase,'won');assert.ok(h.state.ship.hp>0);
  assert.ok(h.state.elapsed>35&&h.state.elapsed<95);h.session.close();
});
test('hosted room selection is validated, fixed, isolated, and goal snapshots follow authority',()=>{
  let now=0,display,helmState,game;
  const service=createSailingRooms({clock:()=>now,countdownMs:0,encounterFactory:mode=>game=createEncounter(defaults,mode==='battle'?battleMap:undefined)});
  assert.throws(()=>service.create('https://example.test','unknown'),/Unknown encounter/);
  const room=service.create('https://example.test','battle'),chase=service.create('https://example.test');
  let chaseState;service.connect(chase.key,{send:s=>chaseState=s,close(){}});
  service.connect(room.key,{send:s=>display=s,close(){}});
  const helm=service.join({invite:room.invite,name:'Helm'}),peer=service.connect(helm.key,{send:s=>helmState=s,close(){}});
  peer.receive({type:'encounter',encounter:'chase'});peer.receive({type:'ready',ready:true});service.tick();service.tick();
  assert.equal(display.encounter,'battle');assert.equal(chaseState.encounter,'chase');
  assert.equal(display.objective,'defeat-boss');assert.equal(helmState.goal,null);assert.equal(helmState.enemies,undefined);
  service.tick();const elapsed=game.time;peer.disconnect();
  now+=5000;service.tick();assert.equal(game.time,elapsed);assert.equal(display.phase,'paused');
  const reconnected=service.connect(helm.key,{send:s=>helmState=s,close(){}});service.tick();
  game.enemies[0].hp=0;service.tick();
  assert.equal(display.objective,'reach-goal');assert.deepEqual(helmState.goal,display.goal);assert.equal(display.phase,'playing');
  assert.equal(chaseState.goal,undefined);reconnected.disconnect();
});
