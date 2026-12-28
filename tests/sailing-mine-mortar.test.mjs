import test from 'node:test';
import assert from 'node:assert/strict';
import {createEncounter,defaults,weaponProfile,blastDamage,pursuitInput,explosiveDefaults} from '../games/sailing/model.mjs';
import {makeSeat,apply,runConfig} from '../games/sailing/upgrades.mjs';
import {createLocalSession} from '../games/sailing/local-session.mjs';
import {updateBots} from '../games/sailing/crew-bots.mjs';

const neutral={x:0,y:0};
const course=(extra={})=>({left:-50,right:50,start:50,end:-50,goal:null,reefs:[],mines:[],enemies:[],...extra});
const enemy=(id,x,z,attributes={})=>({id,type:'cannon',x,z,heading:180,attributes:{activationRadius:0,maxHp:200,...attributes}});
const tick=(g,n)=>{for(let i=0;i<n;i++)g.step(neutral);};
const land=g=>{for(let i=0;i<200&&g.shots.some(s=>s.kind==='mine-mortar');i++)g.step(neutral);assert.ok(!g.shots.some(s=>s.kind==='mine-mortar'));};
const mineConfig=(extra={})=>({...defaults,...extra,weaponModifiers:{...extra.weaponModifiers,gun:{...extra.weaponModifiers?.gun,mineLayer:true}}});
const launch=(g,power=.45,angle=0,type='mortar')=>assert.ok(g.fire('gun','#ff5829',angle,power,type));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);

test('Mine Layer follows the original ballistic arc, deploys only at landing, and does not auto-detonate adjacent mines',()=>{
  const g=createEncounter(mineConfig(),course({mines:[{id:0,x:0,z:-15}]}));
  launch(g);tick(g,20);assert.equal(g.mines.length,1);assert.ok(g.shots[0].height>2);
  assert.equal(g.shots[0].speed,7.125);assert.equal(g.fire('gun','#fff',0,1,'mortar'),false);
  land(g);assert.equal(g.explosions.length,0);assert.equal(g.mines.length,2);
  const m=g.mines.find(m=>m.deployed);near(m.x,0);near(m.z,-14);assert.equal(m.r,1.9);
  assert.equal(m.damage,54);assert.equal(m.blastRadius,2.9);assert.equal(m.color,'#ff5829');
  assert.equal(g.report().hits,1);assert.equal(g.report().misses,0);
  tick(g,200);assert.equal(g.mines.length,2);
  launch(g,.45,90);land(g);assert.equal(new Set(g.mines.map(m=>m.id)).size,3);
  const fresh=createEncounter(defaults,g.course);assert.equal(fresh.mines.length,1);
  const out=createEncounter(mineConfig(),course({end:-10}));launch(out);land(out);assert.equal(out.mines.length,0);assert.equal(out.report().misses,1);
});

test('direct landing triggers immediately, with the same hit tolerance and 54 raw damage only once',()=>{
  const cfg=mineConfig({weaponModifiers:{gun:{burn:true}}});
  const g=createEncounter(cfg,course({enemies:[enemy(0,0,-14,{armor:5}),enemy(1,2.5,-14)]}));
  launch(g);land(g);
  assert.equal(g.mines.length,0);assert.equal(g.explosions.filter(e=>e.kind==='mine').length,1);
  near(g.enemies[0].hp,151);near(g.enemies[1].hp,200-blastDamage(2.5,g.enemies[1].r,2.9,54,0));
  assert.equal(g.enemies[0].burn.stacks,1);assert.equal(g.enemies[1].burn.stacks,1);
  assert.equal(g.report().hits,1);
  const forgiving=createEncounter(mineConfig(),course({enemies:[enemy(0,2.5,-14)]}));
  launch(forgiving);land(forgiving);assert.equal(forgiving.mines.length,0);assert.ok(forgiving.enemies[0].hp<200);
  const mortar=createEncounter(defaults,forgiving.course);mortar.fire('gun','#fff',0,.45,'mortar');tick(mortar,60);assert.ok(mortar.enemies[0].hp<200);assert.ok(forgiving.enemies[0].hp<mortar.enemies[0].hp);
});

test('deployed mines damage own ship on swept contact, with exact Juice mitigation and boost',()=>{
  for(const juice of [false,true]){
    const g=createEncounter(mineConfig({juice,maxSpeed:20,acceleration:100}),course());
    launch(g);land(g);g.ship.z=-5;g.ship.speed=20;
    g.step({x:0,y:1},.5);
    assert.equal(g.mines.length,0);
    const loss=blastDamage(1.9+defaults.radius,defaults.radius,2.9,54);near(g.ship.hp,100-(juice?Math.min(5,loss*.25):loss));
    assert.equal(g.ship.juiceRemaining,juice?15:0);assert.equal(g.report().minesDetonated,1);
  }
});

test('landing on the crew triggers Juice, while shooting a nearby own mine causes damage but no boost',()=>{
  const direct=createEncounter(mineConfig({juice:true}),course());
  launch(direct);direct.ship.z=-14;land(direct);
  assert.equal(direct.mines.length,0);near(direct.ship.hp,95);assert.equal(direct.ship.juiceRemaining,15);
  const indirect=createEncounter(mineConfig({juice:true}),course());
  launch(indirect);land(indirect);indirect.ship.x=3.4;indirect.ship.z=-14;
  assert.ok(indirect.fire('other','#fff',270,1,'laser'));assert.equal(indirect.mines.length,0);
  assert.ok(indirect.ship.hp<100);assert.equal(indirect.ship.juiceRemaining,0);
});

test('enemy hulls can trigger deployed mines and steering uses their live contact radius',()=>{
  const g=createEncounter(mineConfig(),course({enemies:[{id:0,type:'supply',x:-40,z:-30,heading:90,attributes:{maxHp:200,maxSpeed:20}}]}));
  launch(g);land(g);const m=g.mines[0],e=g.enemies[0];
  Object.assign(e,{x:-10,z:-14,heading:90});
  g.step(neutral,1);
  assert.equal(g.mines.length,0);assert.ok(e.hp<200);assert.ok(e.x<0);
  const pursuer={x:0,z:-9,heading:0,speed:2};
  assert.deepEqual(pursuitInput(pursuer,{x:0,z:-24},g.course,explosiveDefaults,undefined,[]),{x:0,y:1});
  const avoided=pursuitInput(pursuer,{x:0,z:-24},g.course,explosiveDefaults,undefined,[m]);
  assert.ok(avoided.x!==0||avoided.y<1,'live mine changes steering before contact');
});

test('mines chain, retain unique credit, and use upgraded damage, blast and trigger radius',()=>{
  const helm=makeSeat('helm'),gun=makeSeat('gunner-1');
  assert.ok(apply(gun,'mine-mortar'));assert.equal(gun.weapon,'mortar');assert.ok(apply(gun,'heavy-mortar'));assert.equal(gun.weapon,'heavy-mortar');assert.equal(apply(gun,'mine-mortar'),false);
  assert.equal(apply(makeSeat('gunner-2',true),'mine-mortar'),false);assert.equal(apply(gun,'rapid'),false);
  for(const id of ['triple-salvo','heavy-ammo','blast','reload','powder'])assert.ok(apply(gun,id));
  const config=runConfig({helm,'gunner-1':gun},[{id:'gun',role:'gunner-1'}]),w=weaponProfile(gun.weapon,config,'gun');
  near(w.shotDamage,82.8);near(w.blastRadius,4.32);near(w.triggerRadius,3.12);near(w.reload,6.3);near(w.maxShotSpeed,7.8375);
  const g=createEncounter(config,course());launch(g,.45,0,gun.weapon);assert.equal(g.shots.length,3);land(g);
  assert.equal(g.mines.length,3);assert.equal(g.explosions.length,0);
  assert.ok(g.fire('other','#fff',0,1,'laser'));assert.equal(g.mines.length,0);
  assert.equal(g.explosions.filter(e=>e.kind==='mine').length,3);
  assert.equal(g.report().gunners.find(r=>r.owner==='gun').hits,3);
});

test('deployed mines can destroy armored walls and ordinary environmental mines retain their values',()=>{
  const g=createEncounter(mineConfig(),course({walls:[{id:'wall',x:0,z:-14,w:1,d:1,hp:100,armor:10}]}));
  launch(g);land(g);assert.equal(g.mines.length,0);near(g.walls[0].hp,56);
  const standard=createEncounter(mineConfig(),course({mines:[{id:0,x:0,z:0}],walls:[{id:'wall',x:0,z:-4,w:1,d:1,hp:100,armor:10}]}));
  standard.step(neutral);assert.equal(standard.ship.hp,70);assert.equal(standard.walls[0].hp,100);
});

test('crew bots do not deliberately clear deployed mines',()=>{
  const g=createEncounter(mineConfig(),course({clearMines:true}));
  launch(g);land(g);
  const room={phase:'playing',game:g,players:[],aims:new Map(),gunnerBots:[{id:'bot:gunner-1',role:'gunner-1',color:'#fff',bot:true,reaction:.45,pending:null}]};
  updateBots(room,1000);assert.equal(room.gunnerBots[0].pending,null);assert.equal(room.aims.size,0);
});

test('developer fixture uses real server-owned weapon, preview, cooldown and mine snapshots',()=>{
  let state,now=0;
  const local=createLocalSession({mode:'dev-mine-mortar',clock:()=>now,onState:s=>state=s});
  local.tick(0);assert.equal(state.weapon.type,'mortar');assert.equal(state.weapon.mineLayer,true);assert.equal(state.weapon.damage,54);assert.equal(state.weapon.triggerRadius,1.9);
  local.send({type:'aim',angle:90,power:.25});local.tick(0);
  assert.equal(state.aims[0].weapon,'mortar');assert.equal(state.aims[0].triggerRadius,1.9);
  local.send({type:'fire',angle:90,power:.25,weapon:'mortar'});local.tick();
  assert.equal(state.shots[0].kind,'mine-mortar');assert.ok(state.weapon.remaining>0);
  for(let i=0;i<60;i++){now+=1000/30;local.tick();}
  assert.ok(state.mines.some(m=>m.deployed));local.close();
});

test('enemy projectile triggers a crew mine and chains into an ordinary mine using separate damage profiles',()=>{
  const g=createEncounter(mineConfig(),course({mines:[{id:0,x:0,z:-16}],enemies:[enemy(0,0,-10.5,{maxHp:300})]}));
  // Enemy sits outside trigger radius until the shell deploys, then fires a fast
  // surface projectile across it. Use the same shot representation as enemyFire.
  launch(g);land(g);assert.equal(g.mines.length,2);
  g.shots.push({id:100,owner:'enemy:0',sourceEnemyId:0,faction:'enemy',color:'#c74c40',x:0,z:-10.5,dx:0,dz:-1,speed:30,remaining:20,damage:12});
  g.step(neutral,.2);
  assert.equal(g.mines.length,0);assert.equal(g.shots.length,0);
  assert.equal(g.explosions.filter(e=>e.kind==='mine').length,2);
  near(g.enemies[0].hp,300-blastDamage(3.5,g.enemies[0].r,2.9,54)-blastDamage(5.5,g.enemies[0].r,4.5,30));
});

test('Mine Layer and Triple salvo stack in either order and become dormant after switching to rapid-fire',()=>{
  for(const order of [['mine-mortar','triple-salvo'],['triple-salvo','mine-mortar']]){
    const gun=makeSeat('gunner-1'),seats={helm:makeSeat('helm'),'gunner-1':gun};
    for(const id of order)assert.ok(apply(gun,id));
    assert.equal(gun.weapon,'mortar');
    const config=()=>runConfig(seats,[{id:'gun',role:'gunner-1'}]);
    const g=createEncounter(config(),course());launch(g);assert.equal(g.shots.length,3);
    land(g);assert.equal(g.mines.length,3);assert.equal(g.weaponStatus('gun').reload,7);
    assert.ok(apply(gun,'rapid'));const rapid=weaponProfile(gun.weapon,config(),'gun');
    assert.equal(rapid.mineLayer,undefined);assert.equal(rapid.salvoCount,undefined);assert.equal(rapid.shotDamage,6);
    const other=weaponProfile('mortar',config(),'another-gunner');assert.equal(other.shotDamage,36);assert.equal(other.mineLayer,undefined);
  }
});
