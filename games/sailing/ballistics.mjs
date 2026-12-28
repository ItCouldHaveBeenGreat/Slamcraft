import {defaults,weaponProfile} from './attributes.mjs';
import {clamp,normalize,direction} from './geometry.mjs';

// Shared combat math used by previews, bot aiming and authoritative weapons.
export const damage = (raw,armor) => Math.max(0,raw-armor);
export const impactDamage=(speed,armor,multiplier=1)=>damage((5+3*speed)*multiplier,armor);
export function shotParameters(power,config=defaults) {
  power=clamp(power,0,1);
  return { range:config.minRange+(config.maxRange-config.minRange)*power,
    speed:config.minShotSpeed+(config.maxShotSpeed-config.minShotSpeed)*power };
}
// Same radial travel and flight time for all shells; the outer landings
// flank the central aim point. This function also drives the authoritative preview.
export function mortarSalvo(angle,power,w,offset){
  const {speed,range}=shotParameters(power,w),radius=range+offset;
  const spread=(w.salvoCount===3?Math.asin(clamp(w.salvoSpread/radius,0,1))*180/Math.PI:0);
  return (w.salvoCount===3?[angle,angle-spread,angle+spread]:[angle]).map(a=>{
    const {x:dx,z:dz}=direction(a);return {dx,dz,speed,range,x:dx*radius,z:dz*radius};
  });
}
// Constant velocity interception, measured from the cannonball's hull-edge launch offset.
export function leadShot(ship,target,config=defaults){
  const {range,speed}=shotParameters(1,config),offset=config.radius+.1;
  const x=target.x-ship.x,z=target.z-ship.z,d=direction(target.heading);
  const vx=d.x*target.speed,vz=d.z*target.speed;
  if(Math.hypot(x,z)<=offset)return null;
  const a=vx*vx+vz*vz-speed*speed,b=2*(x*vx+z*vz-offset*speed),c=x*x+z*z-offset*offset;
  const discriminant=b*b-4*a*c;
  const roots=Math.abs(a)<1e-8?(Math.abs(b)<1e-8?[]:[-c/b]):discriminant<0?[]:
    [(-b-Math.sqrt(discriminant))/(2*a),(-b+Math.sqrt(discriminant))/(2*a)];
  const t=Math.min(...roots.filter(t=>t>=0&&t<=range/speed));
  if(!Number.isFinite(t))return null;
  const dx=x+vx*t,dz=z+vz*t,angle=normalize(Math.atan2(dx,-dz)*180/Math.PI);
  return {angle,power:1,time:t,x:ship.x+dx,z:ship.z+dz};
}
export function leadMortar(ship,target,config=defaults,owner,type='mortar'){
  const w=weaponProfile(type,config,owner),offset=config.radius+.1,powerFloor=.021;
  const aim=leadShot(ship,target,{...w,radius:config.radius});
  // Minimum-charge landing still hits a nearby hull if it lies in the splash circle.
  const min=shotParameters(powerFloor,w),minTime=min.range/min.speed;
  const d=direction(target.heading);
  if(aim&&aim.time>=minTime){
    const power=clamp((aim.time*w.maxShotSpeed-w.minRange)/(w.maxRange-w.minRange),powerFloor,1);
    return {...aim,power};
  }
  const x=target.x+d.x*target.speed*minTime-ship.x,z=target.z+d.z*target.speed*minTime-ship.z;
  const distance=Math.hypot(x,z);
  if(Math.abs(distance-(offset+min.range))>w.blastRadius+(target.r??0))return null;
  const angle=distance>1e-8?normalize(Math.atan2(x,-z)*180/Math.PI):ship.heading;
  const heading=direction(angle);
  return {angle,power:powerFloor,time:minTime,x:ship.x+heading.x*(offset+min.range),z:ship.z+heading.z*(offset+min.range)};
}
export function blastDamage(distance,hullRadius,radius,maxDamage,armor=0) {
  const edgeDistance=Math.max(0,distance-hullRadius);
  return damage(maxDamage*clamp(1-edgeDistance/radius,0,1),armor);
}
