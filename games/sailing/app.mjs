import {isMortar} from './attributes.mjs';
import {roles,roleLabel,weaponRole} from './crew.mjs';
import {clamp} from './geometry.mjs';
import { createLocalSession, scenarios } from './local-session.mjs';
import { crewRecap, compassMarker, redemptionProgress, perkSummary, shipBuildStats, weaponBuildStats } from './presentation.mjs';
import { createCueTracker, createSoundPlayer, soundtrackForState } from './audio.mjs';
import { createHelmLever, directionStickPoint } from './helm-input.mjs';
const $=id=>document.getElementById(id);
const hosted=document.body.dataset.hosted==='true';
const fragment=location.hash.slice(1);
const invite=new URLSearchParams(fragment).get('join');
let localMode=null,localSession=null,localTimer=null;
const storageKey='sailing:'+ (invite||'display');
const saved=()=>{try{return JSON.parse(sessionStorage.getItem(storageKey)||'null')}catch{return null}};
let session=saved(),ws,state,view,viewLoading=false,retry=0,stopped=false,activePointer=null,activeMode=null;
const helmLever=createHelmLever(),torpedoLever=createHelmLever();
let activeTorpedoId=null,helmMode='direction';
let shipPreview,previewLoading=false,lastBuild='';
let lastDraft='',lastRound,lastLog='',redemptionFrame=0;
let aim={angle:0,power:0,dx:0,dy:0},lastRoster='',lastOptions='',lastCards='',errorTimer;
const show=(id,on)=>{$(id).hidden=!on;};
const juiceLabel=ship=>'The Juice is Loose! · ×'+ship.juiceStacks+' · '+(ship.juiceStacks>1?'Next expires: ':'')+Math.ceil(Math.max(0,ship.juiceRemaining-1e-8))+' s';
const cues=createCueTracker();
const sound=createSoundPlayer({onChange:({enabled,unlocked})=>{
  const b=$('sound-toggle');b.textContent=enabled?(unlocked?'Sound on':'Enable sound'):'Sound off';b.setAttribute('aria-pressed',String(enabled&&unlocked));
}});
$('sound-toggle').onclick=()=>{
  if($('sound-toggle').textContent==='Enable sound')void sound.unlock();else sound.toggle();
};
document.addEventListener('pointerdown',e=>{if(!invite&&e.target!==$('sound-toggle'))void sound.unlock();},{passive:true});
document.addEventListener('keydown',()=>{if(!invite)void sound.unlock();});
function error(message){$('error').textContent=message;show('error',true);clearTimeout(errorTimer);errorTimer=setTimeout(()=>show('error',false),6000);}
function send(type,data={}){if(localSession)localSession.send({type,...data});else if(ws?.readyState===WebSocket.OPEN)ws.send(JSON.stringify({type,...data}));}
async function api(action,data){const reply=await fetch('/api/sailing/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const result=await reply.json();if(!reply.ok)throw Error(result.error||'Unable to connect');return result;}
function remember(s){session=s;sessionStorage.setItem(storageKey,JSON.stringify(s));}
function reset(){release(false);stopped=true;clearTimeout(retry);ws?.close();sessionStorage.removeItem(storageKey);location.reload();}
function localMenu(){release(false);localSession?.close();clearInterval(localTimer);sessionStorage.removeItem(storageKey);history.replaceState(null,'',location.pathname+location.search);location.reload();}
function startLocal(mode){
  const scenario=scenarios.find(s=>s.id===mode);
  if(mode!=='solo'&&(!scenario||hosted))return;
  localMode=mode;document.body.dataset.local=mode;
  history.replaceState(null,'','#'+mode);
  show('start',false);show('dev-picker',false);show('local-actions',true);show('scenario-reset',!!scenario);
  $('connection').textContent='Local session · no server';
  $('encounter-title').textContent=scenario?.title??encounterName('chase');
  localSession=createLocalSession({mode,onState:s=>{state=s;render();},onError:error});
  let tick=0;localSession.tick(0);
  localTimer=setInterval(()=>localSession.tick(1/30,++tick%2===0),1000/30);
}
$('solo').onclick=()=>startLocal('solo');
$('dev').onclick=()=>{show('start',false);show('dev-picker',true);};
$('dev-back').onclick=()=>{show('dev-picker',false);show('start',true);};
$('local-menu').onclick=localMenu;
$('result-menu').onclick=localMenu;
$('scenario-reset').onclick=()=>{release(false);localSession?.close();clearInterval(localTimer);location.reload();};
for(const scenario of hosted?[]:scenarios){
  const button=document.createElement('button'),label=document.createElement('strong'),description=document.createElement('small');
  label.textContent=scenario.name;description.textContent=scenario.description;button.append(label,description);
  button.onclick=()=>startLocal(scenario.id);$('scenarios').append(button);
}
$('reset').onclick=reset;
function connect(){
  if(!session||stopped)return;
  $('connection').textContent='Connecting…';
  ws=new WebSocket((location.protocol==='https:'?'wss:':'ws:')+'//'+location.host+'/api/sailing/socket');
  const socket=ws;
  socket.onopen=()=>send('auth',{key:session.key});
  socket.onmessage=e=>{if(socket!==ws)return;let m;try{m=JSON.parse(e.data)}catch{return}
    if(m.type==='authenticated'){$('connection').textContent='Connected';show('reset',false);}
    if(m.type==='error')error(m.message);
    if(m.type==='state'){state=m;render();}
  };
  socket.onclose=e=>{if(socket!==ws||stopped)return;sound.setMusic(null);cues.reset();release(false);$('connection').textContent='Disconnected';if(e.code===1008){show('reset',true);error('Room expired or session unavailable. Return to the menu to reconnect.');return;}retry=setTimeout(connect,700);};
  socket.onerror=()=>{$('connection').textContent='Connection interrupted';};
}
function roster(s){
  const key=JSON.stringify([s.players,s.bots]);if(key===lastRoster)return;lastRoster=key;
  $('roster').replaceChildren(...roles.map(role=>{
    const player=s.players.find(p=>p.role===role),li=document.createElement('li'),name=document.createElement('span'),chip=document.createElement('span'),label=document.createElement('span'),status=document.createElement('span');
    name.className='crew-name';chip.className='chip';chip.style.background=player?.color||'#76959a';
    label.textContent=roleLabel(role)+' · '+(player?.name||(role==='helm'?'Required':'Bot'));
    status.className='status-text';status.textContent=player?(player.connected?(player.ready?'Ready':'Not ready'):'Disconnected'):(role==='helm'?'Open':'Automatic');
    name.append(chip,label);li.append(name,status);return li;
  }));
}
function cards(players){
  const key=JSON.stringify(players);if(key===lastCards)return;lastCards=key;
  $('crew-cards').replaceChildren(...players.map(p=>{
    const card=document.createElement('div'),name=document.createElement('strong'),role=document.createElement('small');
    card.className='crew-card';card.style.setProperty('--crew-color',p.color);name.textContent=p.name;
    role.textContent=roleLabel(p.role)+(p.connected?'':' · Disconnected');card.append(name,role);return card;
  }));
}
function health(element,ship){const pct=clamp(ship.hp/ship.maxHp*100,0,100);element.style.width=pct+'%';element.style.background=pct>65?'#78d791':pct>25?'#ffcc65':'#ed6667';element.setAttribute('aria-valuenow',String(Math.round(pct)));element.setAttribute('aria-valuetext',Math.ceil(ship.hp)+' of '+ship.maxHp+' hull HP');}
const encounterName=mode=>mode==='battle'?'Battle':mode==='minefield'?'Minefield':'Chase';
function renderLog(s){
  const victory=s.phase==='victory',failed=s.phase==='failed',report=s.report;
  $('log-panel').dataset.outcome=victory?'victory':failed?'failed':'success';
  $('log-kicker').textContent=victory?'Voyage complete':failed?'Voyage ended':'Captain’s log · Round '+report.round+(s.roundTotal?' of '+s.roundTotal:'');
  $('log-title').textContent=victory?'You win!':failed?'Ship lost':encounterName(report.encounter)+' complete';
  $('log-subtitle').textContent=victory?'Fair winds, crew!':failed?'The fish have a new home.':'A fine day to be mostly afloat.';
  show('log-advance',s.phase==='debrief');show('log-menu',s.phase!=='debrief');
  if(s.phase==='debrief'){
    const r=s.reward,started=performance.now(),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    $('log-gold-breakdown').textContent=(s.you==='display'?'Per crew member: ':'')+(r.carryIn?r.carryIn+' carried + ':'')+r.collectedGold+' gold collected + '+r.completionGold+' completion';
    $('log-countdown').textContent='Upgrades in '+Math.ceil(s.remaining/1000)+'…';
    cancelAnimationFrame(redemptionFrame);
    // Interpolate numbers between authority snapshots, but re-anchor on each snapshot and on reconnect.
    const draw=now=>{
      if(state!==s)return;
      const progress=redemptionProgress(r,reduced?1000:s.redemptionElapsed+Math.max(0,now-started));
      $('log-gold').textContent=progress.gold;
      $('log-gold-label').textContent=progress.done?'Gold carried forward':'Gold remaining';
      $('log-reward').textContent=progress.rolls;
      $('log-roll-label').textContent='Upgrade roll'+(progress.rolls===1?'':'s')+' redeemed';
      if(!progress.done)redemptionFrame=requestAnimationFrame(draw);
    };
    draw(started);
  }
  const rows=crewRecap(s),key=JSON.stringify([s.phase,rows]);if(key===lastLog)return;lastLog=key;
  $('log-stats').replaceChildren(...rows.map(({role,name,color,label,value})=>{
    const card=document.createElement('div'),person=document.createElement('small'),v=document.createElement('strong'),l=document.createElement('small');
    person.className='recap-person';person.textContent=roleLabel(role)+' · '+name;if(color)person.style.color=color;
    v.textContent=value;l.textContent=label;card.append(person,v,l);return card;
  }));
}
function statGrid(id,rows){
  $(id).replaceChildren(...rows.map(([label,value])=>{
    const row=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');
    dt.textContent=label;dd.textContent=value;row.append(dt,dd);return row;
  }));
}
function perkList(id,history){
  const perks=perkSummary(history);
  $(id).replaceChildren(...(perks.length?perks:['No upgrades yet']).map(name=>{
    const li=document.createElement('li');li.textContent=name;if(!perks.length)li.className='empty';return li;
  }));
}
function updateShipPreview(active){
  if(shipPreview){shipPreview.setActive(active);return;}
  if(!active||previewLoading)return;
  previewLoading=true;
  import('./view.mjs').then(m=>{
    if(state?.phase!=='upgrading'){previewLoading=false;return;}
    show('upgrade-ship-preview',true);
    shipPreview=m.createShipPreview($('upgrade-ship-preview'));
    shipPreview.setActive(true);
  }).catch(()=>show('upgrade-ship-preview',false)); // Decorative; never block choosing cards.
}
function renderBuild(s,me){
  const build=s.nextBuild;
  if(!build)return;
  const key=JSON.stringify([build,s.upgrades,me?.role]);
  if(key===lastBuild)return;
  lastBuild=key;
  statGrid('upgrade-hull',shipBuildStats(build.ship));
  perkList('upgrade-ship-perks',build.shipPerks);
  const personal=s.upgrades.find(u=>u.role===me?.role),weapon=build.weapons.find(w=>w.role===me?.role);
  show('upgrade-personal',!!personal);show('upgrade-weapon-name',!!weapon);show('upgrade-weapon-stats',!!weapon);
  if(personal)perkList('upgrade-personal-perks',personal.history);
  if(weapon){
    $('upgrade-weapon-name').textContent=weapon.name+(weapon.mineLayer?' · Mine Layer':'');
    statGrid('upgrade-weapon-stats',weaponBuildStats(weapon));
  }
  $('upgrade-crew').replaceChildren(...s.upgrades.map(u=>{
    const row=document.createElement('div'),heading=document.createElement('strong'),detail=document.createElement('small'),perks=document.createElement('span');
    const w=build.weapons.find(w=>w.role===u.role);
    heading.textContent=roleLabel(u.role)+(u.bot?' (bot)':'')+(u.role===me?.role?' · You':'')+' · '+u.remaining+' left';
    detail.textContent=w?w.name+(w.mineLayer?' · Mine Layer':'')+' · '+weaponBuildStats(w).slice(0,2).map(([label,value])=>label.toLowerCase()+' '+value).join(' · '):'Ship handling';
    perks.textContent=perkSummary(u.history).join(' · ')||'No upgrades yet';
    row.append(heading,detail,perks);return row;
  }));
}
function render(){
  const s=state,display=s.you==='display',local=!!localMode,shared=display||local,me=s.players.find(p=>p.id===s.you),lobby=s.phase==='lobby',finished=['won','failed','victory'].includes(s.phase);
  const sinking=s.phase==='sinking',success=['celebrating','triumph'].includes(s.phase),drafting=s.phase==='upgrading',intro=s.phase==='countdown'||s.phase==='next',logging=!!s.report&&(s.phase==='debrief'||finished),intermission=drafting||logging;
  const hasWorld=shared&&!lobby&&!intermission&&!!s.ship,go=s.phase==='playing'&&s.goRemaining>0;
  show('sound-toggle',shared);sound.setMusic(soundtrackForState(shared,s.phase,s.encounter));if(shared)for(const cue of cues.update(s))sound.play(cue);
  show('start',false);show('lobby',lobby);show('display',hasWorld);show('controller',!display&&!lobby&&!finished&&!intermission&&!sinking&&!success&&!intro);
  show('sinking-phone',sinking&&!display);show('sinking-banner',sinking&&shared);show('success-phone',success&&!display);
  show('result',!logging&&(finished||(s.phase==='paused'&&shared)));show('upgrade-panel',drafting);updateShipPreview(drafting);show('intro-panel',intro&&!display);show('log-panel',logging);
  document.body.classList.toggle('local-playing',local&&hasWorld);
  show('world-intro',hasWorld&&(intro||go));show('world-success',hasWorld&&success);
  if((intermission||intro||sinking||success)&&(activePointer!==null||helmLever.command()||torpedoLever.command()))release(false);
  if(intro||go){
    const next=s.phase==='next',mode=s.encounter;
    const round='Round '+(s.round??1)+(s.roundTotal?' of '+s.roundTotal:'');
    const objective=mode==='battle'?'Defeat the boss, then sail to its wreck.':mode==='minefield'?'Shoot through the mine strings or sail around them. Reach the destination alive.':'Navigate the hazards and reach the destination alive.';
    const waiting=next&&!s.players.some(p=>p.role==='helm'&&p.connected),number=go?'GO!':waiting?'Waiting…':Math.max(1,Math.ceil(s.remaining/1000));
    for(const [id,value] of [['intro-round',round],['intro-title',encounterName(mode)],['intro-objective',objective],['intro-countdown',number],['world-round',round],['world-title',encounterName(mode)],['world-objective',objective],['world-countdown',number]]){
      if($(id).textContent!==String(value)){$(id).textContent=value;if(id==='world-countdown'&&!matchMedia('(prefers-reduced-motion: reduce)').matches)$(id).animate?.([{opacity:.45,transform:'scale(1.14)'},{opacity:1,transform:'scale(1)'}],{duration:220});}
    }
    $('world-intro').classList.toggle('go',go);$('intro-caption').textContent=waiting?'Waiting for the helmsperson':'Prepare to set sail';
    show('intro-cancel',intro&&!next&&!!me);
    if(intro&&!shared)return;
  }
  if(success){const title=s.phase==='triumph'?'Voyage complete!':encounterName(s.encounter)+' complete!';$('world-success').textContent=title;$('success-phone-title').textContent=title;}
  if(logging){renderLog(s);return;}
  if(drafting){
    if(activePointer!==null||helmLever.command()||torpedoLever.command())release(false);
    $('upgrade-title').textContent='Upgrade your ship';
    $('upgrade-last-report').textContent=s.report?'Round '+s.report.round+' complete':'';
    $('upgrade-reward').textContent=s.reward.spent+' gold redeemed · '+s.reward.total+' upgrade roll'+(s.reward.total===1?'':'s');
    $('upgrade-gold').textContent='Gold carried forward: '+(s.gold??0);
    $('upgrade-status').textContent=s.draft?.remaining?'Choose one · '+s.draft.remaining+' roll(s) left':'Waiting for crew';
    const key=JSON.stringify([s.phase,s.draft]);
    if(key!==lastDraft){
      lastDraft=key;
      $('upgrade-choices').replaceChildren(...(s.draft?.options??[]).map(c=>{
        const b=document.createElement('button'),title=document.createElement('strong'),desc=document.createElement('small');title.textContent=c.name;desc.textContent=c.description;b.append(title,desc);b.onclick=()=>{send('upgrade',{cardId:c.id,rollId:s.draft.rollId});for(const choice of $('upgrade-choices').children)choice.disabled=true;};return b;
      }));
    }
    renderBuild(s,me);
    return;
  }
  if(s.round!==lastRound){lastRound=s.round;release(false);lastDraft='';lastBuild='';}

  if(lobby){
    roster(s);$('lobby-encounter').textContent=encounterName(s.encounter)+(s.encounter==='battle'?' · Defeat the boss':' · Reach the destination');show('invite',display);show('player-lobby',!display);show('role-choice',!local);
    $('lobby-status').textContent=local?'You steer; the other seats are bots. Ready when you are.':'Choose roles. All human players must be ready.';
    if(display){if($('qr').getAttribute('src')!==session.qr)$('qr').src=session.qr;$('link').value=session.url;}
    else if(me){
      const key=JSON.stringify([me.role,s.players.map(p=>p.role)]);
      if(key!==lastOptions){lastOptions=key;$('role').replaceChildren(...roles.map(role=>{const o=document.createElement('option');o.value=role;o.textContent=roleLabel(role);o.disabled=s.players.some(p=>p.id!==me.id&&p.role===role);return o;}));$('role').value=me.role;}
      $('ready').textContent=me.ready?'Not ready':'Ready';$('ready').setAttribute('aria-pressed',String(me.ready));
    }
    return;
  }
  if(!s.ship)return;
  if(shared){
    show('pursuit-warning',!!s.pursuit&&!finished&&!sinking&&!intro&&!success);$('display').classList.toggle('pursuit-active',!!s.pursuit&&!finished&&!sinking&&!intro&&!success);
    if(s.pursuit)$('pursuit-countdown').textContent=Math.ceil(Math.max(0,s.pursuit.remaining-1e-8));
    $('display').classList.toggle('sinking-active',sinking||intro||success);
    show('crew-cards',!local&&!sinking&&!intro&&!success);if(!local&&!sinking&&!intro&&!success)cards(s.players);
    health($('hp'),s.ship);$('health-number').textContent=Math.ceil(s.ship.hp)+' / '+s.ship.maxHp;
    if(!local||s.round)$('encounter-title').textContent=encounterName(s.encounter)+(s.round?' · Round '+s.round:'');
    show('hull-armor',s.hullArmor>0);$('hull-armor').textContent='Armor: '+s.hullArmor;
    show('hull-regeneration',s.hullRegeneration>0);$('hull-regeneration').textContent='Regeneration: '+s.hullRegeneration+' HP/s';
    show('juice-display',s.ship.juiceRemaining>0);$('juice-display').textContent=juiceLabel(s.ship);
    $('gold-count').textContent='Gold per crew member: '+(s.gold??0);
    show('treasure-count',s.pickupTotal>0);$('treasure-count').textContent='Treasure: '+s.collected+' / '+s.pickupTotal;
    show('treasure-markers',!!s.treasures?.length);$('treasure-markers').textContent=(s.treasures??[]).map(t=>{const {arrow,distance}=compassMarker(s.ship,t);return '◆ '+arrow+' '+distance+' m';}).join(' · ');
    show('goal',!!s.goal||s.objective==='defeat-boss');
    if(s.objective==='defeat-boss')$('goal').textContent='Defeat the boss';
    if(s.goal){const {arrow,distance}=compassMarker(s.ship,s.goal);
      $('goal').textContent='Destination '+arrow+' · '+distance+' m';}
    $('elapsed').textContent=Math.floor(s.elapsed/60)+':'+String(Math.floor(s.elapsed%60)).padStart(2,'0');
    if(!view&&!viewLoading){viewLoading=true;import('./view.mjs').then(m=>{view=m.createView($('world'));view.update(state);}).catch(e=>{error('3D display unavailable: '+e.message);});}
    view?.update(s);
  }
  if(me){
    document.documentElement.style.setProperty('--player',me.color);
    $('controller-role').textContent=roleLabel(me.role);
    show('helm-speed',me.role==='helm');if(me.role==='helm')$('helm-speed').textContent=(s.ship.speed*3600/1852).toFixed(1)+' knots';
    show('juice-helm',me.role==='helm'&&s.ship.juiceRemaining>0);$('juice-helm').textContent=juiceLabel(s.ship);
    show('helm-mode',me.role==='helm');show('helm',me.role==='helm');if(me.role==='helm')$('helm-ship').style.transform='translate(-50%,-50%) rotate('+s.ship.heading+'deg)';show('helm-hint',me.role==='helm');show('gunner',weaponRole(me.role));
    if(s.weapon){
      const w=s.weapon,kind=w.type??'mortar',guided=w.torpedo??w.guided,ready=w.remaining===0&&!w.active,pct=w.reload>0?clamp(1-w.remaining/w.reload,0,1)*100:100;
      $('weapon-name').textContent=w.name+(w.salvoCount===3?' · Triple salvo':'');
      const harpoon=kind.startsWith('harpoon'),laser=kind==='laser',mineLayer=!!w.mineLayer,charging=laser&&activeMode==='gunner'&&aim.power>.02&&ready,charge=Math.round((w.charge??0)*100);
      $('weapon-ready').textContent=w.retrieving?'Reeling in':charging?'Charge '+charge+'%':guided||w.active?'In flight':kind==='rapid'?(activeMode==='gunner'&&aim.power?'Firing':'Hold to fire'):ready?'Ready':(Math.ceil(w.remaining*10)/10).toFixed(1)+' s';
      $('weapon-meter').setAttribute('aria-valuenow',String(Math.round(pct)));
      $('weapon-meter').setAttribute('aria-valuetext',w.retrieving?'Reeling in':w.active?'In flight':ready?'Ready':(Math.ceil(w.remaining*10)/10).toFixed(1)+' seconds remaining');
      $('weapon-fill').style.width=pct+'%';$('weapon-fill').style.background=ready?'#78d791':'#ffcc65';
      $('weapon-damage').textContent=(w.salvoCount===3?'3 × ':'')+Number(w.damage.toFixed(1));
      $('weapon-speed').textContent=laser?'Instant':(w.minSpeed===w.maxSpeed?w.maxSpeed:w.minSpeed+'–'+w.maxSpeed)+' m/s';
      show('weapon-meter',kind!=='rapid');show('weapon-extra',kind!=='cannon');
      $('weapon-extra').textContent=harpoon?w.range+' m range':laser?w.range+' m · '+w.chargeTime+' s charge':kind==='rapid'?(1/w.reload).toFixed(1)+'/s':mineLayer?'Trigger '+Number(w.triggerRadius.toFixed(2))+' m · Blast '+Number(w.blastRadius.toFixed(2))+' m · Friendly fire':w.blastRadius?'Splash '+w.blastRadius+' m':'';
      show('aim-area',kind!=='torpedo'&&!guided&&!w.active);show('aim-hint',kind!=='torpedo'&&!guided&&!w.active);
      show('torpedo-panel',!!guided);show('torpedo-launch-panel',kind==='torpedo'&&!guided);
      $('torpedo-launch').disabled=!ready||!!guided||s.phase!=='playing';
      show('aim-cooldown-x',isMortar(kind)&&!ready);show('power',laser||kind==='cannon'||isMortar(kind));if(laser)$('power').textContent=charge+'% charge';$('pull').style.display=kind==='rapid'?'none':'';
      $('aim-hint').textContent=harpoon?'Pull back to aim, then release.':laser?'Pull back to aim; hold to charge, release to fire.':kind==='rapid'?'Point outward and hold to fire.':kind==='torpedo'?'Launch, then steer your torpedo.':mineLayer?'Pull back to deploy a mine. Your ship can trigger it too.':isMortar(kind)?'Pull back to choose landing range, then release.':'Pull back from the centre, then release to fire.';
      $('aim-pad').setAttribute('aria-label',$('aim-hint').textContent+(isMortar(kind)&&!ready?' Weapon reloading.':''));
      if(guided){
        const markII=kind==='harpoon-ii';
        for(const [id,label] of [['guided-top',markII?'NORTH':'ACCELERATE'],['guided-bottom',markII?'SOUTH':'BRAKE'],['guided-left',markII?'WEST':'TURN LEFT'],['guided-right',markII?'EAST':'TURN RIGHT'],['guided-hint',markII?'Drag toward a heading · release to hold':'Release to hold · center to brake']])$(id).textContent=label;
        $('torpedo-steer').setAttribute('aria-label',kind==='harpoon-ii'?'Harpoon steering: drag towards desired heading':'Torpedo steering: release to hold the setting');
        $('torpedo-info').textContent=guided.speed.toFixed(1)+' m/s · '+Math.ceil(guided.remaining)+' s remaining';
        if(activeTorpedoId!==guided.id){
          if(activeMode==='gunner'){activePointer=null;activeMode=null;}
          activeTorpedoId=guided.id;
          paintTorpedo(torpedoLever.set(guided.input.x,guided.input.y));
        }
      }else if(activeTorpedoId!==null){
        if(activeMode==='torpedo'){activePointer=null;activeMode=null;}
        paintTorpedo(torpedoLever.cancel());activeTorpedoId=null;
      }
    }
    $('ship-outline').setAttribute('transform','translate(150 150) rotate('+s.ship.heading+')');

    $('controller-status').textContent=s.phase==='paused'?'Paused — waiting for helmsperson.':go?'GO!':'';
  }
  if(finished||s.phase==='paused'){
    $('result-title').textContent=s.phase==='won'?'Destination reached':s.phase==='failed'?'Ship lost':'Paused';
    $('result-copy').textContent=s.phase==='paused'?'Waiting for the helmsperson to reconnect.':s.phase==='won'?encounterName(s.encounter)+' completed.':'The crew ship has sunk.';
    $('result').querySelector('a').hidden=s.phase==='paused'||local;show('result-menu',local&&finished);
  }
  if(s.phase!=='playing'&&(activePointer!==null||helmLever.command()||torpedoLever.command()))release(false);
}
$('create').onclick=async()=>{try{$('create').disabled=true;remember(await api('create',{}));connect();}catch(e){error(e.message);$('create').disabled=false;}};
$('join-form').onsubmit=async e=>{e.preventDefault();const button=e.currentTarget.querySelector('button');button.disabled=true;try{remember(await api('join',{invite,name:$('name').value}));connect();}catch(ex){error(ex.message);button.disabled=false;}};
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText($('link').value);$('copy').textContent='Copied';}catch{$('link').select();error('Select and copy the invite link.');}};
$('role').onchange=()=>send('role',{role:$('role').value});
$('torpedo-launch').onclick=()=>{if(state?.phase==='playing'&&state.weapon?.type==='torpedo'&&!state.weapon.torpedo&&state.weapon.remaining===0){$('torpedo-launch').disabled=true;send('launch');}};
$('intro-cancel').onclick=()=>send('ready',{ready:false});
$('log-menu').onclick=()=>localMode?localMenu():reset();
$('ready').onclick=()=>{const me=state?.players.find(p=>p.id===state.you);if(me)send('ready',{ready:!me.ready});};

function sendHelm(value){send(helmMode==='direction'?'helm-direction':'helm',value);}
function updateHelm(e){
  const r=$('helm').getBoundingClientRect();
  const v=helmMode==='direction'?directionStickPoint(e.clientX,e.clientY,r):{x:(e.clientX-r.left-r.width/2)/(r.width*.45),y:(r.top+r.height/2-e.clientY)/(r.height*.45)};
  paintHelm(helmLever.set(v.x,v.y));
}
function paintHelm(value){
  const r=$('helm').getBoundingClientRect(),radius=Math.min(r.width,r.height)*.45;
  const xScale=helmMode==='direction'&&r.width>0?100*radius/r.width:45,yScale=helmMode==='direction'&&r.height>0?100*radius/r.height:45;
  $('helm-dot').style.left=(50+value.x*xScale)+'%';$('helm-dot').style.top=(50-value.y*yScale)+'%';
  const magnitude=Math.hypot(value.x,value.y);
  $('helm-vector').style.width=(xScale*magnitude)+'%';$('helm-vector').style.transform='rotate('+Math.atan2(-value.y,value.x)*180/Math.PI+'deg)';
  $('helm').classList.toggle('helm-centered',magnitude<=.06);
}
function setHelmMode(mode){
  if(mode===helmMode)return;
  release(false);helmMode=mode;
  const directional=mode==='direction';$('helm').dataset.mode=mode;
  $('helm-direction-mode').setAttribute('aria-pressed',String(directional));$('helm-legacy-mode').setAttribute('aria-pressed',String(!directional));
  for(const [id,label] of [['helm-top',directional?'N':'ACCELERATE'],['helm-bottom',directional?'S':'BRAKE'],['helm-left',directional?'W':'TURN LEFT'],['helm-right',directional?'E':'TURN RIGHT']])$(id).textContent=label;
  $('helm').setAttribute('aria-label',directional?'Directional helm: drag toward a compass heading; farther accelerates, center brakes, release holds':'Turn and throttle helm: release holds; down brakes');
  $('helm-hint').textContent=directional?'Drag toward a heading · farther accelerates · release to hold':'Release to hold · center to brake';
  const value=helmLever.cancel();paintHelm(value);sendHelm(value);
}
$('helm-direction-mode').onclick=()=>setHelmMode('direction');
$('helm-legacy-mode').onclick=()=>setHelmMode('legacy');
function paintTorpedo(value){
  $('torpedo-dot').style.left=(50+value.x*45)+'%';$('torpedo-dot').style.top=(50-value.y*45)+'%';
}
function updateTorpedo(e){
  const r=$('torpedo-steer').getBoundingClientRect();
  paintTorpedo(torpedoLever.set((e.clientX-r.left-r.width/2)/(r.width*.45),(r.top+r.height/2-e.clientY)/(r.height*.45)));
}
function aimCoords(e){const svg=$('aim-pad');const pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;return pt.matrixTransform(svg.getScreenCTM().inverse());}
function updateAim(e){
  const p=aimCoords(e),dx=p.x-150,dy=p.y-150,len=Math.hypot(dx,dy),ratio=len?Math.min(1,120/len):0;
  const rapid=state?.weapon?.type==='rapid';
  aim={angle:(Math.atan2(rapid?dx:-dx,rapid?-dy:dy)*180/Math.PI+360)%360,power:rapid?(len>=20?1:0):Math.min(1,len/120),dx:dx*ratio,dy:dy*ratio};
  const angle=Number.isFinite(aim.angle)?aim.angle:0;$('angle').textContent=Math.round(angle)%360+'°';if(state?.weapon?.type!=='laser')$('power').textContent=Math.round(aim.power*100)+'% power';
  $('aim-dot').setAttribute('cx',150+aim.dx);$('aim-dot').setAttribute('cy',150+aim.dy);
  $('pull').setAttribute('x2',150+aim.dx);$('pull').setAttribute('y2',150+aim.dy);
  $('aim-line').setAttribute('x2',150+(rapid?1:-1)*aim.dx);$('aim-line').setAttribute('y2',150+(rapid?1:-1)*aim.dy);
}
function release(fire){
  const mode=activeMode;activePointer=null;activeMode=null;
  if(mode==='helm'&&fire){const value=helmLever.release();paintHelm(value);sendHelm(value);}
  else if(!fire&&(mode==='helm'||helmLever.command())){const value=helmLever.cancel();paintHelm(value);sendHelm(value);}
  if(mode==='torpedo'&&fire&&activeTorpedoId!==null){const value=torpedoLever.release();paintTorpedo(value);send('torpedo',value);}
  else if(!fire&&(mode==='torpedo'||torpedoLever.command())){paintTorpedo(torpedoLever.cancel());send('cancel');}
  if(mode==='gunner'){if(fire&&aim.power>.02&&state?.weapon?.type!=='rapid'&&activeTorpedoId===null)send('fire',{angle:aim.angle,power:aim.power});else send('cancel');aim={angle:0,power:0,dx:0,dy:0};
    $('power').textContent=state?.weapon?.type==='laser'?'0% charge':'0% power';for(const [id,axes] of [['aim-dot',['cx','cy']],['pull',['x2','y2']],['aim-line',['x2','y2']]])for(const axis of axes)$(id).setAttribute(axis,'150');
  }
}
function bindPointer(el,mode,update){
  el.addEventListener('pointerdown',e=>{if(state?.phase!=='playing'||activePointer!==null)return;if(mode==='gunner'){if(state?.weapon?.active)return;const p=aimCoords(e);if(Math.hypot(p.x-150,p.y-150)>(state?.weapon?.type==='rapid'?145:43))return;}
    e.preventDefault();activePointer=e.pointerId;activeMode=mode;el.setPointerCapture(e.pointerId);update(e);renew();
  });
  el.addEventListener('pointermove',e=>{if(e.pointerId===activePointer)update(e)});
  el.addEventListener('pointerup',e=>{if(e.pointerId===activePointer){update(e);release(true)}});
  for(const type of ['pointercancel','lostpointercapture'])el.addEventListener(type,e=>{if(e.pointerId===activePointer)release(false)});
}
function renew(){
  if(state?.phase!=='playing'||document.hidden)return;
  const command=helmLever.command(),torpedo=torpedoLever.command();
  if(command)sendHelm(command);
  else if(torpedo&&activeTorpedoId!==null)send('torpedo',torpedo);
  else if(activeMode==='gunner'){
    if(state?.weapon?.type==='rapid'){if(aim.power)send('hold',{angle:aim.angle});else send('cancel');}
    else send('aim',{angle:aim.angle,power:aim.power});
  }
}
bindPointer($('helm'),'helm',updateHelm);bindPointer($('torpedo-steer'),'torpedo',updateTorpedo);bindPointer($('aim-pad'),'gunner',updateAim);
setInterval(renew,1000/15);window.addEventListener('blur',()=>release(false));document.addEventListener('visibilitychange',()=>{if(document.hidden)release(false)});window.addEventListener('pagehide',()=>{sound.setMusic(null);release(false);});
if(['solo','solo-battle','solo-minefield'].includes(fragment))startLocal('solo');
else if(!hosted&&scenarios.some(s=>s.id===fragment))startLocal(fragment);
else if(hosted&&session)connect();
else if(hosted&&invite){$('connection').textContent='Join crew';show('mode-options',false);show('join-form',true);}
else {
  $('connection').textContent='';$('solo').disabled=false;
  if(hosted)$('create').disabled=false;
  else {show('static-notice',true);show('create',false);show('dev',true);$('dev').disabled=false;}
}
