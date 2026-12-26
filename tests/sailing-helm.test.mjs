import test from 'node:test';
import assert from 'node:assert/strict';
import { createHelmLever } from '../games/sailing/helm-input.mjs';
import { createLocalSession } from '../games/sailing/local-session.mjs';

test('helm lever holds both axes after normal release, retouches, centers and cancels',()=>{
  const lever=createHelmLever();assert.equal(lever.command(),null);
  assert.deepEqual(lever.set(-.6,.85),{x:-.6,y:.85});
  assert.deepEqual(lever.release(),{x:-.6,y:.85});
  assert.deepEqual(lever.command(),{x:-.6,y:.85});
  assert.deepEqual(lever.set(2,-2),{x:1,y:-1});
  assert.deepEqual(lever.release(),{x:1,y:-1});
  assert.deepEqual(lever.set(0,0),{x:0,y:0});
  assert.deepEqual(lever.command(),{x:0,y:0});
  assert.deepEqual(lever.cancel(),{x:0,y:0});assert.equal(lever.command(),null);
});

test('renewing a released helm command continues motion, while centering and cancellation brake',()=>{
  let now=0,state;
  const local=createLocalSession({clock:()=>now,onState:s=>state=s}),lever=createHelmLever();
  function advance(n){for(let i=0;i<n;i++){now+=1000/30;const c=lever.command();if(c&&i%2===0)local.send({type:'helm',...c});local.tick();}}
  local.tick(0);local.send({type:'ready',ready:true});advance(153);assert.equal(state.phase,'playing');
  lever.set(.3,1);lever.release();advance(60);
  assert.ok(state.ship.speed>2);assert.ok(state.ship.heading>35);
  lever.set(0,0);lever.release();const heading=state.ship.heading;advance(60);
  assert.ok(state.ship.speed<2);assert.equal(state.ship.heading,heading);
  lever.set(.5,1);lever.release();advance(10);const neutral=lever.cancel();local.send({type:'helm',...neutral});
  const oldHeading=state.ship.heading;advance(200);assert.equal(state.ship.heading,oldHeading);assert.equal(state.ship.speed,0);
  local.close();
});
