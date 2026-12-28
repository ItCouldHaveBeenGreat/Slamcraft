import {specialWeapons,weaponProfile,isHarpoon,isMortar,isGuided} from './attributes.mjs';
import {clamp,normalize,direction,point,at,relativeEntry,wallEntry,segmentCircleEntry,shortestTurn} from './geometry.mjs';
import {moveShip} from './movement.mjs';
import {damage,shotParameters,mortarSalvo} from './ballistics.mjs';

// One instance per encounter, owning shot IDs, reload timers, guided input and weapon statistics.
// World collections are shared with the simulation; effects own damage and pickup mutations.
export function createProjectileSystem(world,effects){
  const {config,course,ship,shots,beams,walls,mines,enemies,pickups}=world;
  const {sound,hullDamage,detonate,hitWall,hitEnemy,weaponSplash,deployMine,collect,obstructed}=effects;
  const lastFire=new Map(),gunners=new Map();
  let nextShot=0;
  function gunnerStats(owner){
    if(!gunners.has(owner))gunners.set(owner,{fired:0,hits:0,misses:0});
    return gunners.get(owner);
  }
  function finishShot(i,hit=false){
    const s=shots[i];
    if(s.faction==='crew')gunnerStats(s.owner)[hit?'hits':'misses']++;
    if(isHarpoon(s.kind))lastFire.set(s.owner,world.time);
    shots.splice(i,1);
  }
  function report(){
    const rows=[...gunners].map(([owner,stats])=>({owner,...stats,unresolved:stats.fired-stats.hits-stats.misses}));
    const totals=rows.reduce((a,b)=>{for(const k of ['fired','hits','misses','unresolved'])a[k]+=b[k];return a;},{fired:0,hits:0,misses:0,unresolved:0});
    return {...totals,gunners:rows};
  }
  function fireEnemy(e,x,z,offset){
    const a=e.attrs;
    e.lastFire=world.time;sound('cannon',e);
    shots.push({id:++nextShot,owner:'enemy:'+e.id,faction:'enemy',sourceEnemyId:e.id,color:'#c74c40',
      x:e.x+x*offset,z:e.z+z*offset,dx:x,dz:z,speed:a.shotSpeed,damage:a.shotDamage,remaining:a.shotRange});
  }
  // Shared continuous collision query. Ties preserve the order walls, reefs,
  // mines, enemies; callers add weapon-specific targets and boundaries afterward.
  function worldSweep(start,dx,dz,previous,{radius=0,fraction=1,sourceEnemyId}={}){
    let hit=null;
    const check=(t,target={})=>{
      if(t!==null&&t>=0&&t<=1&&(!hit||t<hit.t))hit={t,...target};
    };
    const end={x:start.x+dx,z:start.z+dz};
    for(const wall of walls)check(wallEntry(start.x,start.z,dx,dz,wall,radius),{wall});
    for(const reef of course.reefs)check(segmentCircleEntry(start.x,start.z,dx,dz,{...reef,r:reef.r+radius}));
    for(const mine of mines)check(segmentCircleEntry(start.x,start.z,dx,dz,{...mine,r:mine.r+radius}),{mine});
    for(const enemy of enemies){
      if(sourceEnemyId===enemy.id)continue;
      const from=previous.get(enemy)??enemy;
      const to=fraction===1?enemy:at(from,enemy,fraction);
      const t=relativeEntry(start,end,from,to,enemy.r+radius);
      check(t,{enemy,enemyTime:t*fraction});
    }
    return {check,get hit(){return hit;}};
  }
  function checkBounds(sweep,start,dx,dz,radius=0,includeStart=false){
    const left=course.left+radius,right=course.right-radius,end=course.end+radius,top=course.start-radius;
    if(includeStart&&(start.x<left||start.x>right||start.z<end||start.z>top))sweep.check(0);
    if(start.x+dx<left)sweep.check((left-start.x)/dx);
    if(start.x+dx>right)sweep.check((right-start.x)/dx);
    if(start.z+dz<end)sweep.check((end-start.z)/dz);
    if(start.z+dz>top)sweep.check((top-start.z)/dz);
  }
  function stepMortar(s,i,dt,enemyPrevious,previous){
    const distance=Math.min(s.remaining,s.speed*dt);
    s.x+=s.dx*distance;s.z+=s.dz*distance;s.remaining-=distance;
    const progress=clamp(1-s.remaining/s.range,0,1);s.height=4*s.peak*progress*(1-progress);
    if(s.remaining<=1e-8){
      const fraction=dt>0?Math.min(1,distance/(s.speed*dt)):0;
      const inBounds=s.x>=course.left&&s.x<=course.right&&s.z>=course.end&&s.z<=course.start;
      const hit=inBounds&&(s.kind==='mine-mortar'?deployMine(s,enemyPrevious,fraction,previous):weaponSplash(s,enemyPrevious,fraction));
      finishShot(i,hit);
    }
  }
  function stepTorpedo(s,i,dt,enemyPrevious){
    const start=point(s),travel=Math.min(dt,s.ttl),fraction=dt>0?travel/dt:0,w=s.profile;
    moveShip(s,s.controlUntil>world.time?s.input:{x:0,y:0},travel,w);
    const dx=s.x-start.x,dz=s.z-start.z;
    const sweep=worldSweep(start,dx,dz,enemyPrevious,{radius:w.radius,fraction});
    checkBounds(sweep,start,dx,dz,w.radius,true);
    const hit=sweep.hit?.t??null;
    s.ttl-=travel;
    if(hit!==null){
      s.x=start.x+dx*hit;s.z=start.z+dz*hit;finishShot(i,weaponSplash(s,enemyPrevious,hit*fraction));
    }else if(s.ttl<=1e-8)finishShot(i);
  }
  function stepSurface(s,i,dt,enemyPrevious,previous){
    const distance=Math.min(s.remaining,s.speed*dt),dx=s.dx*distance,dz=s.dz*distance;
    const travelFraction=dt>0?Math.min(1,distance/(s.speed*dt)):0;
    const sweep=worldSweep(s,dx,dz,enemyPrevious,{fraction:travelFraction,sourceEnemyId:s.sourceEnemyId});
    if(s.faction==='enemy'){
      sweep.check(relativeEntry(s,{x:s.x+dx,z:s.z+dz},previous,at(previous,ship,travelFraction),config.radius),{crew:true});
    }
    const hit=sweep.hit;
    const fraction=hit?.t??1;
    s.x+=dx*fraction;s.z+=dz*fraction;s.remaining-=distance*fraction;
    if(hit?.crew)hullDamage(damage(s.damage,config.armor));
    let landed=!!hit?.mine;
    if(hit?.wall&&s.faction==='crew')landed=hitWall(hit.wall,s.damage);
    if(hit?.mine)detonate('mine',hit.mine);
    if(hit?.enemy){
      const e=hit.enemy,amount=damage(s.damage,e.attrs.armor);landed=amount>0&&e.hp>0;hitEnemy(e,amount,s);
      if(e.hp<=0){Object.assign(e,at(enemyPrevious.get(e),e,hit.enemyTime));detonate('enemy',e);}
    }
    if(hit||s.remaining<=1e-8||s.x<course.left||s.x>course.right||s.z<course.end||s.z>course.start)finishShot(i,landed);
  }
  function step(dt,previous,enemyPrevious){
    for(let i=shots.length-1;i>=0;i--){
      const s=shots[i];
      if(isHarpoon(s.kind))stepHarpoon(s,i,dt,enemyPrevious);
      else if(isMortar(s.kind))stepMortar(s,i,dt,enemyPrevious,previous);
      else if(s.kind==='torpedo')stepTorpedo(s,i,dt,enemyPrevious);
      else stepSurface(s,i,dt,enemyPrevious,previous);
    }
  }
  function activeHarpoon(owner){return shots.find(s=>s.owner===owner&&isHarpoon(s.kind));}
  function stepHarpoon(s,i,dt,previous){
    const w=s.profile;
    if(s.pickupId!==undefined){
      const p=pickups.find(p=>p.id===s.pickupId);
      if(!p){finishShot(i,true);return;}
      if(ship.hp<=0||obstructed(p.x,p.z,ship.x,ship.z)){finishShot(i,false);return;}
      const dx=ship.x-p.x,dz=ship.z-p.z,d=Math.hypot(dx,dz),travel=Math.min(d,w.retrieveSpeed*dt);
      if(d>0){p.x+=dx/d*travel;p.z+=dz/d*travel;}s.x=p.x;s.z=p.z;
      if(Math.hypot(p.x-ship.x,p.z-ship.z)<=p.r+config.radius){finishShot(i,collect(p));}
      return;
    }
    const guided=s.kind==='harpoon-ii';
    if(guided&&s.controlUntil>world.time){
      const input=s.input,len=Math.hypot(input.x,input.y);
      if(len>.06){const target=normalize(Math.atan2(input.x,input.y)*180/Math.PI),error=shortestTurn(s.heading,target);s.heading=normalize(s.heading+clamp(error,-w.turnSpeed*dt,w.turnSpeed*dt));}
    }
    const d=direction(s.heading),travel=Math.min(w.maxShotSpeed*dt,guided?Math.max(0,s.ttl)*w.maxShotSpeed:s.remaining);
    const dx=d.x*travel,dz=d.z*travel;
    const sweep=worldSweep(s,dx,dz,previous);
    for(const p of pickups)sweep.check(segmentCircleEntry(s.x,s.z,dx,dz,p),{pickup:p});
    checkBounds(sweep,s,dx,dz);
    // Guided shot cannot exceed the leash radius around the moving hull.
    if(guided){
      const ox=s.x-ship.x,oz=s.z-ship.z,a=dx*dx+dz*dz,b=ox*dx+oz*dz,c=ox*ox+oz*oz-w.maxRange*w.maxRange;
      if(c>=0)sweep.check(0);else if(a>0&&Math.hypot(ox+dx,oz+dz)>w.maxRange)sweep.check((-b+Math.sqrt(Math.max(0,b*b-a*c)))/a);
    }
    const hit=sweep.hit;
    s.x+=dx*(hit?.t??1);s.z+=dz*(hit?.t??1);s.dx=d.x;s.dz=d.z;s.remaining-=travel;s.ttl-=dt;
    if(hit?.pickup){s.pickupId=hit.pickup.id;s.x=hit.pickup.x;s.z=hit.pickup.z;return;}
    let landed=false;
    if(hit?.mine){detonate('mine',hit.mine);landed=true;}
    if(hit?.wall)landed=hitWall(hit.wall,s.damage);
    if(hit?.enemy){const e=hit.enemy,loss=damage(s.damage,e.attrs.armor);hitEnemy(e,loss,s);landed=loss>0;if(e.hp<=0)detonate('enemy',e);}
    if(hit||(guided?s.ttl<=1e-8:s.remaining<=1e-8))finishShot(i,landed);
  }
  function activeTorpedo(owner){return shots.find(s=>s.owner===owner&&s.kind==='torpedo');}
  function steerTorpedo(owner,x,y){
    const s=activeTorpedo(owner)??shots.find(s=>s.owner===owner&&s.kind==='harpoon-ii'&&s.pickupId===undefined);
    if(world.phase!=='playing'||!s||!Number.isFinite(x)||!Number.isFinite(y))return false;
    s.input={x:clamp(x,-1,1),y:clamp(y,-1,1)};s.controlUntil=world.time+.5;return true;
  }
  function clearTorpedoInput(owner){
    for(const s of shots)if(isGuided(s.kind)&&(owner===undefined||s.owner===owner)){s.input={x:0,y:0};s.controlUntil=0;}
  }
  function fireLaser(owner,color,angle,power,w){
    const d=direction(angle),offset=config.radius+.1,x=ship.x+d.x*offset,z=ship.z+d.z*offset;
    const range=Math.max(0,Math.min(w.maxRange,
      d.x>0?(course.right-x)/d.x:d.x<0?(course.left-x)/d.x:Infinity,
      d.z>0?(course.start-z)/d.z:d.z<0?(course.end-z)/d.z:Infinity));
    const dx=d.x*range,dz=d.z*range,amount=w.shotDamage*clamp(power,0,1);
    const targets=enemies.filter(e=>segmentCircleEntry(x,z,dx,dz,e)!==null);
    const hitMines=mines.filter(m=>segmentCircleEntry(x,z,dx,dz,m)!==null);
    let hit=hitMines.length>0;const dead=[];
    for(const wall of [...walls])if(wallEntry(x,z,dx,dz,wall)!==null&&hitWall(wall,amount))hit=true;
    for(const e of targets){
      const loss=damage(amount,e.attrs.armor);if(loss>0&&e.hp>0)hit=true;
      hitEnemy(e,loss,w);if(e.hp<=0)dead.push(e);
    }
    for(const e of dead)detonate('enemy',e);
    for(const m of hitMines)detonate('mine',m);
    beams.push({id:++nextShot,owner,color,x,z,dx,dz,charge:clamp(power,0,1),startedAt:world.time,duration:.35});
    const stats=gunnerStats(owner);stats.fired++;stats[hit?'hits':'misses']++;
    lastFire.set(owner,world.time);sound('laser',ship);return true;
  }
  function fire(owner,color,angle,power,type='mortar') {
    if(type!=='cannon'&&!Object.hasOwn(specialWeapons,type))type='mortar';
    const w=weaponProfile(type,config,owner),mortar=isMortar(type);
    const count=mortar&&w.salvoCount===3?3:1;
    if(world.phase!=='playing'||ship.hp<=0||!Number.isFinite(angle)||!Number.isFinite(power)||power<=0||
        world.time-(lastFire.get(owner)??-Infinity)<w.reload-1e-8||(type!=='laser'&&shots.length+count>100)||activeTorpedo(owner)||activeHarpoon(owner)) return false;
    if(type==='laser')return fireLaser(owner,color,angle,power,w);
    const offset=config.radius+.1,d=direction(angle),parameters=shotParameters(power,w);
    const trajectories=mortar?mortarSalvo(angle,power,w,offset):[{dx:d.x,dz:d.z,...parameters}];
    if(!isHarpoon(type))lastFire.set(owner,world.time);sound(type==='rapid'?'rapid':type==='torpedo'?'torpedo':'cannon',ship);
    for(const {dx,dz,speed,range} of trajectories){
      const shot={id:++nextShot,owner,color,faction:'crew',x:ship.x+dx*offset,z:ship.z+dz*offset,dx,dz,speed,damage:w.shotDamage,burn:!!w.burn,remaining:range};
      if(type==='torpedo')Object.assign(shot,{kind:type,heading:normalize(angle),speed:w.minShotSpeed,ttl:w.lifetime,blastRadius:w.blastRadius,
        input:{x:0,y:1},controlUntil:world.time+.5,profile:w,r:w.radius});
      if(mortar)Object.assign(shot,{kind:w.mineLayer?'mine-mortar':'mortar',range,peak:w.peak,height:0,blastRadius:w.blastRadius});
      if(w.mineLayer)shot.triggerRadius=w.triggerRadius;
      if(type==='rapid')shot.kind=type;
      if(isHarpoon(type))Object.assign(shot,{kind:type,x:ship.x,z:ship.z,heading:normalize(angle),profile:w,ttl:w.lifetime??1,input:{x:0,y:0},controlUntil:0});
      shots.push(shot);gunnerStats(owner).fired++;
    }
    return true;
  }

  function guidedStatus(s){
    return {id:s.id,heading:s.heading,speed:s.speed,remaining:s.ttl,input:s.controlUntil>world.time?{...s.input}:{x:0,y:0}};
  }
  function weaponStatus(owner,type='mortar'){
    const w=weaponProfile(type,config,owner),remaining=Math.max(0,w.reload-(world.time-(lastFire.get(owner)??-Infinity)));
    const status={name:w.name,damage:w.shotDamage,minSpeed:w.minShotSpeed,maxSpeed:w.maxShotSpeed,reload:w.reload,remaining:remaining<1e-8?0:remaining};
    if(type!=='cannon'){status.type=type==='heavy-mortar'?'mortar':type;if(w.blastRadius)status.blastRadius=w.blastRadius;if(w.mineLayer){status.mineLayer=true;status.triggerRadius=w.triggerRadius;status.name+=' · Mine Layer';}if(w.salvoCount===3)status.salvoCount=3;if(type==='laser'){status.chargeTime=w.chargeTime;status.range=w.maxRange;}}
    const harpoon=activeHarpoon(owner);
    if(isHarpoon(type)){status.range=w.maxRange;status.active=!!harpoon;status.retrieving=harpoon?.pickupId!==undefined;if(harpoon){status.remaining=w.reload;if(type==='harpoon-ii'&&!status.retrieving)status.guided=guidedStatus(harpoon);}}
    const torpedo=activeTorpedo(owner);
    if(torpedo)status.torpedo=guidedStatus(torpedo);
    return status;
  }
  return {step,fire,fireEnemy,weaponStatus,steerTorpedo,clearTorpedoInput,report};
}
