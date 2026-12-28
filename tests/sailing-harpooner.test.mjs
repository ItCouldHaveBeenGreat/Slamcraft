import test from 'node:test';
import assert from 'node:assert/strict';
import {createEncounter,defaults,enclosureWalls,weaponProfile} from '../games/sailing/model.mjs';
import {makeSeat,apply,harpoonCards,runConfig} from '../games/sailing/upgrades.mjs';
import {createLocalSession} from '../games/sailing/local-session.mjs';
import {createSailingRooms} from '../multiplayer/sailing-rooms.mjs';
const neutral={x:0,y:0};
const course=(extra={})=>({left:-50,right:50,start:50,end:-50,goal:null,reefs:[],mines:[],enemies:[],...extra});
const ticks=(g,n,input=neutral)=>{for(let i=0;i<n;i++)g.step(input);};
const fire=(g,angle=0,type='harpoon')=>g.fire('h','#fff',angle,1,type);
const settle=g=>{for(let i=0;i<150&&g.shots.length;i++)g.step(neutral);assert.equal(g.shots.length,0);};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
test('harpoon travels at fixed speed, reels real cargo back once, reloads after resolution',()=>{
  const g=createEncounter(defaults,course({pickups:[{id:1,x:0,z:-9}]}));
  assert.ok(fire(g));assert.equal(g.shots[0].speed,14);assert.equal(fire(g),false);
  ticks(g,20);assert.equal(g.shots[0].pickupId,1);assert.equal(g.collected,0);assert.ok(g.weaponStatus('h','harpoon').retrieving);
  assert.ok(g.pickups[0].z>-9);
  settle(g);assert.equal(g.collected,1);assert.equal(g.gold,100);assert.equal(g.pickups.length,0);near(g.weaponStatus('h','harpoon').remaining,12);
  ticks(g,359);assert.equal(fire(g),false);ticks(g,1);assert.ok(fire(g));
  settle(g);assert.equal(g.collected,1);near(g.weaponStatus('h','harpoon').remaining,12);
});
test('gold and repair are distinct hull or harpoon rewards, capped by upgraded maximum HP',()=>{
  const g=createEncounter({...defaults,maxHp:160},course({startHp:100,pickups:[{id:0,x:0,z:0,kind:'gold'},{id:1,x:0,z:-9,kind:'repair'},{id:2,x:0,z:0}]}));
  g.step(neutral);assert.equal(g.gold,110);assert.equal(g.collected,1);
  fire(g);settle(g);near(g.ship.hp,116);assert.equal(g.repairs,1);assert.equal(g.collected,1);
  const cap=createEncounter({...defaults,maxHp:160},course({startHp:155,pickups:[{id:0,x:0,z:0,kind:'repair'}]}));
  cap.step(neutral);assert.equal(cap.ship.hp,160);
  const dead=createEncounter(defaults,course({startHp:0,pickups:[{id:0,x:0,z:0,kind:'repair'}]}));dead.step(neutral);assert.equal(dead.ship.hp,0);assert.equal(dead.repairs,0);
});
test('armored enclosure blocks hull and harpoon; mortar clears a breach for recovery',()=>{
  const g=createEncounter(defaults,course({walls:enclosureWalls(0,-10),pickups:[{id:0,x:0,z:-10}]}));
  fire(g);settle(g);assert.equal(g.walls.length,4);assert.equal(g.collected,0);
  const front=g.walls.find(w=>w.z===-7.5);assert.equal(front.hp,42);
  ticks(g,150,{x:0,y:1});assert.ok(g.ship.z>-7.5);assert.equal(g.collected,0);
  g.ship.x=0;g.ship.z=0;g.ship.speed=0;
  for(const owner of ['g1','g2'])assert.ok(g.fire(owner,'#fff',0,(7.5-defaults.minRange)/(defaults.maxRange-defaults.minRange),'mortar'));
  settle(g);assert.equal(g.walls.includes(front),false);assert.equal(g.walls.length,3);
  ticks(g,360);assert.ok(fire(g));settle(g);assert.equal(g.collected,1);
});
test('harpoon rope breaks if the moving hull makes its retrieval path obstructed',()=>{
  const g=createEncounter(defaults,course({walls:[{id:1,x:3,z:-4,w:.5,d:3}],pickups:[{id:1,x:0,z:-9}]}));
  fire(g);ticks(g,18);assert.equal(g.shots[0].pickupId,1);
  g.ship.x=6;g.step(neutral);assert.equal(g.shots.length,0);assert.equal(g.collected,0);assert.equal(g.pickups.length,1);near(g.weaponStatus('h','harpoon').remaining,12);
});
test('Mark II is slower, owner-steered and limited in range; quick reload remains multiplicative',()=>{
  const g=createEncounter(defaults,course());assert.ok(fire(g,0,'harpoon-ii'));
  assert.equal(g.shots[0].speed,11.2);assert.equal(g.steerTorpedo('other',1,0),false);assert.ok(g.steerTorpedo('h',1,0));
  ticks(g,15);near(g.shots[0].heading,90);g.clearTorpedoInput('h');const heading=g.shots[0].heading;
  ticks(g,5);near(g.shots[0].heading,heading);settle(g);near(g.weaponStatus('h','harpoon-ii').remaining,12);
  const seat=makeSeat('harpooner'),bot=makeSeat('harpooner',true);
  const mark=harpoonCards.find(c=>/mark ii/i.test(c.name??c.title??'')),reload=harpoonCards.find(c=>/quick reload/i.test(c.name??c.title??''));
  assert.ok(mark&&reload);assert.ok(apply(seat,reload.id));assert.ok(apply(seat,mark.id));assert.equal(seat.weapon,'harpoon-ii');
  assert.equal(apply(seat,mark.id),false);assert.equal(apply(bot,mark.id),false);
  near(weaponProfile('harpoon-ii',runConfig({helm:makeSeat('helm'),harpooner:seat},[{id:'h',role:'harpooner'}]),'h').reload,9.6);
});
test('only two scripted supply ships spawn, drop matching cargo once, and boss death stops schedule',()=>{
  const config=course({encounter:'battle',bossId:0,goalRadius:3,convoyInterval:35,enemies:[{id:0,type:'boss',x:0,z:-14,attributes:{activationRadius:0,maxSpeed:0}}]});
  const g=createEncounter(defaults,config);ticks(g,1049);assert.equal(g.enemies.length,1);ticks(g,1);
  let supply=g.enemies.find(e=>e.type==='supply');assert.equal(supply.cargo,'upgrade');const start=supply.x;ticks(g,1);assert.ok(supply.x>start);
  supply.hp=0;ticks(g,1);assert.equal(g.pickups.length,1);assert.equal(g.pickups[0].kind,'upgrade');near(g.pickups[0].x,supply.x);
  ticks(g,1048);supply=g.enemies.find(e=>e.type==='supply');assert.equal(supply.cargo,'repair');supply.hp=0;ticks(g,1);assert.equal(g.pickups.length,2);assert.equal(g.pickups[1].kind,'repair');
  ticks(g,2200);assert.equal(g.enemies.length,1);assert.equal(g.pickups.length,2);assert.equal(g.goal,null);
  g.enemies[0].hp=0;ticks(g,1);assert.ok(g.goal);assert.equal(g.phase,'playing');
  const early=createEncounter(defaults,config);early.enemies[0].hp=0;ticks(early,2500);assert.equal(early.enemies.length,0);
});
test('local developer scenarios expose correct owned weapons and guides',()=>{
  for(const [mode,weapon] of [['dev-harpoon','harpoon'],['dev-harpoon-ii','harpoon-ii'],['dev-enclosure','mortar']]){
    let state;const session=createLocalSession({mode,clock:()=>0,onState:s=>state=s});session.tick(0);
    assert.equal(state.weapon.type,weapon);
    if(mode==='dev-enclosure')assert.equal(state.walls.length,4);
    else {assert.equal(state.pickups.length,3);session.send({type:'aim',angle:0,power:1});session.send({type:'fire',angle:0,power:1});session.tick(1/30);assert.ok(state.weapon.active);assert.equal(!!state.weapon.guided,weapon==='harpoon-ii');}
    session.close();
  }
});
test('hosted room authenticates Harpooner Mark II ownership and clears steering on helm disconnect',()=>{
  let now=0,game,display,harpoonState,gunState;
  const service=createSailingRooms({clock:()=>now,countdownMs:0,encounterFactory:()=>game=createEncounter(defaults,course({weaponsByRole:{harpooner:'harpoon-ii'}}))});
  const room=service.create('https://example.test');
  service.connect(room.key,{send:s=>display=s,close(){}});
  function connect(name,role,receive){const m=service.join({invite:room.invite,name});const peer=service.connect(m.key,{send:receive,close(){}});peer.receive({type:'role',role});peer.receive({type:'ready',ready:true});return peer;}
  const h=connect('Helm','helm',()=>{}),g=connect('Gunner','gunner-1',s=>gunState=s),p=connect('Harpoon','harpooner',s=>harpoonState=s);
  service.tick(0);service.tick(0);
  p.receive({type:'aim',angle:0,power:1});p.receive({type:'fire',angle:0,power:1,weapon:'mortar'});
  assert.equal(game.shots[0].kind,'harpoon-ii');g.receive({type:'torpedo',x:1,y:0});
  assert.equal(game.shots[0].input.x,0);
  p.receive({type:'torpedo',x:1,y:0});service.tick();assert.ok(harpoonState.weapon.guided);assert.equal(gunState.weapon.guided,undefined);assert.equal(display.weapon,undefined);
  h.disconnect();const time=game.time;now+=1000;service.tick();assert.equal(game.time,time);assert.equal(game.shots[0].input.x,0);
});
