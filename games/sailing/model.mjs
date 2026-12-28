import {blockWalls,resolveTerrain} from './terrain.mjs';
import {createEnemyDirector} from './enemy-director.mjs';
import {createProjectileSystem} from './projectiles.mjs';
import {goldValues} from './economy.mjs';
// Stable public facade. Subsystems import their dependencies directly, not this facade.
import {defaults,juiceBoost} from './attributes.mjs';
import {map} from './courses.mjs';
import {direction,wallEntry,wallDistance,segmentCircleEntry,point,at,relativeEntry,relativeSpeed,sweptCircleContacts} from './geometry.mjs';
import {moveShip} from './movement.mjs';
import {damage,blastDamage,impactDamage} from './ballistics.mjs';
export * from './attributes.mjs';
export * from './courses.mjs';
export * from './geometry.mjs';
export * from './movement.mjs';
export * from './ballistics.mjs';
export * from './navigation.mjs';

export function createEncounter(config=defaults,course=map) {
  const ship={x:0,z:0,heading:0,speed:0,hp:Math.min(config.maxHp,course.startHp??config.maxHp),maxHp:config.maxHp,sight:config.sight,juiceRemaining:0,juiceStacks:0};
  const juiceExpirations=[];
  const pickups=[...(course.pickups??[]),...(course.salvage??[])].map(p=>({...p,kind:p.kind??'upgrade',r:p.r??.7}));let collected=0,gold=0,repairs=0;
  const walls=(course.walls??[]).map(w=>({...w,hp:w.hp??50,maxHp:w.hp??50,armor:w.armor??10,r:Math.hypot(w.w,w.d)/2}));
  function collect(p){
    const i=pickups.indexOf(p);if(i<0||ship.hp<=0)return false;
    pickups.splice(i,1);
    if(p.kind==='gold')gold+=goldValues.pickup;
    else if(p.kind==='repair'){repairs++;ship.hp=Math.min(ship.maxHp,ship.hp+ship.maxHp*.1);}
    else {collected++;gold+=goldValues.box;}
    sound('treasure',ship);return true;
  }
  const sounds=[];let soundId=0;
  function sound(kind,body){sounds.push({id:++soundId,kind,x:body.x,z:body.z,at:time});if(sounds.length>128)sounds.shift();}
  const shots=[],beams=[],contacts=new Set();
  const statistics={distance:0,hullHits:0,hullDamage:0,shipsSunk:0,towersDestroyed:0,minesDetonated:0};
  function hullDamage(amount,impact=true){
    const loss=Math.min(ship.hp,Math.max(0,amount));
    if(loss>0){statistics.hullHits++;statistics.hullDamage+=loss;ship.hp-=loss;if(impact)sound('impact',ship);}
  }
  function report(){
    const weaponReport=projectiles.report();
    return {...statistics,...weaponReport,elapsed:time,treasure:collected,gold,repairs,hullHp:ship.hp,maxHp:ship.maxHp};
  }
  const mines=(course.mines??[]).map(m=>({...m,r:m.r??config.mineRadius}));
  const enemies=[];
  const crewEnemyContacts=new Set();
  const explosions=[],enemyTerrainContacts=new Map(),enemyPairContacts=new Set();
  let impactEventId=0;
  let time=0,phase='playing',goal=course.goal??null,goalCreatedAt=-Infinity;
  function hitWall(w,amount){
    if(!walls.includes(w))return false;
    const loss=damage(amount,w.armor);w.hp=Math.max(0,w.hp-loss);
    if(w.hp<=0){walls.splice(walls.indexOf(w),1);explosions.push({id:'wall:'+w.id,kind:'weapon',x:w.x,z:w.z,radius:1.8,startedAt:time,duration:config.blastDuration});sound('explosion',w);}
    return loss>0;
  }
  function contactsFor(body){
    if(body===ship)return contacts;
    if(!enemyTerrainContacts.has(body))enemyTerrainContacts.set(body,new Set());
    return enemyTerrainContacts.get(body);
  }
  // Reuse the visible, expiring combat-effect stream without adding any damage.
  function impactShockwaves(a,b,speed){
    const radius=Math.min(3,1.3+speed*.12);
    for(const p of [a,b])explosions.push({id:'impact:'+(++impactEventId),kind:'impact',x:p.x,z:p.z,radius,startedAt:time,duration:.45});
  }
  function resolveBodyTerrain(body,attributes){
    resolveTerrain(body,attributes,contactsFor(body),course,walls,(amount,surface,speed)=>{
      if(amount>0&&body.hp>0)impactShockwaves(body,surface,speed);
      if(body===ship){hullDamage(amount,false);sound('impact',ship);}
      else body.hp=Math.max(0,body.hp-amount);
    });
  }
  function destructionEffect(id,body,radius){
    const boss=body.type==='boss';
    explosions.push({id,kind:boss?'boss':'ship',x:body.x,z:body.z,radius,heading:body.heading,bodyRadius:body.r,startedAt:time,duration:boss?3.5:config.blastDuration});
    sound(boss?'boss':id==='crew'?'sinking':'explosion',body);
  }
  function detonate(kind,source,hullX=ship.x,hullZ=ship.z,landingPositions=null){
    const queue=[{kind,target:source}],queued=new Set([source]);
    const enqueue=(kind,target)=>{if(!queued.has(target)){queued.add(target);queue.push({kind,target});}};
    for(let i=0;i<queue.length;i++){
      const {kind,target}=queue[i],collection=kind==='mine'?mines:enemies,index=collection.indexOf(target);
      if(index<0)continue;
      collection.splice(index,1);
      statistics[kind==='mine'?'minesDetonated':target.type==='tower'?'towersDestroyed':'shipsSunk']++;
      if(kind==='enemy'&&target.type==='supply'&&target.cargo)pickups.push({id:'cargo:'+target.id,x:target.x,z:target.z,r:.7,kind:target.cargo});
      if(kind==='enemy'&&course.encounter==='battle'&&target.id===course.bossId&&target.type==='boss'&&!goal){
        goal={x:target.x,z:target.z,r:course.goalRadius??3};goalCreatedAt=time;
      }
      if(kind==='enemy'&&target.type!=='explosive'){destructionEffect('enemy:'+target.id,target,target.type==='boss'?target.r*2:2.2);continue;}
      const radius=kind==='mine'?(target.blastRadius??config.mineBlastRadius):target.attrs.blastRadius;
      const maxDamage=kind==='mine'?(target.damage??config.mineDamage):target.attrs.blastDamage;
      const crewLoss=blastDamage(Math.hypot(hullX-target.x,hullZ-target.z),config.radius,radius,maxDamage,config.armor);
      hullDamage(kind==='mine'&&config.juice?Math.min(5,crewLoss*.25):crewLoss,false);
      sound('explosion',target);
      explosions.push({id:kind==='mine'?target.id:'enemy:'+target.id,kind:kind==='mine'?'mine':'explosive',x:target.x,z:target.z,radius,startedAt:time,duration:config.blastDuration});
      for(const enemy of enemies){
        if(queued.has(enemy))continue;
        const pos=landingPositions?.get(enemy)??enemy;
        const loss=blastDamage(Math.hypot(pos.x-target.x,pos.z-target.z),enemy.r,radius,maxDamage,enemy.attrs.armor);
        hitEnemy(enemy,loss,kind==='mine'?target:{});
        if(enemy.hp<=0){Object.assign(enemy,pos);enqueue('enemy',enemy);}
      }
      if(kind==='mine'&&target.deployed)damageWalls(target.x,target.z,radius,maxDamage);
      if(config.mineChainRadius>0)for(const other of mines){
        if(Math.hypot(other.x-target.x,other.z-target.z)<=config.mineChainRadius)enqueue('mine',other);
      }
    }
  }
  function hitEnemy(e,amount,shot){
    e.hp=Math.max(0,e.hp-amount);
    if(amount>0&&shot.burn&&e.hp>0){
      const b=e.burn??{stacks:0,next:time+1};b.stacks=Math.min(20,b.stacks+1);b.expires=time+10;e.burn=b;
    }
  }
  function damageWalls(x,z,radius,amount){
    let hit=false;
    for(const w of [...walls]){
      const dist=wallDistance(x,z,w);
      if(dist<=radius&&hitWall(w,amount*Math.max(0,1-dist/radius)))hit=true;
    }
    return hit;
  }
  // Direct crew splash cannot hurt the crew, but secondary mine/ship blasts can.
  function weaponSplash(s,previous,fraction){
    sound('splash',s);
    explosions.push({id:'weapon:'+s.id,kind:'weapon',x:s.x,z:s.z,radius:s.blastRadius,startedAt:time,duration:config.blastDuration});
    const dead=[],nearbyMines=mines.filter(m=>Math.hypot(m.x-s.x,m.z-s.z)<=s.blastRadius+m.r);
    let hit=nearbyMines.length>0;
    for(const e of enemies){
      const pos=at(previous.get(e)??e,e,fraction);
      const amount=blastDamage(Math.hypot(pos.x-s.x,pos.z-s.z),e.r,s.blastRadius,s.damage,e.attrs.armor);
      if(amount>0&&e.hp>0)hit=true;hitEnemy(e,amount,s);
      if(e.hp<=0){Object.assign(e,pos);dead.push(e);}
    }
    if(damageWalls(s.x,s.z,s.blastRadius,s.damage))hit=true;
    for(const e of dead)detonate('enemy',e);
    for(const m of nearbyMines)detonate('mine',m);
    return hit;
  }
  function separateEnemies(){
    const next=new Set();
    for(let i=0;i<enemies.length;i++)for(let j=i+1;j<enemies.length;j++){
      const a=enemies[i],b=enemies[j];if(a.type==='tower'||b.type==='tower')continue;
      const key=a.id+':'+b.id,dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz),r=a.r+b.r;
      if(d<r){
        next.add(key);
        const nx=d>1e-8?dx/d:1,nz=d>1e-8?dz/d:0,depth=(r-d)/2;
        const impact=relativeSpeed(a,b);
        a.x-=nx*depth;a.z-=nz*depth;b.x+=nx*depth;b.z+=nz*depth;a.speed=b.speed=0;
        if(!enemyPairContacts.has(key)&&impact>0){
          const lossA=impactDamage(impact,a.attrs.armor),lossB=impactDamage(impact,b.attrs.armor);
          if((a.hp>0&&lossA>0)||(b.hp>0&&lossB>0))impactShockwaves(a,b,impact);
          a.hp=Math.max(0,a.hp-lossA);
          b.hp=Math.max(0,b.hp-lossB);
        }
      }else if(d<r+.25&&enemyPairContacts.has(key))next.add(key);
    }
    enemyPairContacts.clear();for(const key of next)enemyPairContacts.add(key);
  }
  // Only actual crew contact earns a stack; the clocks advance on simulation ticks.
  function updateJuice(){
    while(juiceExpirations.length&&juiceExpirations[0]<=time+1e-8)juiceExpirations.shift();
    ship.juiceStacks=juiceExpirations.length;
    ship.juiceRemaining=juiceExpirations.length?juiceExpirations[0]-time:0;
  }
  function advanceTimers(dt){
    if(ship.hp>0)ship.hp=Math.min(ship.maxHp,ship.hp+(config.regeneration??0)*dt);
    updateJuice();
    for(let i=beams.length-1;i>=0;i--)if(time-beams[i].startedAt>=beams[i].duration)beams.splice(i,1);
    for(const e of [...enemies])if(e.burn){
      const b=e.burn;while(b.next<=Math.min(time,b.expires)+1e-8&&e.hp>0){e.hp=Math.max(0,e.hp-b.stacks);b.next+=1;}
      if(e.hp<=0)detonate('enemy',e);else if(time>=b.expires-1e-8)delete e.burn;
    }
    director.beforeMovement();
    for(let i=explosions.length-1;i>=0;i--)if(time-explosions[i].startedAt>=explosions[i].duration)explosions.splice(i,1);
  }
  function moveBodies(input,dt,previous,enemyPrevious){
    const boost=1+juiceBoost.bonus*ship.juiceStacks;
    moveShip(ship,input,dt,ship.juiceStacks?{...config,maxSpeed:config.maxSpeed*boost,acceleration:config.acceleration*boost}:config);blockWalls(ship,previous,config.terrainRadius??config.radius,walls);resolveBodyTerrain(ship,config);
    for(const e of enemies){
      if(e.type==='supply'){
        const d=direction(e.heading);e.speed=e.attrs.maxSpeed;e.x+=d.x*e.speed*dt;e.z+=d.z*e.speed*dt;continue;
      }
      if(Math.hypot(e.x-ship.x,e.z-ship.z)<=e.attrs.activationRadius)e.active=true;
      if(!e.active||e.type==='tower')continue;
      const movement=director.chaseMovement(e);moveShip(e,director.enemyInput(e,movement),dt,movement);blockWalls(e,enemyPrevious.get(e),e.r,walls);
      resolveBodyTerrain(e,e.attrs);
    }
    separateEnemies();
    // Pair separation must not push an enemy inside solid terrain or the walls.
    for(const e of enemies){
      if(e.type==='tower'||e.type==='supply')continue;
      resolveBodyTerrain(e,e.attrs);
    }
    for(const e of [...enemies])if(e.hp<=0)detonate('enemy',e);
  }
  function crewMineContact(mine,hull,positions=null){
    if(config.juice&&ship.hp>0){
      if(juiceExpirations.length>=juiceBoost.maxStacks)juiceExpirations.shift();
      juiceExpirations.push(time+juiceBoost.duration);
      updateJuice();
    }
    detonate('mine',mine,hull.x,hull.z,positions);
  }
  // The mine is a normal live hazard from the landing instant onward.
  function deployMine(shot,enemyPrevious,fraction,previous){
    const mine={id:'deployed:'+shot.id,shotId:shot.id,x:shot.x,z:shot.z,r:shot.triggerRadius,
      blastRadius:shot.blastRadius,damage:shot.damage,burn:shot.burn,deployed:true,owner:shot.owner,color:shot.color};
    mines.push(mine);
    const hull=at(previous,ship,fraction);
    const positions=new Map(enemies.map(e=>[e,at(enemyPrevious.get(e)??e,e,fraction)]));
    if(ship.hp>0&&Math.hypot(hull.x-mine.x,hull.z-mine.z)<=mine.r+config.radius){
      crewMineContact(mine,hull,positions);
    }else if(enemies.some(e=>e.hp>0&&Math.hypot(positions.get(e).x-mine.x,positions.get(e).z-mine.z)<=mine.r+e.r)||
        walls.some(w=>wallDistance(mine.x,mine.z,w)<=mine.r)){
      detonate('mine',mine,hull.x,hull.z,positions);
    }
    return true;
  }
  function resolveMineContacts(previous,enemyPrevious){
    const hullDx=ship.x-previous.x,hullDz=ship.z-previous.z;
    const mineContacts=sweptCircleContacts(previous,ship,mines,config.radius);
    for(const {target:mine,t} of mineContacts)if(mines.includes(mine)){
      crewMineContact(mine,{x:previous.x+hullDx*t,z:previous.z+hullDz*t});
    }
    for(const e of [...enemies]){
      if(!enemies.includes(e)||e.type==='tower')continue;
      const start=enemyPrevious.get(e),first=sweptCircleContacts(start,e,mines,e.r)[0];
      if(first){Object.assign(e,at(start,e,first.t));detonate('mine',first.target);}
    }
  }
  function resolveRams(previous,enemyPrevious){
    // Relative hull motion catches a ram even if neither endpoint overlaps.
    const rams=enemies.filter(e=>e.type!=='tower').map(e=>({e,t:relativeEntry(previous,ship,enemyPrevious.get(e),e,config.radius+e.r)}))
      .filter(h=>h.t!==null).sort((a,b)=>a.t-b.t);
    for(const {e,t} of rams){
      if(!enemies.includes(e))continue;
      const hull=at(previous,ship,t);Object.assign(e,at(enemyPrevious.get(e),e,t));
      if(e.type==='explosive'){detonate('enemy',e,hull.x,hull.z);continue;}
      Object.assign(ship,hull);
      const dx=e.x-ship.x,dz=e.z-ship.z,d=Math.hypot(dx,dz),nx=d>1e-8?dx/d:1,nz=d>1e-8?dz/d:0;
      const depth=Math.max(0,config.radius+e.r-d)/2+.04;
      const impact=relativeSpeed(ship,e),crewSpeed=ship.speed;
      ship.x-=nx*depth;ship.z-=nz*depth;e.x+=nx*depth;e.z+=nz*depth;
      ship.speed=e.speed=0;
      if(!crewEnemyContacts.has(e.id)&&impact>0){
        const incoming=impactDamage(impact,config.armor)*(config.hardHeaded ? .25 : 1);
        const outgoing=config.needForSpeed?1+.3*Math.max(1,crewSpeed/defaults.maxSpeed):1;
        const dealt=impactDamage(impact,e.attrs.armor,outgoing);
        if((ship.hp>0&&incoming>0)||(e.hp>0&&dealt>0))impactShockwaves(ship,e,impact);
        hullDamage(incoming,false);sound('impact',ship);
        e.hp=Math.max(0,e.hp-dealt);
      }
      crewEnemyContacts.add(e.id);
      resolveBodyTerrain(ship,config);resolveBodyTerrain(e,e.attrs);
      if(e.hp<=0)detonate('enemy',e);
    }
    for(const id of crewEnemyContacts)if(!enemies.some(e=>e.id===id&&Math.hypot(e.x-ship.x,e.z-ship.z)<config.radius+e.r+.25))crewEnemyContacts.delete(id);
  }
  function step(input,dt=1/30) {
    if(phase!=='playing')return;
    time+=dt;
    advanceTimers(dt);
    const previous=point(ship),enemyPrevious=new Map(enemies.map(e=>[e,point(e)]));
    moveBodies(input,dt,previous,enemyPrevious);
    resolveMineContacts(previous,enemyPrevious);
    resolveRams(previous,enemyPrevious);
    projectiles.step(dt,previous,enemyPrevious);
    statistics.distance+=Math.hypot(ship.x-previous.x,ship.z-previous.z);
    if(ship.hp>0){
      for(let i=pickups.length-1;i>=0;i--){const p=pickups[i];if(segmentCircleEntry(previous.x,previous.z,ship.x-previous.x,ship.z-previous.z,{...p,r:p.r+config.radius})!==null&&!walls.some(w=>wallEntry(ship.x,ship.z,p.x-ship.x,p.z-ship.z,w)!==null)){collect(p);}}
      for(const e of enemies)director.enemyFire(e);
    }
    for(const e of enemyTerrainContacts.keys())if(!enemies.includes(e))enemyTerrainContacts.delete(e);
    if(ship.hp<=0){destructionEffect('crew',ship,2.6);phase='failed';}
    else if(goal&&time>goalCreatedAt+1e-8&&Math.hypot(ship.x-goal.x,ship.z-goal.z)<=goal.r)phase='won';
    director.afterResolution();
  }
  function obstructed(x,z,tx,tz,pad=0){
    const dx=tx-x,dz=tz-z;
    return course.reefs.some(r=>segmentCircleEntry(x,z,dx,dz,{...r,r:r.r+pad})!==null)||walls.some(w=>wallEntry(x,z,dx,dz,w,pad)!==null);
  }
  const projectiles=createProjectileSystem({config,course,ship,shots,beams,walls,mines,enemies,pickups,get time(){return time},get phase(){return phase}},
    {sound,hullDamage,detonate,hitWall,hitEnemy,weaponSplash,deployMine,collect,obstructed});
  const director=createEnemyDirector({course,ship,shots,mines,enemies,get time(){return time},get phase(){return phase},get goal(){return goal}},projectiles.fireEnemy);
  const {fire,weaponStatus,steerTorpedo,clearTorpedoInput}=projectiles;
  return {ship,soundEvents:sounds,shots,beams,mines,enemies,explosions,pickups,walls,obstructed,report,get collected(){return collected},get gold(){return gold},get repairs(){return repairs},step,fire,weaponStatus,steerTorpedo,clearTorpedoInput,
    launchTorpedo:(owner,color)=>fire(owner,color,ship.heading,1,'torpedo'),course,get pursuit(){return director.pursuitStatus()},get goal(){return goal},get objective(){return course.encounter==='battle'&&!goal?'defeat-boss':goal?'reach-goal':null},get time(){return time},get phase(){return phase},config};
}
