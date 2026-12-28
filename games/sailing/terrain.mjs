import {direction,wallEntry} from './geometry.mjs';
import {impactDamage} from './ballistics.mjs';

// Collision response is independent of crew/enemy health bookkeeping.
// Contacts suppress repeated damage along the same obstacle.
export function blockWalls(body,previous,radius,walls){
  const dx=body.x-previous.x,dz=body.z-previous.z;
  let hit=1;
  for(const w of walls){const t=wallEntry(previous.x,previous.z,dx,dz,w,radius);if(t!==null&&t<hit)hit=t;}
  if(hit<1){const t=Math.max(0,hit-.001);body.x=previous.x+dx*t;body.z=previous.z+dz*t;body.speed=0;}
}
export function resolveTerrain(body,attributes,oldContacts,course,walls,onImpact){
  const impact=body.speed,nextContacts=new Set(),radius=attributes.terrainRadius??attributes.radius;
  function contact(id,nx,nz,depth){
    nextContacts.add(id);
    const fresh=!oldContacts.has(id);
    const surface={x:body.x+nx*(depth-radius),z:body.z+nz*(depth-radius)};
    body.x+=nx*(depth+(fresh ? .16 : 0));body.z+=nz*(depth+(fresh ? .16 : 0));body.speed=0;
    if(fresh&&impact>0){onImpact(impactDamage(impact,attributes.armor),surface,impact);}
  }
  for(const c of course.reefs){
    let dx=body.x-c.x,dz=body.z-c.z,d=Math.hypot(dx,dz),r=c.r+radius;
    if(d<r){
      if(d<1e-8){const h=direction(body.heading);contact(c.id,-h.x,-h.z,r);}
      else contact(c.id,dx/d,dz/d,r-d);
    }else if(d<r+.4&&oldContacts.has(c.id))nextContacts.add(c.id);
  }
  for(const w of walls){
    const dx=body.x-w.x,dz=body.z-w.z,px=w.w/2+radius-Math.abs(dx),pz=w.d/2+radius-Math.abs(dz);
    if(px>0&&pz>0){if(px<pz)contact('wall:'+w.id,Math.sign(dx)||1,0,px);else contact('wall:'+w.id,0,Math.sign(dz)||1,pz);}
  }
  const bounds=[['left',1,0,course.left+radius-body.x],['right',-1,0,body.x-(course.right-radius)],
    ['start',0,-1,body.z-(course.start-radius)],['end',0,1,course.end+radius-body.z]];
  for(const [id,nx,nz,depth] of bounds){
    if(depth>0)contact(id,nx,nz,depth);
    else if(depth>-.4&&oldContacts.has(id))nextContacts.add(id);
  }
  oldContacts.clear();for(const id of nextContacts)oldContacts.add(id);
}
