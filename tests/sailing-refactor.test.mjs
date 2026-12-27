import test from 'node:test';
import assert from 'node:assert/strict';
import {createEncounter,defaults} from '../games/sailing/model.mjs';
import {shortestTurn,relativeSpeed,sweptCircleContacts} from '../games/sailing/geometry.mjs';
import {compassMarker} from '../games/sailing/presentation.mjs';
import {roles,roleLabel,weaponRole,defaultWeapon} from '../games/sailing/crew.mjs';
const course=(extra={})=>({left:-20,right:20,start:20,end:-20,goal:null,reefs:[],mines:[],enemies:[],...extra});
test('crossing a noncombat convoy hull initializes its terrain contact state',()=>{
  const g=createEncounter(defaults,course({enemies:[{id:0,type:'supply',x:1,z:0,heading:270,cargo:'upgrade'}]}));
  g.step({x:0,y:0});
  assert.ok(g.ship.hp<defaults.maxHp);
  assert.ok(g.enemies[0].hp<g.enemies[0].maxHp);
  assert.equal(g.ship.speed,0);
  assert.equal(g.pickups.length,0);
  assert.ok(g.report().hullHits>0);
  g.step({x:0,y:0});
});
test('shared geometry gives stable first contacts and north-up bearings',()=>{
  const targets=[{id:0,x:0,z:-7,r:1},{id:1,x:0,z:-3,r:1},{id:2,x:7,z:0,r:1}];
  const hits=sweptCircleContacts({x:0,z:0},{x:0,z:-10},targets,1);
  assert.deepEqual(hits.map(h=>h.target.id),[1,0]);
  assert.deepEqual(hits.map(h=>h.t),[.1,.5]);
  assert.equal(shortestTurn(350,10),20);
  assert.equal(shortestTurn(0,180),-180);
  assert.ok(Math.abs(relativeSpeed({heading:0,speed:2},{heading:180,speed:3})-5)<1e-9);
  assert.deepEqual(compassMarker({x:0,z:0},{x:3,z:-4}),{arrow:'↗',distance:5});
});
test('crew roster and weapon defaults have one common definition',()=>{
  assert.equal(new Set(roles).size,5);
  assert.equal(roles.filter(weaponRole).length,4);
  assert.equal(roleLabel('harpooner'),'Harpooner');
  assert.equal(defaultWeapon('harpooner'),'harpoon');
  assert.equal(defaultWeapon('gunner-1'),'mortar');
});
