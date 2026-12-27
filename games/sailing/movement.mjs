import {defaults} from './attributes.mjs';
import {clamp,normalize,direction,shortestTurn} from './geometry.mjs';

// Clamp the target vector to a circle while preserving its compass bearing.
export function normalizeHelmVector(x,y){
  const scale=Math.max(1,Math.abs(x),Math.abs(y));
  const nx=x/scale,ny=y/scale,length=Math.hypot(nx,ny);
  if(scale>1||length>1)return {x:nx/length,y:ny/length};
  return {x,y};
}
export function directionalHelmInput(ship,target,dt,config=defaults){
  const {x,y}=normalizeHelmVector(target.x,target.y),distance=Math.hypot(x,y),dead=.06;
  if(distance<=dead)return {x:0,y:0};
  const heading=normalize(Math.atan2(x,y)*180/Math.PI);
  // Wrap to [-180,180); a perfect reversal always turns to port.
  const error=shortestTurn(ship.heading,heading),limit=config.turnSpeed*dt;
  return {x:limit>0?clamp(error/limit,-1,1):0,y:clamp((distance-dead)/(1-dead),0,1)};
}
export function moveShip(ship, input, dt, config = defaults) {
  const x=clamp(input.x,-1,1), y=clamp(input.y,-1,1);
  ship.heading=normalize(ship.heading+x*config.turnSpeed*dt);
  const accel = y>0 ? y*config.acceleration : -config.neutralBrake+Math.min(0,y)*(config.activeBrake-config.neutralBrake);
  ship.speed=clamp(ship.speed+accel*dt,0,config.maxSpeed);
  const d=direction(ship.heading);
  ship.x+=d.x*ship.speed*dt;
  ship.z+=d.z*ship.speed*dt;
}
