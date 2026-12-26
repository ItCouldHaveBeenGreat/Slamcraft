export const defaults = Object.freeze({
  maxSpeed: 3.5, acceleration: 1.2, neutralBrake: .65, activeBrake: 2, turnSpeed: 70,
  radius: .9, maxHp: 100, armor: 0, sight: 22,
  minRange: 4, maxRange: 30, minShotSpeed: 7, maxShotSpeed: 9, reload: 1,
});
export const map = Object.freeze({
  left: -18, right: 18, start: 4, end: -970,
  goal: { x: 0, z: -960, r: 3 },
  reefs: [
    [0,-18,2.6],[-8,-37,3.1],[5,-57,3.4],[0,-81,3.8],[-5,-105,2.7],
    [4,-134,4.7],[-3,-158,3.8],[0,-184,4.1],[8,-207,3.5],[-6,-232,3.8],
    [0,-256,4.5],[3,-280,3.2],[-4,-306,4.4],[7,-331,4],[-2,-356,3.8],
    [-8,-385,3.1],[2,-409,5],[0,-439,3.5],[8,-462,3.8],[-5,-492,4.2],
    [0,-518,4.5],[-8,-542,3],[6,-565,4.4],[0,-590,3.7],[-5,-616,3.6],
    [3,-641,4],[-1,-669,3.9],[8,-694,3.4],[-5,-717,4.5],[1,-742,3.8],
    [-8,-769,3],[4,-795,4.6],[0,-817,3.7],[-6,-846,4],[5,-871,3.8],
    [0,-898,4.1],[-4,-923,3.3],[5,-941,2.7],
  ].map(([x,z,r],id)=>({id,x,z,r})),
});
export const clamp = (v,min,max) => Math.max(min, Math.min(max,v));
export const normalize = a => ((a%360)+360)%360;
export function direction(heading) {
  const r = heading * Math.PI / 180;
  return { x: Math.sin(r), z: -Math.cos(r) };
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
export const damage = (raw,armor) => Math.max(0,raw-armor);
export function shotParameters(power,config=defaults) {
  power=clamp(power,0,1);
  return { range:config.minRange+(config.maxRange-config.minRange)*power,
    speed:config.minShotSpeed+(config.maxShotSpeed-config.minShotSpeed)*power };
}
export function segmentHitsCircle(x,z,dx,dz,c) {
  const lengthSquared=dx*dx+dz*dz;
  const t=lengthSquared?clamp(((c.x-x)*dx+(c.z-z)*dz)/lengthSquared,0,1):0;
  return Math.hypot(x+dx*t-c.x,z+dz*t-c.z)<=c.r;
}
export function createEncounter(config=defaults,course=map) {
  const ship={x:0,z:0,heading:0,speed:0,hp:config.maxHp,maxHp:config.maxHp,sight:config.sight};
  const shots=[], lastFire=new Map(), contacts=new Set();
  let time=0,phase='playing',nextShot=0;
  function handleContact(id,nx,nz,depth,impact,nextContacts) {
    nextContacts.add(id);
    // Separate solid bodies, with a small visible recoil on a fresh impact.
    const fresh=!contacts.has(id);
    ship.x+=nx*(depth+(fresh ? .16 : 0));
    ship.z+=nz*(depth+(fresh ? .16 : 0));
    ship.speed=0;
    if(fresh && impact>0) ship.hp=Math.max(0,ship.hp-damage(5+3*impact,config.armor));
  }
  function step(input,dt=1/30) {
    if(phase!=='playing') return;
    time+=dt;
    moveShip(ship,input,dt,config);
    const impact=ship.speed, nextContacts=new Set();
    // Keep recent contacts until the ship actually moves clear of them.
    for(const c of course.reefs) {
      let dx=ship.x-c.x,dz=ship.z-c.z,d=Math.hypot(dx,dz),r=c.r+config.radius;
      if(d<r) {
        if(d<1e-8) { const heading=direction(ship.heading); dx=-heading.x;dz=-heading.z;d=1; handleContact(c.id,dx,dz,r,impact,nextContacts); }
        else handleContact(c.id,dx/d,dz/d,r-d,impact,nextContacts);
      } else if(d<r+.4&&contacts.has(c.id)) nextContacts.add(c.id);
    }
    const bounds=[
      ['left',1,0,course.left+config.radius-ship.x],
      ['right',-1,0,ship.x-(course.right-config.radius)],
      ['start',0,-1,ship.z-(course.start-config.radius)],
      ['end',0,1,course.end+config.radius-ship.z],
    ];
    for(const [id,nx,nz,depth] of bounds) {
      if(depth>0) handleContact(id,nx,nz,depth,impact,nextContacts);
      else if(depth>-.4&&contacts.has(id)) nextContacts.add(id);
    }
    contacts.clear();for(const id of nextContacts) contacts.add(id);
    for(let i=shots.length-1;i>=0;i--) {
      const s=shots[i],distance=Math.min(s.remaining,s.speed*dt),dx=s.dx*distance,dz=s.dz*distance;
      const hit=course.reefs.some(c=>segmentHitsCircle(s.x,s.z,dx,dz,c));
      s.x+=dx;s.z+=dz;s.remaining-=distance;
      if(hit||s.remaining<=1e-8||s.x<course.left||s.x>course.right||s.z<course.end||s.z>course.start) shots.splice(i,1);
    }
    if(ship.hp<=0) phase='failed';
    else if(course.goal&&Math.hypot(ship.x-course.goal.x,ship.z-course.goal.z)<=course.goal.r) phase='won';
  }
  function fire(owner,color,angle,power) {
    if(phase!=='playing'||!Number.isFinite(angle)||!Number.isFinite(power)||power<=0||
        time-(lastFire.get(owner)??-Infinity)<config.reload-1e-8||shots.length>=100) return false;
    lastFire.set(owner,time);
    const d=direction(angle), {speed,range}=shotParameters(power,config);
    const offset=config.radius+.1;
    shots.push({id:++nextShot,owner,color,x:ship.x+d.x*offset,z:ship.z+d.z*offset,dx:d.x,dz:d.z,speed,remaining:range});
    return true;
  }
  return {ship,shots,step,fire,course,get time(){return time},get phase(){return phase},config};
}
