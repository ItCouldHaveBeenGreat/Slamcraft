import {clamp,normalize,shortestTurn} from './geometry.mjs';
import {goldValues} from './economy.mjs';

// Interpolation is presentation only: no extrapolation or collision prediction.
// On each snapshot, retarget from the last displayed position toward the newest
// confirmed position, over one snapshot interval (bounded after a long gap).
export function createShotInterpolator(){
  let tracks=new Map(), elapsed;
  function position(track,now){
    const alpha=track.duration?clamp((now-track.start)/track.duration,0,1):1;
    const position={x:track.from.x+(track.to.x-track.from.x)*alpha,
      z:track.from.z+(track.to.z-track.from.z)*alpha};
    if(Number.isFinite(track.from.height)&&Number.isFinite(track.to.height))position.height=track.from.height+(track.to.height-track.from.height)*alpha;
    if(Number.isFinite(track.from.heading)&&Number.isFinite(track.to.heading)){
      position.heading=normalize(track.from.heading+shortestTurn(track.from.heading,track.to.heading)*alpha);
    }
    return position;
  }
  function update(shots,simulationTime,now,playing=true){
    const duration=playing&&elapsed!==undefined?Math.min(100,Math.max(0,(simulationTime-elapsed)*1000)):0;
    elapsed=simulationTime;
    const next=new Map();
    for(const shot of shots){
      const old=tracks.get(shot.id),to={...shot};
      next.set(shot.id,{from:old&&duration?position(old,now):to,to,start:now,duration:old?duration:0});
    }
    tracks=next;
  }
  function sample(now){
    return [...tracks.values()].map(track=>({...track.to,...position(track,now)}));
  }
  return {update,sample};
}

// Visual timing only; the server decides when to leave the sinking phase.
export function sinkingPose(elapsedMs,duration=5000){
  const t=Math.max(0,Math.min(1,elapsedMs/duration));
  const descend=Math.max(0,Math.min(1,(t-.13)/.67));
  const eased=descend*descend*(3-2*descend);
  return {visible:t<.8,depth:3.1*eased,tilt:.65*eased,
    burst:Math.min(1,t/.24),smoke:Math.max(0,Math.min(1,t/.08,(.94-t)/.36)),progress:t};
}

// The UI shows a playful, compact subset of the authoritative report.
export function crewRecap(state){
  const totals=state.phase==='victory'||state.phase==='failed'?state.voyage:state.report;
  if(!totals)return [];
  const helm=state.players.find(p=>p.role==='helm');
  const rows=helm?[{role:'helm',name:helm.name,color:helm.color,label:'Hull hits taken',value:totals.hullHits}]:[];
  for(const g of [...totals.gunners].sort((a,b)=>a.role.localeCompare(b.role))){
    rows.push({role:g.role,name:g.name,color:g.color,label:'Shots missed',value:g.misses});
  }
  return rows;
}

// North-up compass guidance shared by destination and treasure markers.
export function compassMarker(from,to){
  const dx=to.x-from.x,dz=to.z-from.z,dir=Math.round(((Math.atan2(dx,-dz)*180/Math.PI+360)%360)/45)%8;
  return {arrow:['↑','↗','→','↘','↓','↙','←','↖'][dir],distance:Math.round(Math.hypot(dx,dz))};
}


// Cosmetic redemption: the authoritative wallet and roll totals never depend on animation.
export function redemptionProgress(reward,elapsedMs){
  const fraction=clamp(elapsedMs/1000,0,1);
  const spent=fraction===1?reward.spent:Math.floor(reward.spent*fraction/10)*10;
  return {gold:reward.available-spent,rolls:Math.floor(spent/goldValues.roll),done:spent===reward.spent};
}
