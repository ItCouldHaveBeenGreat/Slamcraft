import {roles,weaponRole} from './crew.mjs';
import {weaponType,laserCharge} from './crew-controls.mjs';
import {weaponProfile,isHarpoon,isMortar} from './attributes.mjs';
import {shotParameters,mortarSalvo} from './ballistics.mjs';
import {sharedHull,buildSummary} from './upgrades.mjs';

// Convert private simulation state to the role-specific wire representation.
// Strip private shot controls and room keys; filter world objects by sight.
export function snapshot(room, member, now, {progression,sinkingMs,celebrationMs,victoryMs,debriefMs}) {
  const g=room.game;
  const players=room.players.map(({id,name,color,role,ready,link})=>({id,name,color,role,ready,connected:!!link}));
  const state={type:'state',phase:room.phase,encounter:room.encounter,players,you:member.id,remaining:Math.max(0,room.deadline-now),
    encounterSerial:room.encounterSerial,bots:roles.filter(role=>!players.some(p=>p.role===role)&&role!=='helm')};
  if(room.phase==='sinking')state.sinking={duration:sinkingMs,elapsed:Math.max(0,sinkingMs-state.remaining)};
  if(member===room.display) state.invite=room.invite;
  if(progression){state.round=room.round;state.roundTotal=room.itinerary.length;}
  if(room.phase==='next')state.nextEncounter=room.encounter;
  if(room.phase==='playing')state.goRemaining=Math.max(0,room.goUntil-now);
  if(room.phase==='celebrating'||room.phase==='triumph'){
    const duration=room.phase==='triumph'?victoryMs:celebrationMs;
    state.celebration={duration,elapsed:Math.max(0,duration-state.remaining)};
  }
  if(room.reports.length){
    state.report=room.reports.at(-1);
    state.voyage=voyageReport(room.reports);
  }
  const role=member===room.display?'helm':member.role;
  const wallet=seatRole=>(room.seats?.[seatRole]?.gold??0)+(room.rewards?0:(g?.gold??0));
  const reward=room.rewards?.[role];
  if(room.seats){state.round=room.round;state.upgrades=Object.values(room.seats).map(({role,history,bot})=>({role,history,bot,gold:wallet(role),remaining:room.drafts?.[role]?.remaining??0}));}
  if(room.phase==='debrief'){state.reward=reward;state.redemptionElapsed=Math.max(0,debriefMs-state.remaining);}
  if(room.drafts){state.reward=reward;state.nextHull=sharedHull(room.seats);state.nextBuild=buildSummary(room.seats,room.players);if(member!==room.display)state.draft=room.drafts[member.role];}
  if(g) {
    state.ship={...g.ship};state.hullArmor=g.config.armor;state.hullRegeneration=g.config.regeneration??0;state.elapsed=g.time;state.goal=g.goal;state.objective=g.objective;state.pursuit=g.pursuit;state.collected=g.collected;state.pickupTotal=g.collected+g.pickups.filter(p=>p.kind==='upgrade').length;state.gold=room.phase==='celebrating'&&reward?reward.available:wallet(role);
    if(g.config.treasureSpotter)state.treasures=g.pickups.map(({id,x,z})=>({id,x,z}));
    if(weaponRole(member.role)){const type=weaponType(room,member);state.weapon=g.weaponStatus(member.id,type);if(type==='laser')state.weapon.charge=laserCharge(g,room.aims.get(member.id),weaponProfile(type,g.config,member.id),now);}
    if(member===room.display) {
      const visible=c=>Math.hypot(c.x-g.ship.x,c.z-g.ship.z)<=g.ship.sight+(c.r??0);
      state.bounds={left:g.course.left,right:g.course.right,start:g.course.start,end:g.course.end};
      state.reefs=g.course.reefs.filter(visible);state.walls=g.walls.filter(visible);state.pickups=g.pickups.filter(visible);
      state.shots=g.shots.filter(visible).map(({profile,input,controlUntil,...shot})=>shot);
      state.mines=g.mines.filter(visible);
      state.enemies=g.enemies.filter(visible).map(({id,type,x,z,heading,speed,hp,maxHp,r,active,burn,cargo})=>({id,type,x,z,heading,speed,hp,maxHp,r,active,cargo,burnStacks:burn?.stacks??0}));
      state.explosions=g.explosions.filter(visible);state.beams=g.beams.filter(visible);
      state.sounds=g.soundEvents.filter(e=>g.time-e.at<=.35&&visible(e));
      state.aims=[...room.aims].map(([id,a])=>{
        const actor=room.players.find(p=>p.id===id)??room.gunnerBots.find(p=>p.id===id)??(room.harpoonBot?.id===id?room.harpoonBot:null),w=weaponProfile(a.weapon,g.config,id);
        return {id,color:actor?.color,angle:a.angle,power:a.power,range:shotParameters(a.power,w).range,
          launchOffset:isHarpoon(a.weapon)?0:g.config.radius+.1,weapon:a.weapon==='heavy-mortar'?'mortar':a.weapon,...(a.weapon==='laser'?{charge:laserCharge(g,a,w,now)}:{}),...(isMortar(a.weapon)?{blastRadius:w.blastRadius,...(w.triggerRadius?{triggerRadius:w.triggerRadius}:{}),landings:mortarSalvo(a.angle,a.power,w,g.config.radius+.1).map(({x,z})=>({x,z})),coolingDown:g.weaponStatus(id,a.weapon).remaining>0}: {})};
      });
    }
  }
  return state;
}
function voyageReport(reports){
  const totals={roundsCleared:0,elapsed:0,distance:0,hullHits:0,hullDamage:0,shipsSunk:0,towersDestroyed:0,minesDetonated:0,treasure:0,gold:0,repairs:0,fired:0,hits:0,misses:0,unresolved:0};
  const gunners=new Map();
  for(const report of reports){
    if(report.outcome==='won')totals.roundsCleared++;
    for(const k of Object.keys(totals))if(k!=='roundsCleared')totals[k]+=report[k]??0;
    for(const row of report.gunners){
      if(!gunners.has(row.owner))gunners.set(row.owner,{...row,fired:0,hits:0,misses:0,unresolved:0});
      for(const k of ['fired','hits','misses','unresolved'])gunners.get(row.owner)[k]+=row[k];
    }
  }
  return {...totals,gunners:[...gunners.values()],rounds:reports.map(({round,encounter,outcome,elapsed})=>({round,encounter,outcome,elapsed}))};
}
export function recordReport(r){
  const report=r.game.report(),crew=[...r.players.filter(p=>weaponRole(p.role)),...r.gunnerBots,...(r.harpoonBot?[r.harpoonBot]:[])];
  report.gunners=crew.map(p=>({...report.gunners.find(row=>row.owner===p.id)??{owner:p.id,fired:0,hits:0,misses:0,unresolved:0},role:p.role,name:p.bot?'Bot':p.name,color:p.color}));
  r.reports.push({...report,round:r.round,encounter:r.encounter,outcome:r.game.phase});
}
