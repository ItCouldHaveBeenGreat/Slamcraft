import test from 'node:test';
import assert from 'node:assert/strict';
import {createEncounter,defaults} from '../games/sailing/model.mjs';
import {makeSeat,apply,runConfig} from '../games/sailing/upgrades.mjs';
import {createLocalSession} from '../games/sailing/local-session.mjs';
import {createSailingRooms} from '../multiplayer/sailing-rooms.mjs';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const forward={x:0,y:1},neutral={x:0,y:0};
const course=(extra={})=>({left:-500,right:500,start:500,end:-500,reefs:[],mines:[],...extra});
const enemy=(id,x,z,attributes={})=>({id,type:'cannon',x,z,heading:180,attributes:{activationRadius:0,maxHp:1000,armor:4,...attributes}});

test('Hard Headed and Need for Speed are independent unique helm perks',()=>{
  const helm=makeSeat('helm'),gun=makeSeat('gunner-1');
  for(const id of ['hard-headed','need-for-speed']){
    assert.ok(apply(helm,id));assert.equal(apply(helm,id),false);assert.equal(apply(gun,id),false);
  }
  const config=runConfig({helm,'gunner-1':gun},[]);
  assert.equal(config.hardHeaded,true);assert.equal(config.needForSpeed,true);
  assert.equal(runConfig({helm:makeSeat('helm')},[]).hardHeaded,false);
});

test('normal and upgraded rams use relative impact, actual crew speed and armor, then stop both hulls',()=>{
  for(const speed of [1,3.5,8.75,14,19.25])for(const hardHeaded of [false,true])for(const needForSpeed of [false,true]){
    const cfg={...defaults,maxSpeed:20,acceleration:0,armor:2,hardHeaded,needForSpeed};
    const g=createEncounter(cfg,course({enemies:[enemy(0,0,-2)]}));
    g.ship.speed=speed;g.step(forward,1);
    const raw=5+3*speed;
    near(100-g.ship.hp,(raw-2)*(hardHeaded ? .25 : 1));
    near(1000-g.enemies[0].hp,raw*(needForSpeed?1+.3*Math.max(1,speed/3.5):1)-4);
    assert.equal(g.ship.speed,0);assert.equal(g.enemies[0].speed,0);
    const hp=g.ship.hp,targetHp=g.enemies[0].hp;
    g.step(neutral);assert.equal(g.ship.hp,hp);assert.equal(g.enemies[0].hp,targetHp);
  }
});

test('Need for Speed does not use incoming enemy speed for its multiplier',()=>{
  const g=createEncounter({...defaults,hardHeaded:true,needForSpeed:true},course({enemies:[{id:0,type:'supply',x:0,z:-3,heading:180,attributes:{maxHp:1000,armor:4,maxSpeed:8}}]}));
  g.step(neutral,.5);
  near(g.ship.hp,100-(5+3*8)*.25);
  near(g.enemies[0].hp,1000-((5+3*8)*1.3-4));
});

test('stacked Juice increases actual ram damage and retains health cost',()=>{
  const g=createEncounter({...defaults,juice:true,hardHeaded:true,needForSpeed:true},course());
  for(let i=0;i<3;i++){g.mines.push({id:i,x:g.ship.x,z:g.ship.z,r:.65});g.step(neutral);}
  assert.equal(g.ship.juiceStacks,3);
  for(let i=0;i<180;i++)g.step(forward);
  near(g.ship.speed,19.25);
  // Add the target through a normal fixture at a known distance instead of modifying its internals.
  const hit=createEncounter({...defaults,juice:true,hardHeaded:true,needForSpeed:true},course({enemies:[enemy(0,0,-110)]}));
  for(let i=0;i<3;i++){hit.mines.push({id:i,x:0,z:0,r:.65});hit.step(neutral);}
  for(let i=0;i<400&&hit.enemies[0].hp===1000;i++)hit.step(forward);
  near(hit.enemies[0].hp,1000-((5+3*19.25)*2.65-4));
  near(hit.ship.hp,100-15-(5+3*19.25)*.25);
});

test('ram cards do not change terrain, explosive attacker or mine damage',()=>{
  for(const fixture of [
    {reefs:[{id:0,x:0,z:-2,r:1}]},
    {enemies:[{id:0,type:'explosive',x:0,z:-1,attributes:{activationRadius:0}}]},
    {mines:[{id:0,x:0,z:-1}]}
  ]){
    const losses=[];
    for(const upgraded of [false,true]){
      const g=createEncounter({...defaults,hardHeaded:upgraded,needForSpeed:upgraded},course(fixture));
      g.ship.speed=3.5;g.step(forward,.25);losses.push(100-g.ship.hp);
    }
    assert.ok(losses[0]>0);near(losses[0],losses[1]);
  }
});

test('local ramming developer scenario acquires three stacks and sinks a target with a boosted ram',()=>{
  let state,now=0;
  const local=createLocalSession({mode:'dev-ramming',clock:()=>now,onState:s=>state=s});local.tick(0);
  let maxStacks=0,sunk=false;
  for(let i=0;i<360;i++){
    now+=1000/30;local.send({type:'helm',x:0,y:1});local.tick();
    maxStacks=Math.max(maxStacks,state.ship.juiceStacks);
    if(state.explosions?.some(e=>e.id==='enemy:0'&&e.kind==='ship')){sunk=true;break;}
  }
  assert.equal(maxStacks,3);assert.ok(sunk);assert.ok(state.ship.hp<85&&state.ship.hp>60);local.close();
});

test('damaging ship contact emits two uniquely positioned, expiring shockwaves only once',()=>{
  const g=createEncounter({...defaults,acceleration:0},course({enemies:[enemy(0,0,-2),enemy(1,8,-2)]}));
  g.ship.speed=3.5;g.step(forward,.2);
  const effects=g.explosions.filter(e=>e.kind==='impact');
  assert.equal(effects.length,2);assert.equal(new Set(effects.map(e=>e.id)).size,2);
  for(const [event,body] of [[effects[0],g.ship],[effects[1],g.enemies[0]]]){
    near(event.x,body.x);near(event.z,body.z);near(event.radius,1.72);assert.equal(event.duration,.45);
  }
  assert.equal(g.enemies[1].hp,1000);
  const hp=g.ship.hp,targetHp=g.enemies[0].hp;
  g.step(neutral,.1);assert.deepEqual(g.explosions,effects);
  g.step(neutral,.4);assert.equal(g.explosions.length,0);assert.equal(g.ship.hp,hp);assert.equal(g.enemies[0].hp,targetHp);
});

test('damaging reef and cliff contacts emit a hull and surface shockwave; fully blocked impacts do not',()=>{
  for(const extra of [{reefs:[{id:0,x:0,z:-2,r:1}]},{end:-2}]){
    const g=createEncounter({...defaults,acceleration:0},course(extra));
    g.ship.speed=3.5;g.step(forward,.5);
    assert.ok(g.ship.hp<100);
    const [hull,surface]=g.explosions;
    assert.equal(hull.kind,'impact');assert.equal(surface.kind,'impact');
    near(hull.z,g.ship.z);near(surface.z,extra.reefs?-1:-2);near(surface.x,0);
    assert.equal(g.explosions.length,2);
    const armored=createEncounter({...defaults,acceleration:0,armor:99},course(extra));
    armored.ship.speed=3.5;armored.step(forward,.5);assert.equal(armored.ship.hp,100);assert.deepEqual(armored.explosions,[]);
  }
  const armored=createEncounter({...defaults,acceleration:0,armor:99},course({enemies:[enemy(0,0,-2,{armor:99})]}));
  armored.ship.speed=3.5;armored.step(forward,.5);assert.equal(armored.ship.hp,100);assert.equal(armored.enemies[0].hp,1000);assert.deepEqual(armored.explosions,[]);
});

test('enemy-to-enemy rams have impact feedback and lethal rams also preserve the normal destruction effect',()=>{
  const enemies=createEncounter(defaults,course({enemies:[enemy(0,10,-10),enemy(1,10,-11)]}));
  enemies.enemies[0].speed=3;
  enemies.step(neutral);
  assert.equal(enemies.explosions.length,2);assert.ok(enemies.explosions.every(e=>e.kind==='impact'));
  assert.equal(enemies.ship.hp,100);
  const lethal=createEncounter({...defaults,acceleration:0},course({enemies:[enemy(0,0,-2,{maxHp:1})]}));
  lethal.ship.speed=3.5;lethal.step(forward,.5);
  assert.equal(lethal.enemies.length,0);assert.equal(lethal.explosions.filter(e=>e.kind==='impact').length,2);
  assert.ok(lethal.explosions.some(e=>e.kind==='ship'&&e.id==='enemy:0'));
});


test('impact effects obey sight filtering and are not sent to phone-only controllers',()=>{
  let game,displayState,helmState;
  const rooms=createSailingRooms({countdownMs:0,encounterFactory:()=>game=createEncounter(defaults,course({
    enemies:[enemy(0,0,-2),enemy(1,0,-40),enemy(2,0,-41)]
  }))});
  const room=rooms.create('https://example.test'),helm=rooms.join({invite:room.invite,name:'Helm'});
  rooms.connect(room.key,{send:s=>displayState=s,close(){}});
  const player=rooms.connect(helm.key,{send:s=>helmState=s,close(){}});
  player.receive({type:'ready',ready:true});rooms.tick();rooms.tick();
  // Reset the distant fixture overlap after the room's initial tick.
  Object.assign(game.enemies[1],{x:0,z:-40,speed:3});Object.assign(game.enemies[2],{x:0,z:-41,speed:0});
  game.ship.speed=3.5;game.step(forward,.5);rooms.tick(0);
  const impacts=game.explosions.filter(e=>e.kind==='impact');
  assert.equal(impacts.length,4);
  assert.equal(displayState.explosions.filter(e=>e.kind==='impact').length,2);
  assert.ok(displayState.explosions.every(e=>Math.hypot(e.x-game.ship.x,e.z-game.ship.z)<=game.ship.sight));
  assert.equal(helmState.explosions,undefined);
});
