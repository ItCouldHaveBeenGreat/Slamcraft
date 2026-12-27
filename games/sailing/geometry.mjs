// Pure world-plane geometry: headings are clockwise degrees, north is -z.
export const clamp = (v,min,max) => Math.max(min, Math.min(max,v));
export const normalize = a => ((a%360)+360)%360;
export function direction(heading) {
  const r = heading * Math.PI / 180;
  return { x: Math.sin(r), z: -Math.cos(r) };
}
// Segment against an axis-aligned wall, expanded by a moving body's radius.
export function wallEntry(x,z,dx,dz,w,pad=0){
  let lo=0,hi=1;
  for(const [pos,delta,center,half] of [[x,dx,w.x,w.w/2+pad],[z,dz,w.z,w.d/2+pad]]){
    if(Math.abs(delta)<1e-10){if(pos<center-half||pos>center+half)return null;continue;}
    const a=(center-half-pos)/delta,b=(center+half-pos)/delta;
    lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));if(lo>hi)return null;
  }
  return lo;
}
export const wallDistance=(x,z,w)=>Math.hypot(Math.max(0,Math.abs(x-w.x)-w.w/2),Math.max(0,Math.abs(z-w.z)-w.d/2));
// Earliest intersection of a finite segment, including an overlapping start.
export function segmentCircleEntry(x,z,dx,dz,c) {
  const px=x-c.x,pz=z-c.z,offset=px*px+pz*pz-c.r*c.r;
  if(offset<=0)return 0;
  const a=dx*dx+dz*dz;
  if(a===0)return null;
  const b=px*dx+pz*dz,discriminant=b*b-a*offset;
  if(discriminant<0)return null;
  const t=(-b-Math.sqrt(discriminant))/a;
  return t>=0&&t<=1?t:null;
}
export function segmentHitsCircle(x,z,dx,dz,c) {
  return segmentCircleEntry(x,z,dx,dz,c)!==null;
}
export function point(body){return {x:body.x,z:body.z};}
export function at(start,body,t){return {x:start.x+(body.x-start.x)*t,z:start.z+(body.z-start.z)*t};}
export function relativeEntry(a0,a,b0,b,r){
  return segmentCircleEntry(a0.x-b0.x,a0.z-b0.z,(a.x-a0.x)-(b.x-b0.x),(a.z-a0.z)-(b.z-b0.z),{x:0,z:0,r});
}

export function relativeSpeed(a,b){
  const av=direction(a.heading),bv=direction(b.heading);
  return Math.hypot(av.x*a.speed-bv.x*b.speed,av.z*a.speed-bv.z*b.speed);
}

// Stable, ordered swept contacts against stationary circles.
export function sweptCircleContacts(start,end,targets,radius=0){
  const dx=end.x-start.x,dz=end.z-start.z;
  return targets.map(target=>({target,t:segmentCircleEntry(start.x,start.z,dx,dz,{...target,r:target.r+radius})}))
    .filter(contact=>contact.t!==null).sort((a,b)=>a.t-b.t);
}
export const shortestTurn=(from,to)=>((to-from+540)%360)-180;
