// Exercise the actual entry module and real solo room transport with a minimal
// DOM fixture derived from the shipped HTML, without WebGL or browser packages.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../games/sailing/index.html',import.meta.url),'utf8');
function element(attrs=''){
  const attributes=new Map(),children=[];
  return {hidden:/\bhidden\b/.test(attrs),disabled:/\bdisabled\b/.test(attrs),dataset:{},style:{setProperty(){}},classList:{toggle(){}},children,
    addEventListener(){},setAttribute(k,v){attributes.set(k,String(v));},getAttribute(k){return attributes.get(k)??null;},
    append(...nodes){children.push(...nodes);},replaceChildren(...nodes){children.splice(0,children.length,...nodes);}};
}
async function boot(t,{hosted,fragment='',name}){
  const elements=new Map([...html.matchAll(/<[^>]+\bid="([^"]+)"[^>]*>/g)].map(m=>[m[1],element(m[0])]));
  const get=id=>elements.get(id)??null;
  const body=element();body.dataset.hosted=String(hosted);
  const requests=[],sockets=[];
  const previous=Object.fromEntries(['document','window','location','history','sessionStorage','localStorage','WebSocket','fetch','setInterval','clearInterval'].map(k=>[k,globalThis[k]]));
  const intervals=[];
  Object.assign(globalThis,{
    document:{body,documentElement:element(),getElementById:get,createElement:()=>element(),addEventListener(){}},
    window:{addEventListener(){}},
    location:{hash:fragment,protocol:'https:',host:'example.test',pathname:'/games/sailing/',search:''},
    history:{replaceState(_a,_b,hash){globalThis.location.hash=hash;}},
    sessionStorage:{getItem:()=>null,setItem(){},removeItem(){}},localStorage:{getItem:()=>null},
    WebSocket:class {static OPEN=1;constructor(url){this.url=url;this.readyState=1;sockets.push(this);}send(){}close(){}},
    fetch:async(url,options)=>{requests.push({url,body:JSON.parse(options.body)});return {ok:true,json:async()=>({key:'test-key',qr:'data:image/png;base64,example',url:'https://example.test/games/sailing/#join=room'})};},
    setInterval(fn){intervals.push(fn);return intervals.length;},clearInterval(){}
  });
  t.after(()=>{Object.assign(globalThis,previous);});
  await import('../games/sailing/app.mjs?startup='+name);
  return {get,requests,sockets,intervals};
}
test('shipped start page has no encounter selector and reports startup import errors',()=>{
  assert.doesNotMatch(html,/id="encounter-select"/);
  assert.match(html,/import\('\.\/app\.mjs'\)\.catch/);
  assert.match(html,/Sailing failed to load/);
  assert.match(html,/id="solo" disabled/);assert.match(html,/id="create" disabled/);
});
test('hosted start controls initialize and Host opens a default Chase room',async t=>{
  const {get,requests,sockets}=await boot(t,{hosted:true,name:'host'});
  assert.equal(get('solo').disabled,false);assert.equal(get('create').disabled,false);
  assert.equal(get('dev').hidden,true);
  await get('create').onclick();
  assert.deepEqual(requests,[{url:'/api/sailing/create',body:{}}]);
  assert.equal(sockets[0].url,'wss://example.test/api/sailing/socket');
  sockets[0].onmessage({data:JSON.stringify({type:'state',phase:'lobby',encounter:'chase',you:'display',players:[],bots:[],round:1,roundTotal:3})});
  assert.equal(get('lobby').hidden,false);assert.equal(get('invite').hidden,false);
  assert.match(get('lobby-encounter').textContent,/^Chase/);
});
test('hosted Single player opens the real local Chase lobby without using the API',async t=>{
  const {get,requests,sockets}=await boot(t,{hosted:true,name:'solo'});
  get('solo').onclick();
  assert.equal(get('lobby').hidden,false);assert.equal(get('player-lobby').hidden,false);assert.equal(get('role-choice').hidden,true);
  assert.match(get('lobby-encounter').textContent,/^Chase/);assert.equal(requests.length,0);assert.equal(sockets.length,0);
  assert.equal(globalThis.location.hash,'#solo');
});
test('static start supports solo, preserves the separate developer picker, and hides hosting',async t=>{
  const {get,requests}=await boot(t,{hosted:false,name:'static'});
  assert.equal(get('solo').disabled,false);assert.equal(get('create').hidden,true);
  assert.equal(get('dev').disabled,false);assert.equal(get('dev').hidden,false);
  get('dev').onclick();assert.equal(get('dev-picker').hidden,false);assert.ok(get('scenarios').children.length>5);
  get('dev-back').onclick();get('solo').onclick();assert.equal(get('lobby').hidden,false);
  assert.match(get('lobby-encounter').textContent,/^Chase/);assert.equal(requests.length,0);
});
test('legacy solo encounter fragment now opens standard Chase',async t=>{
  const {get}=await boot(t,{hosted:true,fragment:'#solo-battle',name:'legacy'});
  assert.equal(get('lobby').hidden,false);assert.match(get('lobby-encounter').textContent,/^Chase/);
  assert.equal(globalThis.location.hash,'#solo');
});

test('gunner developer draft renders the actual current build alongside active upgrade choices',async t=>{
  const {get,intervals}=await boot(t,{hosted:false,fragment:'#dev-upgrades-gunner',name:'draft-build'});
  // Wait for the optional preview import (unavailable in this DOM-only fixture).
  await import('../games/sailing/view.mjs').catch(()=>{});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(get('upgrade-panel').hidden,false);
  assert.equal(get('upgrade-personal').hidden,false);
  assert.equal(get('upgrade-weapon-name').textContent,'Mortar');
  assert.equal(get('upgrade-hull').children.length,9);
  assert.equal(get('upgrade-weapon-stats').children.length,5);
  assert.equal(get('upgrade-choices').children.length,3);
  assert.equal(get('upgrade-crew').children.length,5);
  assert.equal(get('upgrade-personal-perks').children[0].textContent,'No upgrades yet');
  const first=get('upgrade-choices').children[0],name=first.children[0].textContent;
  first.onclick();
  // The local transport broadcasts every other tick.
  intervals.at(-1)();intervals.at(-1)();
  assert.equal(get('upgrade-personal-perks').children[0].textContent,name);
  assert.match(get('upgrade-status').textContent,/2 roll/);
  assert.equal(get('upgrade-choices').children.length,3);
  assert.equal(get('upgrade-ship-preview').hidden,true);
});
