import test from 'node:test';
import assert from 'node:assert/strict';
import {createCueTracker} from '../games/sailing/audio.mjs';
import {createEncounter,defaults} from '../games/sailing/model.mjs';
import {createRoomCore} from '../games/sailing/room-core.mjs';
const course=extra=>({left:-50,right:50,start:50,end:-50,reefs:[],mines:[],gunnerBots:false,...extra});
const neutral={x:0,y:0};

test('cue tracker plays confirmed sounds once, countdown and GO only on observed transitions',()=>{
  const c=createCueTracker(),state={phase:'lobby',encounterSerial:0,remaining:0,elapsed:0};
  const u=extra=>c.update({...state,...extra});
  assert.deepEqual(u({}),[]);
  const count={phase:'countdown',encounterSerial:1,remaining:5000};
  assert.deepEqual(u(count),['tick']);assert.deepEqual(u(count),[]);
  assert.deepEqual(u({...count,remaining:4000}),['tick']);
  const playing={phase:'playing',encounterSerial:1,goRemaining:1000,elapsed:0};
  assert.deepEqual(u(playing),['go']);
  const shot={id:1,kind:'cannon',at:.03};
  assert.deepEqual(u({...playing,elapsed:.05,sounds:[shot]}),['cannon']);
  assert.deepEqual(u({...playing,elapsed:.1,sounds:[shot]}),[]);
  assert.deepEqual(u({...playing,elapsed:1,sounds:[{id:2,kind:'impact',at:.1}]}),[]);
  assert.deepEqual(u({...playing,phase:'celebrating'}),['success']);
  assert.deepEqual(u({...playing,phase:'celebrating'}),[]);
  assert.deepEqual(u({...playing,phase:'triumph'}),['victory']);
  c.reset();assert.deepEqual(u({...playing,elapsed:.05,sounds:[shot]}),[]);
  assert.deepEqual(u({...playing,elapsed:.06,sounds:[shot,{id:2,kind:'rapid',at:.06}]}),['rapid']);
});
test('model emits sounds for accepted launches, pickup and real collisions, not blocked commands',()=>{
  const g=createEncounter(defaults,course({pickups:[{id:0,x:0,z:0}],reefs:[{id:0,x:0,z:-3,r:1}]}));
  assert.ok(g.fire('a','#fff',0,1,'mortar'));assert.equal(g.fire('a','#fff',0,1,'mortar'),false);
  assert.deepEqual(g.soundEvents.map(e=>e.kind),['cannon']);
  g.step(neutral);assert.ok(g.soundEvents.some(e=>e.kind==='treasure'));
  for(let i=0;i<100;i++)g.step({x:0,y:1});
  assert.ok(g.soundEvents.some(e=>e.kind==='impact'));
  assert.ok(g.soundEvents.length<=128);
});
test('display-only audio respects sight, rejects countdown inputs and does not leak remote events',()=>{
  let id=0,now=0,display,player,g;
  const core=createRoomCore({secret:()=>String(++id),makeInvite:()=>({}),RoomError:Error,clock:()=>now,countdownMs:1000,encounterFactory:()=>g=createEncounter({...defaults,sight:5},course({mines:[{id:0,x:0,z:0}]}))});
  const room=core.create(),h=core.join({invite:room.invite,name:'helm'});
  core.connect(room.key,{send:s=>display=s,close(){}});const peer=core.connect(h.key,{send:s=>player=s,close(){}});
  peer.receive({type:'ready',ready:true});core.tick();assert.equal(display.phase,'countdown');assert.deepEqual(display.sounds,[]);assert.equal(player.sounds,undefined);
  peer.receive({type:'helm',x:0,y:1});now=500;core.tick();assert.equal(g.time,0);assert.equal(g.ship.speed,0);
  now=1000;core.tick();assert.equal(display.phase,'playing');
  g.soundEvents.push({id:100,kind:'cannon',x:40,z:40,at:0});core.tick();
  assert.ok(display.sounds.some(e=>e.kind==='explosion'));assert.ok(!display.sounds.some(e=>e.id===100));assert.equal(player.sounds,undefined);
});

test('encounter music decodes once, waits for playing, and stops without late or duplicate sources',async()=>{
  const {createEncounterMusic}=await import('../games/sailing/audio.mjs');
  let resolve,loads=0,starts=0,stops=0;
  const track=createEncounterMusic(()=>{loads++;return new Promise(r=>resolve=r);});
  const ctx={state:'running',createBufferSource(){return {connect(){},disconnect(){},start(){assert.equal(this.loop,true);starts++;},stop(){stops++;}};}};
  const output={};
  track.set(false,ctx,output);assert.equal(loads,0);
  track.set(true,ctx,output);track.set(true,ctx,output);await Promise.resolve();assert.equal(loads,1);
  track.set(false,ctx,output);resolve({duration:16});await new Promise(r=>setImmediate(r));assert.equal(starts,0);
  track.set(true,ctx,output);track.set(true,ctx,output);assert.equal(starts,1);
  track.set(false,ctx,output);track.set(false,ctx,output);assert.equal(stops,1);
  ctx.state='suspended';track.set(true,ctx,output);assert.equal(starts,1);
  ctx.state='running';track.set(true,ctx,output);assert.equal(starts,2);assert.equal(loads,1);
});

test('Battle selects metal, other encounters select folk, and switching ignores stale decodes',async()=>{
  const {createEncounterMusic,encounterMusicTrack}=await import('../games/sailing/audio.mjs');
  const folk=encounterMusicTrack('chase'),metal=encounterMusicTrack('battle');
  assert.equal(folk,'encounter-music.mp3');assert.equal(metal,'battle-music.mp3');
  assert.equal(encounterMusicTrack('minefield'),folk);assert.equal(encounterMusicTrack(),folk);
  const resolve=new Map(),loads=[],starts=[],stops=[];
  const player=createEncounterMusic((_ctx,key)=>{loads.push(key);return new Promise(r=>resolve.set(key,r));});
  const ctx={state:'running',createBufferSource(){return {connect(){},disconnect(){},start(){assert.equal(this.loop,true);starts.push(this.buffer);},stop(){stops.push(this.buffer);}};}};
  const flush=()=>new Promise(r=>setImmediate(r)),output={};
  player.set(true,ctx,output,folk);await flush();
  player.set(true,ctx,output,metal);await flush();
  resolve.get(folk)(folk);await flush();assert.deepEqual(starts,[]);
  resolve.get(metal)(metal);await flush();assert.deepEqual(starts,[metal]);
  player.set(true,ctx,output,metal);assert.deepEqual(starts,[metal]);
  player.set(true,ctx,output,folk);assert.deepEqual(stops,[metal]);assert.deepEqual(starts,[metal,folk]);
  player.set(false,ctx,output);assert.deepEqual(stops,[metal,folk]);
  player.set(true,ctx,output,metal);assert.deepEqual(starts,[metal,folk,metal]);
  assert.deepEqual(loads,[folk,metal]);
});

test('a failed music asset does not prevent another track from playing',async()=>{
  const {createEncounterMusic}=await import('../games/sailing/audio.mjs');
  const loads=[],starts=[];
  const player=createEncounterMusic(async(_ctx,key)=>{loads.push(key);if(key==='battle-music.mp3')throw Error('unavailable');return key;});
  const ctx={state:'running',createBufferSource(){return {connect(){},disconnect(){},start(){starts.push(this.buffer);},stop(){}};}};
  const flush=()=>new Promise(r=>setImmediate(r)),output={};
  player.set(true,ctx,output,'battle-music.mp3');await flush();
  player.set(true,ctx,output,'battle-music.mp3');await flush();
  player.set(true,ctx,output,'encounter-music.mp3');await flush();
  assert.deepEqual(loads,['battle-music.mp3','encounter-music.mp3']);
  assert.deepEqual(starts,['encounter-music.mp3']);
});

test('lobby disco is display/solo only, stops for countdown, and resumes if readiness is canceled',async()=>{
  const {soundtrackForState,createEncounterMusic}=await import('../games/sailing/audio.mjs');
  const disco='disco-music.mp3',metal='battle-music.mp3',folk='encounter-music.mp3';
  for(const encounter of ['chase','minefield','battle']){
    assert.equal(soundtrackForState(true,'lobby',encounter),disco);
    assert.equal(soundtrackForState(false,'lobby',encounter),null);
    assert.equal(soundtrackForState(false,'playing',encounter),null);
    assert.equal(soundtrackForState(true,'playing',encounter),encounter==='battle'?metal:folk);
  }
  for(const phase of ['countdown','next','paused','sinking','celebrating','triumph','debrief','upgrading','won','failed','victory'])
    assert.equal(soundtrackForState(true,phase,'battle'),null);
  const starts=[],stops=[],loads=[];
  let resolveDisco;
  const player=createEncounterMusic(async(_ctx,key)=>{loads.push(key);return key===disco?new Promise(r=>resolveDisco=r):key;});
  const ctx={state:'running',createBufferSource(){return {connect(){},disconnect(){},start(){starts.push(this.buffer);},stop(){stops.push(this.buffer);}};}};
  const flush=()=>new Promise(r=>setImmediate(r)),output={};
  const update=phase=>{const track=soundtrackForState(true,phase,'battle');player.set(!!track,ctx,output,track??undefined);};
  update('lobby');await flush();
  update('countdown');resolveDisco(disco);await flush();assert.deepEqual(starts,[]);
  update('lobby');assert.deepEqual(starts,[disco]);
  update('countdown');assert.deepEqual(stops,[disco]);
  update('playing');await flush();assert.deepEqual(starts,[disco,metal]);
  update('paused');assert.deepEqual(stops,[disco,metal]);
  assert.deepEqual(loads,[disco,metal]);
});
