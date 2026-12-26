import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalSession, scenarios } from '../games/sailing/local-session.mjs';
import { createEncounter, defaults } from '../games/sailing/model.mjs';

function harness(mode) {
  let now=0,state;
  const session=createLocalSession({mode,clock:()=>now,onState:s=>state=s});
  session.tick(0);
  function step(n=1,command) {
    for(let i=0;i<n;i++){now+=1000/30;if(command&&i%2===0)session.send(command);session.tick();}
  }
  return {session,step,get state(){return state;},get me(){return state.players.find(p=>p.id===state.you);}};
}

test('local solo starts with one fixed helm, a ready lobby, and identical Chase motion',()=>{
  const h=harness('solo');
  assert.equal(h.state.phase,'lobby');
  assert.equal(h.state.players.length,1);
  assert.equal(h.me.role,'helm');
  assert.deepEqual(h.state.bots,['gunner-1','gunner-2','gunner-3','carpenter']);
  h.session.send({type:'role',role:'gunner-1'});h.step();assert.equal(h.me.role,'helm');
  h.session.send({type:'helm',x:1,y:1});h.step();assert.equal(h.state.ship,undefined);
  h.session.send({type:'ready',ready:true});h.step();assert.equal(h.state.phase,'countdown');
  h.step(149);assert.equal(h.state.phase,'countdown');
  h.step(2);assert.equal(h.state.phase,'playing');
  assert.equal(h.state.goal.z,-390);
  const reference=createEncounter({...defaults,sight:14});
  h.step(60,{type:'helm',x:0,y:1});
  for(let i=0;i<60;i++)reference.step({x:0,y:1});
  assert.deepEqual(h.state.ship,reference.ship);
  h.session.send({type:'aim',angle:90,power:1});h.session.send({type:'fire',angle:90,power:1});h.step();
  assert.deepEqual(h.state.shots,[]);
  h.step(180,{type:'helm',x:0,y:1});assert.ok(h.state.ship.hp<defaults.maxHp);
  h.step(40,{type:'helm',x:1,y:-1});assert.ok(h.state.ship.heading>0);assert.equal(h.state.ship.speed,0);
  const elapsed=h.state.elapsed;h.session.close();h.step(30);assert.equal(h.state.elapsed,elapsed);
});

test('stationary dev fixture uses the actual aim, fire, expiry and cooldown paths',()=>{
  assert.equal(scenarios.find(s=>s.id==='dev-gunner').role,'gunner-1');
  const h=harness('dev-gunner');
  assert.equal(h.state.phase,'playing');assert.equal(h.me.role,'gunner-1');
  assert.equal(h.state.goal,null);assert.equal(h.state.ship.heading,0);assert.equal(h.state.ship.hp,100);
  const ship={...h.state.ship};
  h.step(30,{type:'helm',x:1,y:1});assert.deepEqual(h.state.ship,ship);
  h.session.send({type:'aim',angle:90,power:.5});h.step();assert.equal(h.state.aims[0].angle,90);
  assert.equal(h.state.aims[0].color,h.me.color);
  assert.equal(h.state.aims[0].range,14);
  h.session.send({type:'cancel'});h.step();assert.equal(h.state.aims.length,0);
  h.session.send({type:'fire',angle:90,power:1});h.step();assert.equal(h.state.shots.length,0);
  const fire=(angle,power)=>{h.session.send({type:'aim',angle,power});h.session.send({type:'fire',angle,power});h.step();};
  fire(90,.5);assert.equal(h.state.shots.length,1);assert.equal(h.state.aims.length,0);
  const first={...h.state.shots[0]};assert.ok(first.x>1);assert.ok(Math.abs(first.z)<1e-8);
  fire(180,1);assert.equal(h.state.shots.length,1);
  h.step(10);assert.ok(h.state.shots[0].x>first.x);
  h.step(105);fire(180,1);assert.equal(h.state.shots.length,1);assert.ok(h.state.shots[0].z>1);
  h.session.send({type:'aim',angle:270,power:1});h.step();assert.equal(h.state.aims.length,1);
  h.step(32);assert.equal(h.state.aims.length,0);
  h.step(Math.ceil(defaults.maxRange/defaults.minShotSpeed*30));assert.equal(h.state.shots.length,0);assert.deepEqual(h.state.ship,ship);
  const reset=harness('dev-gunner');assert.deepEqual(reset.state.ship,ship);assert.equal(reset.state.elapsed,0);
  assert.deepEqual(reset.state.shots,[]);assert.deepEqual(reset.state.aims,[]);
  reset.session.send({type:'aim',angle:270,power:1});reset.session.send({type:'fire',angle:270,power:1});reset.step();
  assert.equal(reset.state.shots.length,1);assert.equal(h.state.shots.length,0);
});
