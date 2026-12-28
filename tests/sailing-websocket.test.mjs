import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import {readFile,readdir} from 'node:fs/promises';
import test from 'node:test';
import WebSocket from 'ws';
const wait=(ws,predicate,timeout=8000)=>new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{ws.off('message',on);reject(Error('Timed out waiting for state'))},timeout);
  function on(data){const value=JSON.parse(String(data));if(predicate(value)){clearTimeout(timer);ws.off('message',on);resolve(value);}}
  ws.on('message',on);
});
test('Sailing hosted entry, actual sockets, live aiming and helm pause/reconnect', {timeout:15000},async t=>{
  const service=spawn(process.execPath,['multiplayer/server.mjs'],{cwd:new URL('../',import.meta.url),env:{...process.env,HOST:'127.0.0.1',PORT:'0',SLAMCRAFT_ORIGIN:''}});
  t.after(()=>service.kill());
  const [line]=await once(service.stdout,'data'),origin='http://127.0.0.1:'+String(line).match(/listening on (\d+)/)[1];
  async function api(action,data){const r=await fetch(origin+'/api/sailing/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});assert.equal(r.status,200);return r.json();}
  const get=path=>fetch(origin+path);
  assert.match(await (await get('/')).text(),/games\/sailing\//);
  assert.match(await (await get('/games/sailing/')).text(),/data-hosted="true"/);
  // Both the Node server and the production HTTPS reverse proxy must serve
  // the full browser graph. The local server alone does not exercise Caddy.
  const caddy=await readFile(new URL('../deploy/Caddyfile.ip',import.meta.url),'utf8');
  const proxyPaths=new Set(caddy.match(/^\s*@game path (.+)$/m)[1].split(/\s+/));
  for(const name of await readdir(new URL('../games/sailing/',import.meta.url))){
    if(name.endsWith('.mjs'))assert.ok(proxyPaths.has('/games/sailing/'+name),'Caddy missing '+name);
  }
  const seen=new Set();
  async function checkModule(path){
    if(seen.has(path))return;
    seen.add(path);
    assert.ok(proxyPaths.has(path),'Caddy missing ' + path);
    const response=await get(path);
    assert.equal(response.status,200,path);
    assert.equal(response.headers.get('content-type'),'text/javascript',path);
    const source=await response.text();
    for(const match of source.matchAll(/(?:from\s*|import\s*\(\s*)['"](\.\/[^'"]+\.mjs)['"]/g)){
      await checkModule(new URL(match[1],origin+path).pathname);
    }
  }
  await checkModule('/games/sailing/app.mjs');
  assert.ok(seen.has('/games/sailing/view.mjs'));
  assert.ok(seen.has('/games/sailing/model.mjs'));
  assert.equal((await fetch(origin+'/api/sailing/dev-gunner',{method:'POST'})).status,404);
  assert.equal((await get('/games/sailing/vendor/three.module.js')).status,200);
  for(const name of ['encounter','battle','disco']){const music=await get('/games/sailing/'+name+'-music.mp3');assert.equal(music.status,200);assert.equal(music.headers.get('content-type'),'audio/mpeg');const size=(await music.arrayBuffer()).byteLength;assert.ok(size>0&&size<100000);}
  assert.equal((await get('/games/sailing/secret.mjs')).status,404);
  assert.equal((await get('/node_modules/three/package.json')).status,404);
  async function connect(player){const ws=new WebSocket(origin.replace('http:','ws:')+'/api/sailing/socket',{origin});t.after(()=>ws.terminate());await once(ws,'open');
    const auth=wait(ws,m=>m.type==='authenticated');ws.send(JSON.stringify({type:'auth',key:player.key}));await auth;return ws;}
  const room=await api('create',{}),helm=await api('join',{invite:room.invite,name:'Helm'}),gun=await api('join',{invite:room.invite,name:'Gunner'});
  const h=await connect(helm),g=await connect(gun),d=await connect(room);
  const battle=await api('create',{encounter:'battle'}),battleHelm=await api('join',{invite:battle.invite,name:'Battle helm'});
  const bh=await connect(battleHelm),bd=await connect(battle);
  const battlePlaying=wait(bd,m=>m.phase==='playing');
  bh.send(JSON.stringify({type:'ready',ready:true}));
  const send=(ws,type,data)=>ws.send(JSON.stringify({type,...data}));
  const countdown=wait(d,m=>m.phase==='countdown');send(h,'ready',{ready:true});send(g,'ready',{ready:true});const preview=await countdown;assert.ok(preview.ship&&preview.bounds);assert.equal(preview.elapsed,0);
  const playing=await wait(d,m=>m.phase==='playing');assert.equal(playing.ship.speed,0);assert.equal(playing.encounter,'chase');assert.equal(playing.pursuit.count,2);assert.ok(playing.pursuit.remaining>17.8&&playing.pursuit.remaining<=18);
  const bossStart=await battlePlaying;assert.equal(bossStart.encounter,'battle');assert.equal(bossStart.objective,'defeat-boss');
  assert.equal(bossStart.goal,null);assert.equal(bossStart.pursuit,null);assert.deepEqual(bossStart.enemies.map(e=>[e.type,e.hp]),[['boss',1200]]);
  assert.equal(playing.weapon,undefined);
  const gunReady=await wait(g,m=>m.phase==='playing'&&m.weapon?.remaining===0);assert.equal(gunReady.weapon.name,'Mortar');assert.equal(gunReady.weapon.damage,36);
  assert.ok(playing.mines.some(m=>m.id===0));assert.deepEqual(playing.explosions,[]);
  assert.equal(playing.ship.sight,14);assert.ok(playing.reefs.every(r=>Math.hypot(r.x-playing.ship.x,r.z-playing.ship.z)<=14+r.r));
  const aiming=wait(d,m=>m.aims?.length===1&&m.ship.speed>0);
  send(h,'helm',{x:0,y:1});send(g,'aim',{angle:90,power:1});const active=await aiming;
  assert.equal(active.aims[0].angle,90);
  const fired=wait(d,m=>m.shots?.length===1&&m.aims.length===0);
  const reloading=wait(g,m=>m.weapon?.remaining>0);send(g,'fire',{angle:90,power:1});const firedState=await fired;assert.ok(firedState.sounds.some(e=>e.kind==='cannon'));assert.ok((await reloading).weapon.remaining>3.3);
  const pause=wait(d,m=>m.phase==='paused');h.close();const frozen=await pause;
  const still=await wait(d,m=>m.phase==='paused');assert.equal(still.elapsed,frozen.elapsed);assert.deepEqual(still.pursuit,frozen.pursuit);
  const hd=await connect(helm);const resumed=await wait(d,m=>m.phase==='playing');assert.ok(resumed.elapsed>=frozen.elapsed&&resumed.elapsed-frozen.elapsed<=2/30+1e-8);assert.equal(resumed.players[0].color,frozen.players[0].color);
  hd.close();
});
