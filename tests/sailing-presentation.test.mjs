import test from 'node:test';
import assert from 'node:assert/strict';
import { createShotInterpolator, sinkingPose } from '../games/sailing/presentation.mjs';

test('cannonball positions smoothly interpolate confirmed snapshots without overshoot',()=>{
  const p=createShotInterpolator(),shot=(x,z)=>({id:1,x,z,color:'#ab1234'});
  p.update([shot(0,0)],0,0);
  p.update([shot(4,-2)],.1,100);
  assert.deepEqual(p.sample(100),[shot(0,0)]);
  assert.deepEqual(p.sample(125),[shot(1,-.5)]);
  assert.deepEqual(p.sample(150),[shot(2,-1)]);
  assert.deepEqual(p.sample(200),[shot(4,-2)]);
  assert.deepEqual(p.sample(400),[shot(4,-2)]);
  p.update([shot(8,-4)],.2,210);
  const before=p.sample(235);
  p.update([shot(10,-5)],.25,235);
  assert.deepEqual(p.sample(235),before);
  assert.deepEqual(p.sample(285),[shot(10,-5)]);
  p.update([], .3,300);assert.deepEqual(p.sample(300),[]);
});

test('first visibility, pause, terminal state and long snapshot gaps do not predict shots',()=>{
  const p=createShotInterpolator(),shot=(x)=>({id:2,x,z:4});
  p.update([shot(2)],1,1000);assert.deepEqual(p.sample(1000),[shot(2)]);
  p.update([shot(5)],2,2000);assert.deepEqual(p.sample(2100),[shot(5)]);
  p.update([shot(6)],2.1,2100,false);assert.deepEqual(p.sample(2100),[shot(6)]);
  p.update([],2.1,2101,false);assert.deepEqual(p.sample(2101),[]);
});

test('enemy heading interpolates over the shortest arc without rotating the long way',()=>{
  const p=createShotInterpolator(),enemy=(heading)=>({id:1,x:0,z:0,heading});
  p.update([enemy(350)],0,0);p.update([enemy(10)],.1,100);
  assert.equal(p.sample(150)[0].heading,0);
  assert.equal(p.sample(200)[0].heading,10);
});

test('crew wreck starts at the surface, lists and sinks, then leaves empty water before the report',()=>{
  const start=sinkingPose(0),burst=sinkingPose(600),middle=sinkingPose(2500),gone=sinkingPose(4100),end=sinkingPose(5000);
  assert.equal(start.depth,0);assert.equal(start.burst,0);assert.equal(start.visible,true);
  assert.ok(burst.burst>0&&burst.burst<1);assert.ok(burst.smoke>0);
  assert.equal(middle.burst,1);assert.ok(middle.depth>0&&middle.tilt>0);assert.equal(middle.visible,true);
  assert.equal(gone.visible,false);assert.ok(gone.depth>2.5);
  assert.equal(end.smoke,0);assert.equal(end.visible,false);assert.deepEqual(sinkingPose(6000),end);
});
