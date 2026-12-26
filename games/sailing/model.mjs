export const defaults = Object.freeze({
  maxSpeed: 3.5, acceleration: 1.2, neutralBrake: .65, activeBrake: 2, turnSpeed: 70,
  radius: .9, maxHp: 100, armor: 0, sight: 22,
  minRange: 4, maxRange: 30, minShotSpeed: 4, maxShotSpeed: 5.5, reload: 2,
  mineRadius: .65, mineDamage: 30, mineBlastRadius: 4.5, mineChainRadius: 3, blastDuration: .75,
});
export const map = Object.freeze({
  left: -18, right: 18, start: 4, end: -400,
  goal: { x: 0, z: -390, r: 3 },
  reefs: [
    [0,-18,2.6],[-8,-37,3.1],[5,-57,3.4],[0,-81,3.8],[-5,-105,2.7],
    [4,-134,4.7],[-3,-158,3.8],[0,-184,4.1],[8,-207,3.5],[-6,-232,3.8],
    [0,-256,4.5],[3,-280,3.2],[-4,-306,4.4],[7,-331,4],[-2,-356,3.8],
    [-8,-377,3.1],
  ].map(([x,z,r],id)=>({id,x,z,r,kind:['rock','palm','coral'][id%3]})),
  mines: [
    [4,-9],[-3,-28],[3,-46],[.4,-46],[-2.2,-46],[-2,-68],[5,-92],[2.4,-92],[-.2,-92],[-3,-119],
    [1,-145],[4,-172],[-4,-195],[2,-219],[5,-244],[-4,-268],
    [0,-293],[3,-318],[-4,-344],[5,-368],
  ].map(([x,z],id)=>({id,x,z})),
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
// Earliest intersection along a finite segment, including a start inside the circle.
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
export function blastDamage(distance,hullRadius,radius,maxDamage,armor=0) {
  const edgeDistance=Math.max(0,distance-hullRadius);
  return damage(maxDamage*clamp(1-edgeDistance/radius,0,1),armor);
}
export function createEncounter(config=defaults,course=map) {
  const ship={x:0,z:0,heading:0,speed:0,hp:config.maxHp,maxHp:config.maxHp,sight:config.sight};
  const shots=[], lastFire=new Map(), contacts=new Set();
  // Course fixtures are immutable definitions; each encounter owns its live mines.
  const mines=(course.mines??[]).map(m=>({...m,r:m.r??config.mineRadius}));
  const explosions=[];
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
  function detonate(mine,hullX=ship.x,hullZ=ship.z) {
    const queue=[mine],queued=new Set(queue);
    // Traverse a connected cluster once. Remove each mine before queuing its
    // neighbors so overlapping blast areas cannot detonate an object twice.
    for(let i=0;i<queue.length;i++){
      const target=queue[i],index=mines.indexOf(target);
      if(index<0)continue;
      mines.splice(index,1);
      const radius=config.mineBlastRadius;
      const amount=blastDamage(Math.hypot(hullX-target.x,hullZ-target.z),config.radius,radius,config.mineDamage,config.armor);
      ship.hp=Math.max(0,ship.hp-amount);
      explosions.push({id:target.id,x:target.x,z:target.z,radius,startedAt:time,duration:config.blastDuration});
      if(config.mineChainRadius>0)for(const other of mines){
        if(!queued.has(other)&&Math.hypot(other.x-target.x,other.z-target.z)<=config.mineChainRadius){
          queued.add(other);queue.push(other);
        }
      }
    }
  }
  function step(input,dt=1/30) {
    if(phase!=='playing') return;
    time+=dt;
    for(let i=explosions.length-1;i>=0;i--)if(time-explosions[i].startedAt>=explosions[i].duration)explosions.splice(i,1);
    const previousX=ship.x,previousZ=ship.z;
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
    const hullDx=ship.x-previousX,hullDz=ship.z-previousZ;
    const mineContacts=mines.map(mine=>({mine,t:segmentCircleEntry(previousX,previousZ,hullDx,hullDz,{...mine,r:mine.r+config.radius})}))
      .filter(contact=>contact.t!==null).sort((a,b)=>a.t-b.t);
    for(const {mine,t} of mineContacts)detonate(mine,previousX+hullDx*t,previousZ+hullDz*t);
    for(let i=shots.length-1;i>=0;i--) {
      const s=shots[i],distance=Math.min(s.remaining,s.speed*dt),dx=s.dx*distance,dz=s.dz*distance;
      let hit=null;
      for(const reef of course.reefs){
        const t=segmentCircleEntry(s.x,s.z,dx,dz,reef);
        if(t!==null&&(!hit||t<hit.t))hit={t};
      }
      for(const mine of mines){
        const t=segmentCircleEntry(s.x,s.z,dx,dz,mine);
        if(t!==null&&(!hit||t<hit.t))hit={t,mine};
      }
      const fraction=hit?.t??1;
      s.x+=dx*fraction;s.z+=dz*fraction;s.remaining-=distance*fraction;
      if(hit?.mine)detonate(hit.mine);
      if(hit||s.remaining<=1e-8||s.x<course.left||s.x>course.right||s.z<course.end||s.z>course.start)shots.splice(i,1);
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
  return {ship,shots,mines,explosions,step,fire,course,get time(){return time},get phase(){return phase},config};
}
