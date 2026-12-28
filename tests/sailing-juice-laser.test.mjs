import test from 'node:test';
import assert from 'node:assert/strict';
import {createEncounter,defaults,weaponProfile} from '../games/sailing/model.mjs';
import {makeSeat,apply,runConfig,sharedHull} from '../games/sailing/upgrades.mjs';
import {createLocalSession} from '../games/sailing/local-session.mjs';
import {createRoomCore} from '../games/sailing/room-core.mjs';
const neutral={x:0,y:0},forward={x:0,y:1};
const course=extra=>({left:-500,right:500,start:500,end:-500,reefs:[],mines:[],...extra});
const enemy=(id,x,z,attributes={})=>({id,type:'cannon',x,z,attributes:{activationRadius:0,maxHp:200,...attributes}});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);

test('The Juice is Loose is a unique helm upgrade; regeneration stacks across roles',()=>{
  const helm=makeSeat('helm'),gun=makeSeat('gunner-1'),bot=makeSeat('gunner-2',true);
  assert.ok(apply(helm,'juice-is-loose'));assert.equal(apply(helm,'juice-is-loose'),false);assert.equal(apply(gun,'juice-is-loose'),false);
  for(const seat of [helm,gun,bot])assert.ok(apply(seat,'regeneration'));
  assert.ok(apply(gun,'regeneration'));const seats={helm,'gunner-1':gun,'gunner-2':bot};
  assert.equal(sharedHull(seats).regeneration,4);
  const config=runConfig(seats,[]);assert.equal(config.juice,true);assert.equal(config.regeneration,4);
  const g=createEncounter(config,course({mines:[{id:0,x:0,z:0}]}));
  g.step(neutral);near(g.ship.hp,95);assert.equal(g.ship.juiceRemaining,15);
  g.step(neutral,1);near(g.ship.hp,99);g.step(neutral,1);assert.equal(g.ship.hp,100);
  const fresh=createEncounter(defaults,course({}));assert.equal(fresh.ship.juiceRemaining,0);assert.equal(fresh.config.regeneration,0);
});

test('mine boost stacks additively, expires independently, boosts actual movement and respects armor',()=>{
  const g=createEncounter({...defaults,juice:true,armor:2},course({mines:[{id:0,x:0,z:0}]}));
  g.step(neutral);near(g.ship.hp,95);
  for(let i=0;i<120;i++)g.step(forward);near(g.ship.speed,defaults.maxSpeed*2.5);near(g.ship.juiceRemaining,11);
  g.mines.push({id:1,x:g.ship.x,z:g.ship.z,r:.65});g.step(forward);assert.equal(g.ship.juiceStacks,2);near(g.ship.juiceRemaining,11-1/30);near(g.ship.speed,defaults.maxSpeed*2.5);
  for(let i=0;i<60;i++)g.step(forward);near(g.ship.speed,defaults.maxSpeed*4);
  for(let i=0;i<269;i++)g.step(forward);assert.equal(g.ship.juiceStacks,1);near(g.ship.speed,defaults.maxSpeed*2.5);
  for(let i=0;i<121;i++)g.step(forward);assert.equal(g.ship.juiceStacks,0);assert.equal(g.ship.juiceRemaining,0);near(g.ship.speed,defaults.maxSpeed);
  const blast=createEncounter({...defaults,juice:true},course({mines:[{id:0,x:0,z:-3}]}));
  assert.ok(blast.fire('a','#fff',0,1,'laser'));assert.ok(blast.ship.hp<100);assert.equal(blast.ship.juiceRemaining,0);
  const unboosted=createEncounter(defaults,course({mines:[{id:0,x:0,z:-3}]}));unboosted.fire('a','#fff',0,1,'laser');
  near(100-blast.ship.hp,Math.min(5,(100-unboosted.ship.hp)*.25));
  const sunk=createEncounter({...defaults,maxHp:1,regeneration:100},course({mines:[{id:0,x:0,z:0}]}));
  sunk.step(neutral);assert.equal(sunk.phase,'failed');sunk.step(neutral,5);assert.equal(sunk.ship.hp,0);
});

test('laser is a rapid-fire-only human upgrade; damage and reload carry over',()=>{
  const gun=makeSeat('gunner-1'),bot=makeSeat('gunner-2',true);
  assert.equal(apply(gun,'laser'),false);assert.ok(apply(gun,'rapid'));assert.ok(apply(gun,'heavy-ammo'));assert.ok(apply(gun,'reload'));assert.ok(apply(gun,'incendiary'));
  assert.ok(apply(gun,'laser'));assert.equal(apply(gun,'rapid'),false);assert.equal(apply(gun,'blast'),false);
  bot.weapon='rapid';assert.equal(apply(bot,'laser'),false);
  const config=runConfig({helm:makeSeat('helm'),'gunner-1':gun},[{id:'a',role:'gunner-1'}]);
  const w=weaponProfile('laser',config,'a');near(w.shotDamage,69);near(w.reload,1.8);assert.equal(w.burn,true);assert.equal(w.chargeTime,2);
});

test('instant piercing beam hits all in-range targets once, including mines, with armor and burn; misses off-axis',()=>{
  const g=createEncounter({...defaults,weaponModifiers:{a:{burn:true}}},course({enemies:[enemy(0,0,-5,{armor:2}),enemy(1,0,-12),enemy(2,4,-5),enemy(3,0,-30)],mines:[{id:0,x:0,z:-22}],reefs:[{id:0,x:0,z:-8,r:1}]}));
  assert.ok(g.fire('a','#fff',0,.5,'laser'));
  near(g.enemies[0].hp,172);near(g.enemies[1].hp,170);assert.equal(g.enemies[2].hp,200);assert.equal(g.enemies[3].hp,200);
  assert.equal(g.enemies[0].burn.stacks,1);assert.equal(g.enemies[1].burn.stacks,1);
  assert.equal(g.mines.length,0);assert.equal(g.shots.length,0);assert.equal(g.beams.length,1);assert.equal(g.report().fired,1);assert.equal(g.report().hits,1);assert.equal(g.ship.hp,100);
  assert.equal(g.fire('a','#fff',0,1,'laser'),false);g.step(neutral,.4);assert.equal(g.beams.length,0);
  g.step(neutral,1.6);assert.ok(g.fire('a','#fff',90,1,'laser'));assert.equal(g.report().misses,1);
});

test('authoritative charge ignores client power and time, clears on cancel, expiry and pause',()=>{
  let id=0,now=0,g,display,gunState;
  const core=createRoomCore({secret:()=>String(++id),makeInvite:()=>({}),RoomError:Error,clock:()=>now,countdownMs:0,
    encounterFactory:()=>g=createEncounter(defaults,course({weaponsByRole:{'gunner-1':'laser'},enemies:[enemy(0,0,-8),enemy(1,0,-16)]}))});
  const room=core.create(),helm=core.join({invite:room.invite,name:'Helm'}),gun=core.join({invite:room.invite,name:'Gunner'});
  const connect=(m,send)=>core.connect(m.key,{send,close(){}});
  connect(room,s=>display=s);let h=connect(helm,()=>{});const p=connect(gun,s=>gunState=s);
  h.receive({type:'ready',ready:true});p.receive({type:'ready',ready:true});core.tick(0);core.tick(0);
  const aim=()=>p.receive({type:'aim',angle:0,power:1,charge:1,elapsed:99999});
  const fire=()=>p.receive({type:'fire',angle:0,power:1,charge:1});
  const ticks=(n,renew=false)=>{for(let i=0;i<n;i++){now+=1000/30;if(renew&&i%2===0)aim();core.tick();}};
  fire();assert.equal(g.report().fired,0);aim();fire();assert.equal(g.report().fired,0);
  aim();ticks(30,true);near(gunState.weapon.charge,.5);near(display.aims[0].charge,.5);fire();
  near(g.enemies[0].hp,170);near(g.enemies[1].hp,170);assert.equal(g.report().fired,1);
  ticks(61);aim();ticks(75,true);assert.equal(gunState.weapon.charge,1);fire();near(g.enemies[0].hp,110);near(g.enemies[1].hp,110);
  ticks(61);aim();ticks(10,true);p.receive({type:'cancel'});fire();assert.equal(g.report().fired,2);
  aim();ticks(31);fire();assert.equal(g.report().fired,2);
  aim();ticks(10,true);h.disconnect();ticks(10);assert.equal(display.phase,'paused');assert.equal(display.aims.length,0);
  h=connect(helm,()=>{});core.tick(0);fire();assert.equal(g.report().fired,2);
});

test('both dedicated local developer scenarios equip the new mechanics',()=>{
  let state,now=0;const gun=createLocalSession({mode:'dev-laser',clock:()=>now,onState:s=>state=s});gun.tick(0);
  assert.equal(state.weapon.type,'laser');gun.close();
  const helm=createLocalSession({mode:'dev-juice',clock:()=>now,onState:s=>state=s});helm.tick(0);
  assert.equal(state.hullRegeneration,1);for(let i=0;i<150;i++){now+=1000/30;helm.send({type:'helm',x:0,y:1});helm.tick();}
  assert.ok(state.ship.juiceRemaining>0);helm.close();
});

test('Juice caps every mine blast independently while preserving smaller hits and non-mine damage',()=>{
  const g=createEncounter({...defaults,juice:true},course({mines:[{id:0,x:0,z:0,damage:80},{id:1,x:0,z:1,damage:80}]}));
  g.step(neutral);near(g.ship.hp,90);assert.equal(g.report().minesDetonated,2);assert.equal(g.ship.juiceStacks,1);
  const small=createEncounter({...defaults,juice:true,armor:2},course({mines:[{id:0,x:0,z:0,damage:10}]}));
  small.step(neutral);near(small.ship.hp,98);
  for(const juice of [false,true]){
    const bomb=createEncounter({...defaults,juice},course({enemies:[{id:0,type:'explosive',x:0,z:0,attributes:{activationRadius:0,blastDamage:40}}]}));
    bomb.step(neutral);near(bomb.ship.hp,60);assert.equal(bomb.ship.juiceRemaining,0);
  }
});


test('Juice stack cap replaces only the oldest timer and does not make chain blasts grant extra stacks',()=>{
  const g=createEncounter({...defaults,juice:true},course({}));
  for(let i=0;i<4;i++){
    g.mines.push({id:i,x:g.ship.x,z:g.ship.z,r:.65});
    g.step(neutral,1);
    assert.equal(g.ship.juiceStacks,Math.min(3,i+1));
  }
  near(g.ship.juiceRemaining,13);
  for(let i=0;i<13;i++)g.step(neutral,1);
  assert.equal(g.ship.juiceStacks,2);
  g.step(neutral,1);assert.equal(g.ship.juiceStacks,1);
  g.step(neutral,1);assert.equal(g.ship.juiceStacks,0);
});
