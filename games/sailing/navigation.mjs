import {defaults,explosiveDefaults} from './attributes.mjs';
import {clamp,normalize,direction,segmentCircleEntry,shortestTurn} from './geometry.mjs';

// Local clearance steering uses the same throttle and turn axes as a human helm.
export function pursuitInput(enemy,ship,course,attributes=explosiveDefaults,desiredHeading,mines=course.mines??[]){
  const dx=ship.x-enemy.x,dz=ship.z-enemy.z;
  const desired=desiredHeading??normalize(Math.atan2(dx,-dz)*180/Math.PI);
  const radius=attributes.radius,look=Math.max(2.8,enemy.speed**2/(2*attributes.activeBrake)+1.5);
  function clear(heading,distance){
    const d=direction(heading),x=d.x*distance,z=d.z*distance;
    if(enemy.x+x<course.left+radius||enemy.x+x>course.right-radius||
       enemy.z+z<course.end+radius||enemy.z+z>course.start-radius)return false;
    return [...course.reefs,...mines].every(c=>{
      const r=(c.r??defaults.mineRadius)+radius+.25,px=enemy.x-c.x,pz=enemy.z-c.z;
      // Permit movement away from an obstacle whose clearance margin already overlaps.
      if(px*px+pz*pz<=r*r&&px*x+pz*z>=0)return true;
      return segmentCircleEntry(enemy.x,enemy.z,x,z,{...c,r})===null;
    });
  }
  const bearing=[0,30,-30,60,-60,90,-90,120,-120,180].map(a=>normalize(desired+a)).find(a=>clear(a,look));
  const target=bearing??normalize(enemy.heading+100),error=shortestTurn(enemy.heading,target);
  const forwardClear=clear(enemy.heading,Math.max(1.0,enemy.speed**2/(2*attributes.activeBrake)+.4));
  return {x:clamp(error/12,-1,1),y:bearing===undefined||!forwardClear||Math.abs(error)>60?-1:Math.abs(error)>30 ? .55 : 1};
}
// A Minefield barrier is a known transverse row. Pick a live clearance interval,
// including any opening already made by the crew, without global pathfinding.
export function mineGapWaypoint(enemy,target,course,mines,radius){
  const dz=target.z-enemy.z,sign=Math.sign(dz);if(!sign)return null;
  const row=(course.mineRows??[]).filter(r=>(r.z-enemy.z)*sign>=0&&(target.z-r.z)*sign>=0&&Math.abs(r.z-enemy.z)<=26)
    .sort((a,b)=>Math.abs(a.z-enemy.z)-Math.abs(b.z-enemy.z))[0];
  if(!row)return null;
  const live=mines.filter(m=>m.z===row.z).sort((a,b)=>a.x-b.x);
  if(!live.length)return null;
  const pad=radius+.4,lo=course.left+pad,hi=course.right-pad;
  const gaps=[];let edge=lo;
  for(const m of live){const left=m.x-(m.r??defaults.mineRadius)-pad,right=m.x+(m.r??defaults.mineRadius)+pad;if(left-edge>.5)gaps.push([edge,Math.min(left,hi)]);edge=Math.max(edge,right);}
  if(hi-edge>.5)gaps.push([edge,hi]);
  const crossing=enemy.x+(target.x-enemy.x)*(row.z-enemy.z)/dz;
  if(gaps.some(([a,b])=>crossing>=a+.2&&crossing<=b-.2))return null;
  const choices=gaps.map(([a,b])=>({a,b,x:clamp(crossing,a+.3,b-.3)})).sort((a,b)=>Math.abs(a.x-enemy.x)+Math.abs(a.x-target.x)-Math.abs(b.x-enemy.x)-Math.abs(b.x-target.x));
  if(!choices.length)return null;
  const gap=choices[0];
  return {x:gap.x,z:Math.abs(enemy.x-gap.x)<.7?row.z+sign*4:row.z-sign*4};
}
// Chasers sprint down a clear approach lane far outside ordinary sight, then
// transition to the regular combat movement limits before reaching the crew.
export function chaserMovementAttributes(attributes,distance,laneOffset){
  const f=clamp((distance-attributes.pursuitNear)/(attributes.pursuitFar-attributes.pursuitNear),0,1)*
    (Number.isFinite(laneOffset)?clamp((4-Math.abs(laneOffset))/3,0,1):1);
  if(f===0)return attributes;
  return {...attributes,maxSpeed:attributes.maxSpeed+(attributes.pursuitMaxSpeed-attributes.maxSpeed)*f,
    acceleration:attributes.acceleration+(attributes.pursuitAcceleration-attributes.acceleration)*f,
    activeBrake:attributes.activeBrake+(attributes.pursuitActiveBrake-attributes.activeBrake)*f,
    neutralBrake:attributes.neutralBrake+(attributes.pursuitNeutralBrake-attributes.neutralBrake)*f};
}
