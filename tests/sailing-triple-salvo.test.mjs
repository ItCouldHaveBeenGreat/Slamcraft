import test from 'node:test';
import assert from 'node:assert/strict';
import {createEncounter,defaults,weaponProfile,mortarSalvo} from '../games/sailing/model.mjs';
import {makeSeat,apply,draw,runConfig} from '../games/sailing/upgrades.mjs';
import {createLocalSession} from '../games/sailing/local-session.mjs';
import {createRoomCore} from '../games/sailing/room-core.mjs';
const neutral={x:0,y:0};
const course=opts=>({left:-50,right:50,start:50,end:-50,reefs:[],mines:[],...opts});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
test('Triple salvo is unique, eligible for both mortar types, dormant on other branches and stacks with reload upgrades',()=>{
  const helm=makeSeat('helm'),gun=makeSeat('gunner-1'),other=makeSeat('gunner-2');
  assert.ok(apply(gun,'triple-salvo'));assert.equal(apply(gun,'triple-salvo'),false);assert.ok(apply(gun,'reload'));assert.ok(apply(gun,'heavy-mortar'));
  assert.ok(apply(other,'rapid'));assert.equal(apply(other,'triple-salvo'),false);
  const c=runConfig({helm,'gunner-1':gun,'gunner-2':other},[{role:'gunner-1',id:'a'},{role:'gunner-2',id:'b'}]);
  const w=weaponProfile('heavy-mortar',c,'a');assert.equal(w.salvoCount,3);near(w.reload,6.3);assert.equal(w.shotDamage,48);
  assert.equal(weaponProfile('rapid',c,'a').salvoCount,undefined);near(weaponProfile('rapid',c,'a').reload,.27);
  assert.equal(weaponProfile('mortar',c,'b').salvoCount,undefined);
  const fresh=makeSeat('gunner-1');assert.ok(apply(fresh,'heavy-mortar'));assert.ok(apply(fresh,'triple-salvo'));
  assert.ok(!draw(other,()=>.999).some(c=>c.id==='triple-salvo'));
});
test('three independent ballistic shells with shared reload, distinct landings and three burn stacks',()=>{
  const c={...defaults,weaponModifiers:{a:{salvo:true,burn:true}}};
  const g=createEncounter(c,course({enemies:[{id:0,type:'cannon',x:0,z:-15,attributes:{radius:1.2,maxHp:1000,activationRadius:0}}]}));
  const w=weaponProfile('mortar',c,'a'),positions=mortarSalvo(0,.5,w,c.radius+.1);
  assert.equal(w.reload,7);assert.equal(w.shotDamage,36);assert.equal(g.weaponStatus('a').salvoCount,3);
  near(positions[0].x,0);near(positions[0].z,-15);near(positions[1].x,-.8);near(positions[2].x,.8);near(positions[1].z,positions[2].z);
  assert.ok(g.fire('a','#fff',0,.5));assert.equal(g.shots.length,3);assert.equal(new Set(g.shots.map(s=>s.id)).size,3);
  assert.ok(g.shots.every(s=>s.kind==='mortar'&&s.damage===36));assert.equal(g.weaponStatus('a').remaining,7);
  assert.equal(g.fire('a','#fff',0,.5),false);
  for(let i=0;i<60;i++)g.step(neutral);
  assert.equal(g.shots.length,0);assert.equal(g.enemies[0].hp,1000-108);assert.equal(g.enemies[0].burn.stacks,3);
  assert.equal(g.report().fired,3);assert.equal(g.report().hits,3);assert.equal(g.explosions.filter(x=>x.kind==='weapon').length,3);
  assert.equal(g.fire('a','#fff',0,.5),false);
  for(let i=0;i<150;i++)g.step(neutral);
  near(g.weaponStatus('a').remaining,0);assert.ok(g.fire('a','#fff',0,.5));assert.equal(g.report().fired,6);
});
test('salvo launch is atomic at projectile capacity',()=>{
  const g=createEncounter({...defaults,weaponModifiers:{a:{salvo:true}}},course({}));
  for(let i=0;i<98;i++)assert.ok(g.fire('other'+i,'#fff',90,1));
  assert.equal(g.fire('a','#fff',0,.5),false);assert.equal(g.shots.length,98);assert.equal(g.weaponStatus('a').remaining,0);
  assert.ok(!g.report().gunners.some(row=>row.owner==='a'));
});
test('developer triple mortar fixture uses the real aim preview, cooldown, and owner-specific shots',()=>{
  let now=0,state;const s=createLocalSession({mode:'dev-triple-mortar',clock:()=>now,onState:v=>state=v});
  s.tick();assert.equal(state.weapon.salvoCount,3);assert.equal(state.weapon.reload,7);
  const step=()=>{now+=1000/30;s.tick();};
  s.send({type:'aim',angle:0,power:.5});step();assert.equal(state.aims[0].landings.length,3);
  const expected=state.aims[0].landings;
  s.send({type:'fire',angle:0,power:.5});step();assert.equal(state.shots.length,3);
  for(const [i,shot] of state.shots.entries()){near(shot.x+shot.dx*shot.remaining,expected[i].x);near(shot.z+shot.dz*shot.remaining,expected[i].z);}
  assert.ok(state.weapon.remaining>6.9);
  s.send({type:'aim',angle:0,power:.5});step();assert.equal(state.aims[0].coolingDown,true);s.close();
});
test('bots tag every salvo shell and safely target mine clusters accounting for all three landings',()=>{
  let now=0,id=0,g;
  const core=createRoomCore({secret:()=>String(++id),makeInvite:()=>({}),RoomError:Error,countdownMs:0,clock:()=>now,encounterFactory:()=>g=createEncounter({...defaults,sight:14,weaponModifiers:{'bot:gunner-1':{salvo:true}}},course({gunnerBots:true,clearMines:true,mines:[{id:0,x:0,z:-12},{id:1,x:2.6,z:-12}]}))});
  const r=core.create('https://example.com'),p=core.join({invite:r.invite,name:'Helm'});const h=core.connect(p.key,{send(){},close(){}});h.receive({type:'ready',ready:true});core.tick(0);core.tick(0);
  for(let i=0;i<25;i++){now+=1000/30;core.tick();}
  assert.equal(g.shots.length,3);assert.ok(g.shots.every(s=>s.owner==='bot:gunner-1'&&s.botMineIds.includes(0)&&s.botMineIds.includes(1)));
  for(let i=0;i<75;i++){now+=1000/30;core.tick();}
  assert.equal(g.mines.length,0);assert.equal(g.ship.hp,100);assert.equal(g.report().fired,3);
});
