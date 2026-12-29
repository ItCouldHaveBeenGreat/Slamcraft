import test from 'node:test';
import assert from 'node:assert/strict';
import {createEncounter,defaults,weaponProfile} from '../games/sailing/model.mjs';
import {makeSeat,draw,apply,runConfig,buildSummary} from '../games/sailing/upgrades.mjs';
import {createRoomCore} from '../games/sailing/room-core.mjs';
import {perkSummary,shipBuildStats,weaponBuildStats} from '../games/sailing/presentation.mjs';
import {createLocalSession} from '../games/sailing/local-session.mjs';
const neutral={x:0,y:0};
const course=opts=>({left:-50,right:50,start:50,end:-50,reefs:[],mines:[],...opts});
test('catalog enforces permanent branches and independent modifiers',()=>{
  const helm=makeSeat('helm'),a=makeSeat('gunner-1'),b=makeSeat('gunner-2',true);
  assert.ok(apply(helm,'full-sails'));assert.ok(apply(helm,'treasure'));assert.equal(apply(helm,'treasure'),false);
  assert.ok(apply(a,'incendiary'));assert.ok(apply(a,'rapid'));assert.equal(apply(a,'torpedo'),false);
  assert.equal(apply(b,'torpedo'),false);assert.ok(apply(b,'heavy-mortar'));assert.ok(apply(a,'heavy-ammo'));
  const cfg=runConfig({helm,'gunner-1':a,'gunner-2':b},[{role:'gunner-1',id:'a'}]);
  assert.equal(cfg.maxSpeed,defaults.maxSpeed*1.2);assert.equal(cfg.acceleration,defaults.acceleration*.9);assert.equal(cfg.sight,14);assert.equal(cfg.treasureSpotter,true);
  assert.equal(weaponProfile('rapid',cfg,'a').shotDamage,6*1.15);assert.equal(weaponProfile('rapid',cfg,'a').burn,true);
  assert.equal(weaponProfile('heavy-mortar',cfg,'bot:gunner-2').shotDamage,48);
  for(const seat of [helm,a,b]){const options=draw(seat,()=>0);assert.equal(new Set(options.map(c=>c.id)).size,3);}
});
test('shared burning stacks, caps, refreshes without resetting ticks, expires and bypasses armor',()=>{
  const config={...defaults,weaponOverrides:{rapid:{reload:.01,shotDamage:2,minShotSpeed:100,maxShotSpeed:100}},weaponModifiers:{a:{burn:true},b:{burn:true}}};
  const g=createEncounter(config,course({enemies:[{id:0,type:'cannon',x:0,z:-2,attributes:{activationRadius:0,maxHp:1000,armor:1}}]}));
  const e=g.enemies[0];
  for(let i=0;i<25;i++){assert.ok(g.fire(i%2?'a':'b','#fff',0,1,'rapid'));g.step(neutral,.03);}
  assert.equal(e.burn.stacks,20);assert.equal(e.hp,975);const next=e.burn.next;
  g.step(neutral,next-g.time);assert.equal(e.hp,955);
  g.fire('a','#fff',0,1,'rapid');g.step(neutral,.03);assert.equal(e.burn.stacks,20);assert.equal(e.burn.next,next+1);
  for(let i=0;i<11;i++)g.step(neutral,1);
  assert.equal(e.burn,undefined);assert.equal(e.hp,754);
});
test('pickup swept credit once, including on winning tick; failure does not progress',()=>{
  const g=createEncounter({...defaults,maxSpeed:10,acceleration:100},course({goal:{x:0,z:-10,r:2},pickups:[{id:0,x:0,z:-5,r:.5}]}));
  g.step({x:0,y:1},1);assert.equal(g.collected,1);assert.equal(g.pickups.length,0);assert.equal(g.phase,'won');
  g.step(neutral,1);assert.equal(g.collected,1);
});
test('private rolls are stable, replay rejected, bots auto-draft and next round applies upgrades',()=>{
  let id=0,now=0,g,display,hstate,pstate;
  const core=createRoomCore({secret:()=>String(++id),makeInvite:()=>({}),RoomError:Error,countdownMs:0,debriefMs:0,clock:()=>now,rng:()=>0,progression:true,encounterFactory:(mode,config,round)=>g=createEncounter(config,course(round===1?{goal:{x:0,z:0,r:3},pickups:[{id:0,x:0,z:0},{id:1,x:1,z:0}]}:{goal:null,gunnerBots:true,pickups:[{id:0,x:40,z:0}]}))});
  const room=core.create('https://example.com'),helm=core.join({invite:room.invite,name:'Helm'}),gun=core.join({invite:room.invite,name:'Gunner'});
  const connect=(member,send)=>core.connect(member.key,{send,close(){}});
  connect(room,s=>display=s);const h=connect(helm,s=>hstate=s);let p=connect(gun,s=>pstate=s);
  h.receive({type:'ready',ready:true});p.receive({type:'ready',ready:true});core.tick(0);core.tick(0);core.tick();
  assert.equal(display.phase,'upgrading');assert.equal(display.reward.total,3);assert.equal(display.draft,undefined);assert.equal(hstate.draft.remaining,3);assert.equal(pstate.draft.remaining,3);
  assert.ok(display.upgrades.filter(u=>u.bot).every(u=>u.history.length===3));
  assert.deepEqual(display.nextBuild,pstate.nextBuild);assert.equal(display.nextBuild.ship.maxSpeed,defaults.maxSpeed);
  assert.equal(display.nextBuild.weapons.find(w=>w.role==='gunner-1').name,'Mortar');
  const first=structuredClone(pstate.draft);p.disconnect();p=connect(gun,s=>pstate=s);core.tick();assert.deepEqual(pstate.draft,first);
  p.receive({type:'upgrade',rollId:first.rollId,cardId:'full-sails'});core.tick();assert.equal(pstate.draft.remaining,3);
  p.receive({type:'upgrade',rollId:first.rollId,cardId:'rapid'});core.tick();assert.equal(pstate.draft.remaining,2);
  assert.equal(pstate.nextBuild.weapons.find(w=>w.role==='gunner-1').name,'Rapid-fire gun');
  assert.equal(display.ship.maxHp,100); // The completed encounter is not rewritten.
  const projected=structuredClone(pstate.nextBuild);p.disconnect();p=connect(gun,s=>pstate=s);core.tick();assert.deepEqual(pstate.nextBuild,projected);
  p.receive({type:'upgrade',rollId:first.rollId,cardId:'rapid'});core.tick();assert.equal(pstate.draft.remaining,2);
  for(let i=0;i<3;i++){
    h.receive({type:'upgrade',rollId:hstate.draft.rollId,cardId:hstate.draft.options[0].id});
    if(pstate.draft.remaining)p.receive({type:'upgrade',rollId:pstate.draft.rollId,cardId:pstate.draft.options[0].id});
    core.tick();
    if(i===0){assert.equal(display.nextBuild.ship.maxSpeed,defaults.maxSpeed*1.2);assert.ok(display.nextBuild.shipPerks.includes('Full sails'));}
  }
  assert.equal(display.phase,'next');assert.equal(display.nextBuild,undefined);core.tick();assert.equal(display.phase,'playing');assert.equal(display.round,2);assert.equal(display.encounter,'minefield');
  assert.ok(Math.abs(g.config.maxSpeed-defaults.maxSpeed*1.2**3)<1e-8);assert.equal(pstate.weapon.type,'laser');assert.equal(display.collected,0);assert.equal(display.pickups.length,0);
});
test('static upgrade fixture exposes three selectable rolls in local state',()=>{
  let state;const s=createLocalSession({mode:'dev-upgrades',onState:v=>state=v});s.tick();assert.equal(state.phase,'upgrading');assert.equal(state.draft.remaining,3);
  s.send({type:'upgrade',rollId:state.draft.rollId,cardId:state.draft.options[0].id});s.tick();assert.equal(state.draft.remaining,2);s.close();
});
test('gunner draft fixture presents private gunner choices and advances with automatic test helm',()=>{
  let now=0,state;const s=createLocalSession({mode:'dev-upgrades-gunner',clock:()=>now,onState:v=>state=v});
  s.tick();assert.equal(state.phase,'upgrading');assert.equal(state.draft.remaining,3);
  assert.ok(state.draft.options.every(c=>!['full-sails','rudder'].includes(c.id)));
  for(let i=0;i<3;i++){s.send({type:'upgrade',rollId:state.draft.rollId,cardId:state.draft.options[0].id});now+=100;s.tick();}
  for(let i=0;i<5;i++){now+=100;s.tick();}
  assert.equal(state.round,2);assert.equal(state.encounter,'battle');assert.equal(state.phase,'playing');s.close();
});


test('draft summary uses the persistent ship and weapon configuration, groups repeated perks and formats special weapons',()=>{
  const helm=makeSeat('helm'),a=makeSeat('gunner-1'),b=makeSeat('gunner-2'),harpoon=makeSeat('harpooner',true);
  const seats={helm,'gunner-1':a,'gunner-2':b,harpooner:harpoon};
  const players=[{role:'helm',id:'h'},{role:'gunner-1',id:'a'},{role:'gunner-2',id:'b'}];
  for(const id of ['full-sails','full-sails','juice-is-loose','rudder','crows-nest'])assert.ok(apply(helm,id));
  for(const id of ['reinforced-hull','mine-mortar','triple-salvo','heavy-mortar','heavy-ammo','reload'])assert.ok(apply(a,id));
  for(const id of ['reinforced-hull','rapid','powder','laser','incendiary'])assert.ok(apply(b,id));
  for(const id of ['regeneration','iron-bands','reload'])assert.ok(apply(harpoon,id));
  const config=runConfig(seats,players),summary=buildSummary(seats,players);
  for(const [stat,value] of Object.entries(summary.ship))assert.equal(value,config[stat]);
  assert.equal(summary.ship.maxHp,140);assert.equal(summary.ship.armor,1);assert.equal(summary.ship.regeneration,1);
  assert.equal(summary.ship.maxSpeed,defaults.maxSpeed*1.2**2);
  assert.ok(perkSummary(summary.shipPerks).includes('Full sails ×2'));
  assert.ok(perkSummary(summary.shipPerks).includes('Reinforced hull ×2'));
  assert.ok(summary.shipPerks.includes('The Juice is Loose'));
  assert.deepEqual(Object.fromEntries(shipBuildStats(summary.ship))['Maximum HP'],'140');
  const mortar=summary.weapons.find(w=>w.role==='gunner-1'),laser=summary.weapons.find(w=>w.role==='gunner-2'),hook=summary.weapons.find(w=>w.role==='harpooner');
  for(const [w,owner] of [[mortar,'a'],[laser,'b'],[hook,'bot:harpooner']]){
    const profile=weaponProfile(w.type,config,owner);
    assert.equal(w.damage,profile.shotDamage);assert.equal(w.reload,profile.reload);assert.equal(w.maxSpeed,profile.maxShotSpeed);
  }
  assert.equal(mortar.salvoCount,3);assert.equal(mortar.triggerRadius,2.6);assert.equal(mortar.blastRadius,3.6);
  assert.match(Object.fromEntries(weaponBuildStats(mortar)).Damage,/^3 × /);
  assert.equal(Object.fromEntries(weaponBuildStats(laser))['Projectile speed'],'Instant');
  assert.equal(Object.fromEntries(weaponBuildStats(laser))['Full charge'],'2 s');
  assert.equal(Object.fromEntries(weaponBuildStats(hook)).Retrieval,'14 m/s');
  assert.ok(laser.burn);
  assert.ok(!summary.weapons.some(w=>'owner' in w||'mods' in w));
});
