export const defaults = Object.freeze({
  maxSpeed: 3.5, acceleration: 1.2, neutralBrake: .65, activeBrake: 2, turnSpeed: 70,
  radius: .9, terrainRadius: .63, maxHp: 100, armor: 0, regeneration: 0, juice: false, sight: 22,
  minRange: 4, maxRange: 30, minShotSpeed: 4, maxShotSpeed: 5.5, reload: 2, shotDamage: 20,
  mineRadius: .65, mineDamage: 30, mineBlastRadius: 4.5, mineChainRadius: 3, blastDuration: .75,
});
export const explosiveDefaults=Object.freeze({
  type:'explosive',radius:.65,maxSpeed:2.6,acceleration:1.5,turnSpeed:100,
  neutralBrake:defaults.neutralBrake,activeBrake:defaults.activeBrake,
  maxHp:25,armor:0,activationRadius:18,blastDamage:45,blastRadius:5,
});
export const cannonDefaults=Object.freeze({
  type:'cannon',radius:.76,maxSpeed:2.7,acceleration:1.5,turnSpeed:100,
  neutralBrake:defaults.neutralBrake,activeBrake:defaults.activeBrake,
  maxHp:80,armor:0,activationRadius:18,standOff:10,resumeDistance:12.5,
  fireDistance:12,shotDamage:12,shotSpeed:4.95,shotRange:20,reload:3,
});
export const chaserDefaults=Object.freeze({
  ...cannonDefaults,type:'chaser',radius:.68,maxSpeed:4.8,acceleration:2,maxHp:52,
  standOff:8,resumeDistance:12,fireDistance:10,shotDamage:10,reload:3.5,
  pursuitMaxSpeed:12,pursuitAcceleration:5,pursuitActiveBrake:8,pursuitNeutralBrake:2.65,pursuitNear:25,pursuitFar:40,
});
export const bossDefaults=Object.freeze({
  ...cannonDefaults,type:'boss',radius:2.25,maxHp:1200,armor:0,maxSpeed:1.3,acceleration:.8,turnSpeed:45,
  activationRadius:24,standOff:11,resumeDistance:14,fireDistance:15,shotDamage:8,shotSpeed:4.95,shotRange:24,
  salvoCount:5,salvoInterval:.25,reload:4.5,
});
export const towerDefaults=Object.freeze({...cannonDefaults,type:'tower',radius:.9,maxHp:130,armor:2,
  maxSpeed:0,activationRadius:26,fireDistance:26,shotRange:32,reload:4});
export const specialWeapons=Object.freeze({
  harpoon:Object.freeze({name:'Harpoon',minRange:14,maxRange:14,minShotSpeed:14,maxShotSpeed:14,shotDamage:18,reload:12,retrieveSpeed:14}),
  'harpoon-ii':Object.freeze({name:'Harpoon Mark II',minRange:14,maxRange:14,minShotSpeed:11.2,maxShotSpeed:11.2,shotDamage:18,reload:12,retrieveSpeed:14,lifetime:3,turnSpeed:180}),
  torpedo:Object.freeze({name:'Guided torpedo',minRange:6,maxRange:6,minShotSpeed:2.8,maxShotSpeed:3,shotDamage:65,reload:10,
    radius:.25,maxSpeed:3,acceleration:18,turnSpeed:125,neutralBrake:1,activeBrake:5,lifetime:10,blastRadius:4.5}),
  laser:Object.freeze({name:'Charge laser',minRange:24,maxRange:24,minShotSpeed:0,maxShotSpeed:0,shotDamage:60,reload:2,chargeTime:2}),
  rapid:Object.freeze({name:'Rapid-fire gun',minRange:20,maxRange:20,minShotSpeed:8,maxShotSpeed:8,shotDamage:6,reload:.3}),
  'heavy-mortar':Object.freeze({name:'Heavy mortar',minRange:4,maxRange:24,minShotSpeed:7.125,maxShotSpeed:7.125,shotDamage:48,reload:3.5,blastRadius:2.6,peak:3.5}),
  mortar:Object.freeze({name:'Mortar',minRange:4,maxRange:24,minShotSpeed:7.125,maxShotSpeed:7.125,shotDamage:36,reload:3.5,blastRadius:1.9,peak:3.5}),
});
export function weaponProfile(type,config=defaults,owner){
  // The surface-cannon profile remains for low-level collision regression tests;
  // no room loadout exposes it to crew players.
  if(type==='cannon')return {...config,name:'Cannon'};
  const key=Object.hasOwn(specialWeapons,type)?type:'mortar';
  const w={...specialWeapons[key],...config.weaponOverrides?.[key]};
  for(const [stat,factor] of Object.entries(config.weaponModifiers?.[owner]??{})){if(stat==='burn')w.burn=factor;else if(typeof w[stat]==='number')w[stat]*=factor;}
  if(config.weaponModifiers?.[owner]?.salvo&&['mortar','heavy-mortar'].includes(key)){w.salvoCount=3;w.salvoSpread=.8;w.reload*=2;}
  return w;
}
export const chaserWave=(delay=30)=>[-1.8,1.8].map(x=>({at:delay,spawn:{type:'chaser',lane:x<0?0:1,x,z:0,heading:0}}));
export function enclosureWalls(x,z,half=2.5,prefix='cache'){
  return [{id:prefix+'-n',x,z:z-half,w:2*half+.5,d:.5},{id:prefix+'-s',x,z:z+half,w:2*half+.5,d:.5},
    {id:prefix+'-w',x:x-half,z,w:.5,d:2*half-.5},{id:prefix+'-e',x:x+half,z,w:.5,d:2*half-.5}];
}
export const map = Object.freeze({
  harpoonBots:true,walls:enclosureWalls(-12,-136),salvage:[{id:'gold-cache',x:-12,z:-136,kind:'gold'},{id:'repair-1',x:13,z:-80,kind:'repair'}],
  gunnerBots:true,pursuit:{firstAt:18,interval:13,tripleAt:44,lateInterval:24},chaserLanes:[-13,13,-16,16],
  towers:[{id:7,reefId:1,bearing:90},{id:8,reefId:9,bearing:90},
    {id:9,reefId:21,bearing:15},{id:10,reefId:22,bearing:165}],
  left: -18, right: 18, start: 4, end: -283,
  goal: { x: 0, z: -273, r: 3 },
  // Inlet: enter from the south and reverse course. Cache: clear ring and survive towers.
  pickups:[{id:0,x:-15.4,z:-98.35,r:.7},{id:1,x:-12.5,z:-185.5,r:.7}],
  reefs: [
    [0,-12.6,2.6],[-8,-25.9,3.1],[5,-39.9,3.4],[0,-56.7,3.8],[-5,-73.5,2.7],
    [4,-93.8,4.7],[-3,-110.6,3.8],[0,-128.8,4.1],[8,-144.9,3.5],[-6,-162.4,3.8],
    [0,-179.2,4.5],[3,-196,3.2],[-4,-214.2,4.4],[7,-231.7,4],[-2,-249.2,3.8],
    [-8,-263.9,3.1],
    // Overlapping rocky arm and cap form a single closed-north inlet against the west cliff.
    [-9.3,-85.85,3.65],[-9.3,-91.85,3.65],[-9.3,-97.85,3.65],[-9.3,-103.85,3.65],[-15,-104.85,3.6],
    // Two high-risk tower islands flanking the fortified cache.
    [-15,-174.5,2.4],[-15,-196.5,2.4],
  ].map(([x,z,r],id)=>({id,x,z,r,kind:id>=16?'rock':['rock','palm','coral'][id%3]})),
  mines: [
    [4,-6.3],[-3,-19.6],[3,-32.2],[.4,-32.2],[-2.2,-32.2],[-2,-47.6],[5,-64.4],[2.4,-64.4],[-.2,-64.4],[-3,-83.3],
    [1,-101.5],[4,-120.4],[-4,-136.5],[2,-153.3],[5,-170.8],[-4,-187.6],
    [0,-205.1],[3,-222.6],[-4,-240.8],[5,-257.6],
    // Six overlapping hull-contact circles form a closed ring; all chain together.
    [-10,-185.5],[-11.25,-187.665],[-13.75,-187.665],[-15,-185.5],[-13.75,-183.335],[-11.25,-183.335],
  ].map(([x,z],id)=>({id,x,z,...(id>=20?{rewardCache:true}:{})})),
  enemies:[...[[-8,-33.6],[-7,-77.7],[-9,-141.4],[-7,-209.3]].map(([x,z],id)=>({id,x,z,type:'explosive',heading:180})),
    ...[[-8,-58.1],[-9,-120.4],[-8,-189]].map(([x,z],id)=>({id:id+4,x,z,type:'cannon',heading:180}))],
});
// The row positions and openings are hand-authored; expansion merely assigns mine IDs.
export const minefieldRows=Object.freeze([
  {z:-26.6,side:1},{z:-58.8,side:-1},{z:-91,side:1},{z:-123.2,side:-1},
  {z:-155.4,side:1},{z:-187.6,side:-1},{z:-219.8,side:1},
]);
const mineString=[-17,-14.4,-11.8,-8.75,-6.15,-3.55,-.5,2.1,4.7];
export const minefieldMap=Object.freeze({
  salvage:[{id:'gold-1',x:-13,z:-96,kind:'gold'},{id:'repair-1',x:13,z:-146,kind:'repair'}],
  encounter:'minefield',gunnerBots:true,harpoonBots:true,clearMines:true,pursuit:{firstAt:18,interval:13,tripleAt:44,lateInterval:24},
  left:-18,right:18,start:4,end:-255,goal:{x:0,z:-245,r:3},mineRows:minefieldRows,
  mines:minefieldRows.flatMap(({z,side},row)=>mineString.map((x,i)=>({id:row*mineString.length+i,x:x*side,z}))),
  reefs:[[-9,-42.7,2.2],[8,-75.6,2.4],[-8,-137.2,2.4],[8,-202.3,2.6]].map(([x,z,r],id)=>({id,x,z,r,kind:['palm','coral','rock'][id%3]})),
  pickups:[{id:0,x:-11,z:-31.6,r:.7},{id:1,x:11,z:-128.2,r:.7},{id:2,x:11,z:-192.6,r:.7},
    {id:3,x:14.5,z:-63.8,r:.7},{id:4,x:-14.5,z:-224.8,r:.7}],
  enemies:[{id:0,type:'cannon',x:-9,z:-46.2,heading:180},{id:1,type:'explosive',x:10,z:-105.7,heading:180},
    {id:2,type:'cannon',x:10,z:-168,heading:180},{id:3,type:'explosive',x:-10,z:-234.5,heading:180}],
});
export const courseFor=mode=>mode==='battle'?battleMap:mode==='minefield'?minefieldMap:map;
export const battleMap=Object.freeze({
  encounter:'battle',bossId:0,goalRadius:3,gunnerBots:true,harpoonBots:true,convoyInterval:35,
  left:-30,right:30,start:35,end:-35,goal:null,reefs:[],mines:[],
  pickups:[],
  enemies:[{id:0,type:'boss',x:0,z:-14,heading:180}],
});
export const clamp = (v,min,max) => Math.max(min, Math.min(max,v));
export const normalize = a => ((a%360)+360)%360;
export function direction(heading) {
  const r = heading * Math.PI / 180;
  return { x: Math.sin(r), z: -Math.cos(r) };
}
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
  const error=((heading-ship.heading+540)%360)-180,limit=config.turnSpeed*dt;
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
const wallDistance=(x,z,w)=>Math.hypot(Math.max(0,Math.abs(x-w.x)-w.w/2),Math.max(0,Math.abs(z-w.z)-w.d/2));
const isHarpoon=type=>type==='harpoon'||type==='harpoon-ii';
export const damage = (raw,armor) => Math.max(0,raw-armor);
export function shotParameters(power,config=defaults) {
  power=clamp(power,0,1);
  return { range:config.minRange+(config.maxRange-config.minRange)*power,
    speed:config.minShotSpeed+(config.maxShotSpeed-config.minShotSpeed)*power };
}
// Earliest intersection along a finite segment, including a start inside the circle.
// Same radial travel and flight time for all shells; the outer landings
// flank the central aim point. This function also drives the authoritative preview.
export function mortarSalvo(angle,power,w,offset){
  const {speed,range}=shotParameters(power,w),radius=range+offset;
  const spread=(w.salvoCount===3?Math.asin(clamp(w.salvoSpread/radius,0,1))*180/Math.PI:0);
  return (w.salvoCount===3?[angle,angle-spread,angle+spread]:[angle]).map(a=>{
    const {x:dx,z:dz}=direction(a);return {dx,dz,speed,range,x:dx*radius,z:dz*radius};
  });
}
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
export function segmentHitsCircle(x,z,dx,dz,c) {
  return segmentCircleEntry(x,z,dx,dz,c)!==null;
}
export function blastDamage(distance,hullRadius,radius,maxDamage,armor=0) {
  const edgeDistance=Math.max(0,distance-hullRadius);
  return damage(maxDamage*clamp(1-edgeDistance/radius,0,1),armor);
}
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
  const target=bearing??normalize(enemy.heading+100),error=((target-enemy.heading+540)%360)-180;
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
export function createEncounter(config=defaults,course=map) {
  const ship={x:0,z:0,heading:0,speed:0,hp:Math.min(config.maxHp,course.startHp??config.maxHp),maxHp:config.maxHp,sight:config.sight,juiceRemaining:0};
  const pickups=[...(course.pickups??[]),...(course.salvage??[])].map(p=>({...p,kind:p.kind??'upgrade',r:p.r??.7}));let collected=0,gold=0,repairs=0;
  const walls=(course.walls??[]).map(w=>({...w,hp:w.hp??50,maxHp:w.hp??50,armor:w.armor??10,r:Math.hypot(w.w,w.d)/2}));
  function collect(p){
    const i=pickups.indexOf(p);if(i<0||ship.hp<=0)return false;
    pickups.splice(i,1);
    if(p.kind==='gold')gold+=10;
    else if(p.kind==='repair'){repairs++;ship.hp=Math.min(ship.maxHp,ship.hp+ship.maxHp*.1);}
    else collected++;
    sound('treasure',ship);return true;
  }
  const sounds=[];let soundId=0;
  function sound(kind,body){sounds.push({id:++soundId,kind,x:body.x,z:body.z,at:time});if(sounds.length>128)sounds.shift();}
  const shots=[],beams=[],lastFire=new Map(),contacts=new Set();
  const statistics={distance:0,hullHits:0,hullDamage:0,shipsSunk:0,towersDestroyed:0,minesDetonated:0},gunners=new Map();
  function gunnerStats(owner){
    if(!gunners.has(owner))gunners.set(owner,{fired:0,hits:0,misses:0});
    return gunners.get(owner);
  }
  function finishShot(i,hit=false){
    const s=shots[i];
    if(s.faction==='crew')gunnerStats(s.owner)[hit?'hits':'misses']++;
    if(isHarpoon(s.kind))lastFire.set(s.owner,time);
    shots.splice(i,1);
  }
  function hullDamage(amount,impact=true){
    const loss=Math.min(ship.hp,Math.max(0,amount));
    if(loss>0){statistics.hullHits++;statistics.hullDamage+=loss;ship.hp-=loss;if(impact)sound('impact',ship);}
  }
  function report(){
    const rows=[...gunners].map(([owner,stats])=>({owner,...stats,unresolved:stats.fired-stats.hits-stats.misses}));
    const totals=rows.reduce((a,b)=>{for(const k of ['fired','hits','misses','unresolved'])a[k]+=b[k];return a;},{fired:0,hits:0,misses:0,unresolved:0});
    return {...statistics,...totals,elapsed:time,treasure:collected,gold,repairs,hullHp:ship.hp,maxHp:ship.maxHp,gunners:rows};
  }
  const mines=(course.mines??[]).map(m=>({...m,r:m.r??config.mineRadius}));
  function spawnEnemy(f){
    const attrs={...(f.type==='supply'?{...cannonDefaults,maxHp:60,armor:0,maxSpeed:2.5,activationRadius:0}:f.type==='boss'?bossDefaults:f.type==='tower'?towerDefaults:f.type==='chaser'?chaserDefaults:f.type==='cannon'?cannonDefaults:explosiveDefaults),...f.attributes};
    return {id:f.id,type:f.type??'explosive',supportId:f.supportId,cargo:f.cargo,routeEnd:f.routeEnd,lane:f.lane,pursuitWave:f.pursuitWave,x:f.x,z:f.z,heading:f.heading??180,speed:0,
      hp:attrs.maxHp,maxHp:attrs.maxHp,r:attrs.radius,active:f.type==='chaser',circling:false,lastFire:-Infinity,attrs};
  }
  const enemies=(course.enemies??[]).map(spawnEnemy);
  for(const f of course.towers??[]){
    const reef=course.reefs.find(c=>c.id===f.reefId);if(!reef)continue;
    const d=direction(f.bearing??90);
    enemies.push(spawnEnemy({...f,type:'tower',supportId:reef.id,x:reef.x+d.x*reef.r*.88,z:reef.z+d.z*reef.r*.88,heading:f.bearing??90}));
  }
  let nextEnemy=Math.max(-1,...enemies.map(e=>e.id))+1;
  const repeats=(course.repeatEnemies??[]).filter(f=>f.interval>0).map(f=>({...f,nextAt:f.interval}));
  const delayed=(course.delayedEnemies??[]).filter(f=>Number.isFinite(f.at)&&f.at>=0).slice().sort((a,b)=>a.at-b.at);
  let nextDelayed=0,convoys=0;
  const pursuit=course.pursuit;
  let nextPursuitAt=Number.isFinite(pursuit?.firstAt)&&pursuit.firstAt>=0&&Number.isFinite(pursuit.interval)&&pursuit.interval>0?pursuit.firstAt:Infinity;
  let pursuitWaves=0;
  const lateInterval=Number.isFinite(pursuit?.lateInterval)&&pursuit.lateInterval>0?pursuit.lateInterval:pursuit?.interval;
  const pursuitCount=()=>nextPursuitAt>=(pursuit?.tripleAt??Infinity)?3:2;
  const crewEnemyContacts=new Set();
  const explosions=[],enemyTerrainContacts=new Map(),enemyPairContacts=new Set();
  let time=0,phase='playing',nextShot=0,goal=course.goal??null,goalCreatedAt=-Infinity;
  function hitWall(w,amount){
    if(!walls.includes(w))return false;
    const loss=damage(amount,w.armor);w.hp=Math.max(0,w.hp-loss);
    if(w.hp<=0){walls.splice(walls.indexOf(w),1);explosions.push({id:'wall:'+w.id,kind:'weapon',x:w.x,z:w.z,radius:1.8,startedAt:time,duration:config.blastDuration});sound('explosion',w);}
    return loss>0;
  }
  function blockWalls(body,previous,radius){
    const dx=body.x-previous.x,dz=body.z-previous.z;
    let hit=1;
    for(const w of walls){const t=wallEntry(previous.x,previous.z,dx,dz,w,radius);if(t!==null&&t<hit)hit=t;}
    if(hit<1){const t=Math.max(0,hit-.001);body.x=previous.x+dx*t;body.z=previous.z+dz*t;body.speed=0;}
  }
  function resolveTerrain(body,attributes,oldContacts){
    const impact=body.speed,nextContacts=new Set(),radius=attributes.terrainRadius??attributes.radius;
    function contact(id,nx,nz,depth){
      nextContacts.add(id);
      const fresh=!oldContacts.has(id);
      body.x+=nx*(depth+(fresh ? .16 : 0));body.z+=nz*(depth+(fresh ? .16 : 0));body.speed=0;
      if(fresh&&impact>0){const amount=damage(5+3*impact,attributes.armor);if(body===ship){hullDamage(amount,false);sound('impact',ship);}else body.hp=Math.max(0,body.hp-amount);}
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
  function destructionEffect(id,body,radius){
    const boss=body.type==='boss';
    explosions.push({id,kind:boss?'boss':'ship',x:body.x,z:body.z,radius,heading:body.heading,bodyRadius:body.r,startedAt:time,duration:boss?3.5:config.blastDuration});
    sound(boss?'boss':id==='crew'?'sinking':'explosion',body);
  }
  function detonate(kind,source,hullX=ship.x,hullZ=ship.z){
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
      const radius=kind==='mine'?config.mineBlastRadius:target.attrs.blastRadius;
      const maxDamage=kind==='mine'?config.mineDamage:target.attrs.blastDamage;
      hullDamage(blastDamage(Math.hypot(hullX-target.x,hullZ-target.z),config.radius,radius,maxDamage,config.armor)*(kind==='mine'&&config.juice ? .25 : 1),false);
      sound('explosion',target);
      explosions.push({id:kind==='mine'?target.id:'enemy:'+target.id,kind:kind==='mine'?'mine':'explosive',x:target.x,z:target.z,radius,startedAt:time,duration:config.blastDuration});
      for(const enemy of enemies){
        if(queued.has(enemy))continue;
        enemy.hp=Math.max(0,enemy.hp-blastDamage(Math.hypot(enemy.x-target.x,enemy.z-target.z),enemy.r,radius,maxDamage,enemy.attrs.armor));
        if(enemy.hp<=0)enqueue('enemy',enemy);
      }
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
    for(const w of [...walls]){const dist=wallDistance(s.x,s.z,w);if(dist<=s.blastRadius&&hitWall(w,s.damage*Math.max(0,1-dist/s.blastRadius)))hit=true;}
    for(const e of dead)detonate('enemy',e);
    for(const m of nearbyMines)detonate('mine',m);
    return hit;
  }
  function point(body){return {x:body.x,z:body.z};}
  function at(start,body,t){return {x:start.x+(body.x-start.x)*t,z:start.z+(body.z-start.z)*t};}
  function relativeEntry(a0,a,b0,b,r){
    return segmentCircleEntry(a0.x-b0.x,a0.z-b0.z,(a.x-a0.x)-(b.x-b0.x),(a.z-a0.z)-(b.z-b0.z),{x:0,z:0,r});
  }
  function separateEnemies(){
    const next=new Set();
    for(let i=0;i<enemies.length;i++)for(let j=i+1;j<enemies.length;j++){
      const a=enemies[i],b=enemies[j];if(a.type==='tower'||b.type==='tower')continue;
      const key=a.id+':'+b.id,dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz),r=a.r+b.r;
      if(d<r){
        next.add(key);
        const nx=d>1e-8?dx/d:1,nz=d>1e-8?dz/d:0,depth=(r-d)/2;
        const av=direction(a.heading),bv=direction(b.heading);
        const impact=Math.hypot(av.x*a.speed-bv.x*b.speed,av.z*a.speed-bv.z*b.speed);
        a.x-=nx*depth;a.z-=nz*depth;b.x+=nx*depth;b.z+=nz*depth;a.speed=b.speed=0;
        if(!enemyPairContacts.has(key)&&impact>0){
          a.hp=Math.max(0,a.hp-damage(5+3*impact,a.attrs.armor));
          b.hp=Math.max(0,b.hp-damage(5+3*impact,b.attrs.armor));
        }
      }else if(d<r+.25&&enemyPairContacts.has(key))next.add(key);
    }
    enemyPairContacts.clear();for(const key of next)enemyPairContacts.add(key);
  }
  function clearShot(e){
    return course.reefs.every(c=>(e.type==='tower'&&c.id===e.supportId)||!segmentHitsCircle(e.x,e.z,ship.x-e.x,ship.z-e.z,c));
  }
  function chaseMovement(e){
    if(e.type!=='chaser')return e.attrs;
    if(course.mineRows?.some(row=>Math.abs(row.z-e.z)<19&&mines.some(m=>m.z===row.z)))return e.attrs;
    const lane=course.chaserLanes?.[e.lane];
    return chaserMovementAttributes(e.attrs,Math.hypot(e.x-ship.x,e.z-ship.z),Number.isFinite(lane)?e.x-lane:undefined);
  }
  function enemyInput(e,movement=e.attrs){
    const steer=(target,a=movement,heading)=>pursuitInput(e,target,course,a,heading,mines);
    const gap=mineGapWaypoint(e,ship,course,mines,e.r);
    if(gap)return steer(gap);
    if(e.type!=='cannon'&&e.type!=='chaser'&&e.type!=='boss')return steer(ship,e.attrs);
    const distance=Math.hypot(e.x-ship.x,e.z-ship.z),a=movement;
    if(distance>a.resumeDistance)e.circling=false;
    else if(distance<=a.fireDistance)e.circling=true;
    if(!e.circling){
      const lane=course.chaserLanes?.[e.lane];
      if(e.type==='chaser'&&Number.isFinite(lane)&&distance>20&&Math.abs(ship.z-e.z)>18){
        // Separate approach lanes bypass Chase's center hazards without teleporting.
        const dz=Math.sign(ship.z-e.z)*(Math.abs(lane-e.x)>1?4:12);
        return steer({x:lane,z:e.z+dz},a);
      }
      if(e.type==='chaser'){
        const side=direction(ship.heading+90),offset=(e.lane===0||e.lane===2?-1:e.lane===1||e.lane===3?1:e.id%2===0?-1:1)*1.8;
        return steer({x:ship.x+side.x*offset,z:ship.z+side.z*offset},a);
      }
      return steer(ship,a);
    }
    // Tangent at the desired radius, angle inward when too far and outward when too close.
    const bearing=Math.atan2(ship.x-e.x,e.z-ship.z)*180/Math.PI;
    const tangent=clamp(90-(distance-a.standOff)*14,30,150);
    const desired=normalize(bearing+(e.id%2===0?1:-1)*tangent);
    return steer(ship,a,desired);
  }
  function surfaceShot(e,x,z,offset){
    const a=e.attrs;
    e.lastFire=time;sound('cannon',e);
    shots.push({id:++nextShot,owner:'enemy:'+e.id,faction:'enemy',sourceEnemyId:e.id,color:'#c74c40',
      x:e.x+x*offset,z:e.z+z*offset,dx:x,dz:z,speed:a.shotSpeed,damage:a.shotDamage,remaining:a.shotRange});
  }
  function bossFire(e){
    const a=e.attrs;
    if(!e.active||shots.length>=100)return;
    if(!e.salvo||e.salvo.left===0){
      const dx=ship.x-e.x,dz=ship.z-e.z,d=Math.hypot(dx,dz);
      if(d>a.fireDistance||d<=e.r+.1||!clearShot(e)||time-e.lastFire<a.reload-1e-8)return;
      e.salvo={left:a.salvoCount,nextAt:time,dx:dx/d,dz:dz/d};
    }
    const salvo=e.salvo;
    if(time+1e-8<salvo.nextAt)return;
    surfaceShot(e,salvo.dx,salvo.dz,e.r+.1);
    salvo.left--;salvo.nextAt+=a.salvoInterval;
  }
  function enemyFire(e){
    if(e.type==='supply')return;
    if(e.type==='boss'){bossFire(e);return;}
    const a=e.attrs,dx=ship.x-e.x,dz=ship.z-e.z,d=Math.hypot(dx,dz);
    if((e.type!=='cannon'&&e.type!=='chaser'&&e.type!=='tower')||!e.active||d>a.fireDistance||d===0||
      !clearShot(e)||time-e.lastFire<a.reload-1e-8||shots.length>=100)return;
    const x=dx/d,z=dz/d;
    let offset=e.r+.1;
    if(e.type==='tower'){
      const reef=course.reefs.find(c=>c.id===e.supportId);
      if(reef){
        const px=e.x-reef.x,pz=e.z-reef.z,b=px*x+pz*z,c=px*px+pz*pz-reef.r*reef.r;
        offset=Math.max(offset,-b+Math.sqrt(Math.max(0,b*b-c))+.1);
      }
      e.heading=normalize(Math.atan2(dx,-dz)*180/Math.PI);
    }
    if(offset>=d)return;
    surfaceShot(e,x,z,offset);
  }
  function step(input,dt=1/30) {
    if(phase!=='playing')return;
    time+=dt;
    if(ship.hp>0)ship.hp=Math.min(ship.maxHp,ship.hp+(config.regeneration??0)*dt);
    ship.juiceRemaining=Math.max(0,ship.juiceRemaining-dt);
    if(ship.juiceRemaining<1e-8)ship.juiceRemaining=0;
    for(let i=beams.length-1;i>=0;i--)if(time-beams[i].startedAt>=beams[i].duration)beams.splice(i,1);
    for(const e of [...enemies])if(e.burn){
      const b=e.burn;while(b.next<=Math.min(time,b.expires)+1e-8&&e.hp>0){e.hp=Math.max(0,e.hp-b.stacks);b.next+=1;}
      if(e.hp<=0)detonate('enemy',e);else if(time>=b.expires-1e-8)delete e.burn;
    }
    for(const f of repeats)while(time+1e-8>=f.nextAt){
      enemies.push(spawnEnemy({...f.spawn,id:nextEnemy++}));f.nextAt+=f.interval;
    }
    for(let i=explosions.length-1;i>=0;i--)if(time-explosions[i].startedAt>=explosions[i].duration)explosions.splice(i,1);
    const previous=point(ship),enemyPrevious=new Map(enemies.map(e=>[e,point(e)]));
    moveShip(ship,input,dt,ship.juiceRemaining>0?{...config,maxSpeed:config.maxSpeed*2.5,acceleration:config.acceleration*2.5}:config);blockWalls(ship,previous,config.terrainRadius??config.radius);resolveTerrain(ship,config,contacts);
    for(const e of enemies){
      if(e.type==='supply'){
        const d=direction(e.heading);e.speed=e.attrs.maxSpeed;e.x+=d.x*e.speed*dt;e.z+=d.z*e.speed*dt;continue;
      }
      if(Math.hypot(e.x-ship.x,e.z-ship.z)<=e.attrs.activationRadius)e.active=true;
      if(!e.active||e.type==='tower')continue;
      const movement=chaseMovement(e);moveShip(e,enemyInput(e,movement),dt,movement);blockWalls(e,enemyPrevious.get(e),e.r);
      if(!enemyTerrainContacts.has(e))enemyTerrainContacts.set(e,new Set());
      resolveTerrain(e,e.attrs,enemyTerrainContacts.get(e));
    }
    separateEnemies();
    // Pair separation must not push an enemy inside solid terrain or the walls.
    for(const e of enemies){
      if(e.type==='tower'||e.type==='supply')continue;
      if(!enemyTerrainContacts.has(e))enemyTerrainContacts.set(e,new Set());
      resolveTerrain(e,e.attrs,enemyTerrainContacts.get(e));
    }
    for(const e of [...enemies])if(e.hp<=0)detonate('enemy',e);
    const hullDx=ship.x-previous.x,hullDz=ship.z-previous.z;
    const mineContacts=mines.map(mine=>({mine,t:segmentCircleEntry(previous.x,previous.z,hullDx,hullDz,{...mine,r:mine.r+config.radius})}))
      .filter(contact=>contact.t!==null).sort((a,b)=>a.t-b.t);
    for(const {mine,t} of mineContacts)if(mines.includes(mine)){
      if(config.juice&&ship.hp>0)ship.juiceRemaining=15;
      detonate('mine',mine,previous.x+hullDx*t,previous.z+hullDz*t);
    }
    for(const e of [...enemies]){
      if(!enemies.includes(e)||e.type==='tower')continue;
      const start=enemyPrevious.get(e),dx=e.x-start.x,dz=e.z-start.z;
      const hits=mines.map(mine=>({mine,t:segmentCircleEntry(start.x,start.z,dx,dz,{...mine,r:mine.r+e.r})}))
        .filter(contact=>contact.t!==null).sort((a,b)=>a.t-b.t);
      const first=hits[0];
      if(first){Object.assign(e,at(start,e,first.t));detonate('mine',first.mine);}
    }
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
      const sv=direction(ship.heading),ev=direction(e.heading);
      const impact=Math.hypot(sv.x*ship.speed-ev.x*e.speed,sv.z*ship.speed-ev.z*e.speed);
      ship.x-=nx*depth;ship.z-=nz*depth;e.x+=nx*depth;e.z+=nz*depth;
      ship.speed=e.speed=0;
      if(!crewEnemyContacts.has(e.id)&&impact>0){
        hullDamage(damage(5+3*impact,config.armor),false);sound('impact',ship);
        e.hp=Math.max(0,e.hp-damage(5+3*impact,e.attrs.armor));
      }
      crewEnemyContacts.add(e.id);
      resolveTerrain(ship,config,contacts);resolveTerrain(e,e.attrs,enemyTerrainContacts.get(e));
      if(e.hp<=0)detonate('enemy',e);
    }
    for(const id of crewEnemyContacts)if(!enemies.some(e=>e.id===id&&Math.hypot(e.x-ship.x,e.z-ship.z)<config.radius+e.r+.25))crewEnemyContacts.delete(id);
    for(let i=shots.length-1;i>=0;i--){
      const s=shots[i];
      if(isHarpoon(s.kind)){stepHarpoon(s,i,dt,enemyPrevious);continue;}
      if(s.kind==='mortar'){
        const distance=Math.min(s.remaining,s.speed*dt);
        s.x+=s.dx*distance;s.z+=s.dz*distance;s.remaining-=distance;
        const progress=clamp(1-s.remaining/s.range,0,1);s.height=4*s.peak*progress*(1-progress);
        if(s.remaining<=1e-8){
          const hit=s.x>=course.left&&s.x<=course.right&&s.z>=course.end&&s.z<=course.start&&weaponSplash(s,enemyPrevious,dt>0?Math.min(1,distance/(s.speed*dt)):0);
          finishShot(i,hit);
        }
        continue;
      }
      if(s.kind==='torpedo'){
        const start=point(s),travel=Math.min(dt,s.ttl),fraction=dt>0?travel/dt:0,w=s.profile;
        moveShip(s,s.controlUntil>time?s.input:{x:0,y:0},travel,w);
        const dx=s.x-start.x,dz=s.z-start.z;
        let hit=null;
        function check(t){if(t!==null&&t>=0&&t<=1&&(hit===null||t<hit))hit=t;}
        for(const wall of walls)check(wallEntry(start.x,start.z,dx,dz,wall,w.radius));
        for(const reef of course.reefs)check(segmentCircleEntry(start.x,start.z,dx,dz,{...reef,r:reef.r+w.radius}));
        for(const mine of mines)check(segmentCircleEntry(start.x,start.z,dx,dz,{...mine,r:mine.r+w.radius}));
        for(const e of enemies){
          const p=enemyPrevious.get(e)??e;
          check(relativeEntry(start,s,p,at(p,e,fraction),e.r+w.radius));
        }
        // First intersection with the center's inset navigable rectangle.
        if(start.x<course.left+w.radius||start.x>course.right-w.radius||start.z<course.end+w.radius||start.z>course.start-w.radius)check(0);
        if(s.x<course.left+w.radius)check((course.left+w.radius-start.x)/dx);
        if(s.x>course.right-w.radius)check((course.right-w.radius-start.x)/dx);
        if(s.z<course.end+w.radius)check((course.end+w.radius-start.z)/dz);
        if(s.z>course.start-w.radius)check((course.start-w.radius-start.z)/dz);
        s.ttl-=travel;
        if(hit!==null){
          s.x=start.x+dx*hit;s.z=start.z+dz*hit;finishShot(i,weaponSplash(s,enemyPrevious,hit*fraction));
        }else if(s.ttl<=1e-8)finishShot(i);
        continue;
      }
      const distance=Math.min(s.remaining,s.speed*dt),dx=s.dx*distance,dz=s.dz*distance;
      let hit=null;
      for(const w of walls){const t=wallEntry(s.x,s.z,dx,dz,w);if(t!==null&&(!hit||t<hit.t))hit={t,wall:w};}
      for(const reef of course.reefs){
        const t=segmentCircleEntry(s.x,s.z,dx,dz,reef);
        if(t!==null&&(!hit||t<hit.t))hit={t};
      }
      for(const mine of mines){
        const t=segmentCircleEntry(s.x,s.z,dx,dz,mine);
        if(t!==null&&(!hit||t<hit.t))hit={t,mine};
      }
      const travelFraction=dt>0?Math.min(1,distance/(s.speed*dt)):0;
      for(const enemy of enemies){
        if(s.sourceEnemyId===enemy.id)continue;
        const start=enemyPrevious.get(enemy),end=at(start,enemy,travelFraction);
        const t=relativeEntry(s,{x:s.x+dx,z:s.z+dz},start,end,enemy.r);
        if(t!==null&&(!hit||t<hit.t))hit={t,enemy,enemyTime:t*travelFraction};
      }
      if(s.faction==='enemy'){
        const t=relativeEntry(s,{x:s.x+dx,z:s.z+dz},previous,at(previous,ship,travelFraction),config.radius);
        if(t!==null&&(!hit||t<hit.t))hit={t,crew:true};
      }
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
    statistics.distance+=Math.hypot(ship.x-previous.x,ship.z-previous.z);
    if(ship.hp>0){
      for(let i=pickups.length-1;i>=0;i--){const p=pickups[i];if(segmentCircleEntry(previous.x,previous.z,ship.x-previous.x,ship.z-previous.z,{...p,r:p.r+config.radius})!==null&&!walls.some(w=>wallEntry(ship.x,ship.z,p.x-ship.x,p.z-ship.z,w)!==null)){collect(p);}}
      for(const e of enemies)enemyFire(e);
    }
    for(const e of enemyTerrainContacts.keys())if(!enemies.includes(e))enemyTerrainContacts.delete(e);
    if(ship.hp<=0){destructionEffect('crew',ship,2.6);phase='failed';}
    else if(goal&&time>goalCreatedAt+1e-8&&Math.hypot(ship.x-goal.x,ship.z-goal.z)<=goal.r)phase='won';
    for(let i=enemies.length-1;i>=0;i--){const e=enemies[i];if(e.type==='supply'&&(e.heading===90?e.x>=course.right-1:e.x<=course.left+1))enemies.splice(i,1);}
    if(phase==='playing'){
      if(course.convoyInterval>0&&!goal)while(convoys<2&&time+1e-8>=course.convoyInterval*(convoys+1)){
        const east=convoys===0;enemies.push(spawnEnemy({id:nextEnemy++,type:'supply',x:east?course.left+1:course.right-1,z:course.end+8,heading:east?90:270,cargo:east?'upgrade':'repair'}));convoys++;
      }
      while(nextDelayed<delayed.length&&time+1e-8>=delayed[nextDelayed].at){
        enemies.push(spawnEnemy({...delayed[nextDelayed++].spawn,id:nextEnemy++}));
      }
      while(time+1e-8>=nextPursuitAt){
        const formation=chaserWave(nextPursuitAt).map(f=>f.spawn);
        if(pursuitCount()===3)formation.push({type:'chaser',x:0,z:0,heading:0,lane:2+pursuitWaves%2});
        for(const spawn of formation)enemies.push(spawnEnemy({...spawn,id:nextEnemy++,pursuitWave:pursuitWaves+1}));
        pursuitWaves++;nextPursuitAt+=(pursuitCount()===3?lateInterval:pursuit.interval);
      }
    }
  }
  function obstructed(x,z,tx,tz,pad=0){
    const dx=tx-x,dz=tz-z;
    return course.reefs.some(r=>segmentCircleEntry(x,z,dx,dz,{...r,r:r.r+pad})!==null)||walls.some(w=>wallEntry(x,z,dx,dz,w,pad)!==null);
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
    if(guided&&s.controlUntil>time){
      const input=s.input,len=Math.hypot(input.x,input.y);
      if(len>.06){const target=normalize(Math.atan2(input.x,input.y)*180/Math.PI),error=((target-s.heading+540)%360)-180;s.heading=normalize(s.heading+clamp(error,-w.turnSpeed*dt,w.turnSpeed*dt));}
    }
    const d=direction(s.heading),travel=Math.min(w.maxShotSpeed*dt,guided?Math.max(0,s.ttl)*w.maxShotSpeed:s.remaining);
    let dx=d.x*travel,dz=d.z*travel;
    let hit=null;
    function check(t,target){if(t!==null&&t>=0&&t<=1&&(!hit||t<hit.t))hit={t,...target};}
    for(const wall of walls)check(wallEntry(s.x,s.z,dx,dz,wall),{wall});
    for(const reef of course.reefs)check(segmentCircleEntry(s.x,s.z,dx,dz,reef),{});
    for(const mine of mines)check(segmentCircleEntry(s.x,s.z,dx,dz,mine),{mine});
    for(const e of enemies){const start=previous.get(e)??e;check(relativeEntry(s,{x:s.x+dx,z:s.z+dz},start,e,e.r),{enemy:e});}
    for(const p of pickups)check(segmentCircleEntry(s.x,s.z,dx,dz,p),{pickup:p});
    if(s.x+dx<course.left)check((course.left-s.x)/dx,{});
    if(s.x+dx>course.right)check((course.right-s.x)/dx,{});
    if(s.z+dz<course.end)check((course.end-s.z)/dz,{});
    if(s.z+dz>course.start)check((course.start-s.z)/dz,{});
    // Guided shot cannot exceed the leash radius around the moving hull.
    if(guided){
      const ox=s.x-ship.x,oz=s.z-ship.z,a=dx*dx+dz*dz,b=ox*dx+oz*dz,c=ox*ox+oz*oz-w.maxRange*w.maxRange;
      if(c>=0)check(0,{});else if(a>0&&Math.hypot(ox+dx,oz+dz)>w.maxRange)check((-b+Math.sqrt(Math.max(0,b*b-a*c)))/a,{});
    }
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
    if(phase!=='playing'||!s||!Number.isFinite(x)||!Number.isFinite(y))return false;
    s.input={x:clamp(x,-1,1),y:clamp(y,-1,1)};s.controlUntil=time+.5;return true;
  }
  function clearTorpedoInput(owner){
    for(const s of shots)if((s.kind==='torpedo'||s.kind==='harpoon-ii')&&(owner===undefined||s.owner===owner)){s.input={x:0,y:0};s.controlUntil=0;}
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
    beams.push({id:++nextShot,owner,color,x,z,dx,dz,charge:clamp(power,0,1),startedAt:time,duration:.35});
    const stats=gunnerStats(owner);stats.fired++;stats[hit?'hits':'misses']++;
    lastFire.set(owner,time);sound('laser',ship);return true;
  }
  function fire(owner,color,angle,power,type='mortar') {
    if(type!=='cannon'&&!Object.hasOwn(specialWeapons,type))type='mortar';
    const w=weaponProfile(type,config,owner),mortar=type==='mortar'||type==='heavy-mortar';
    const count=mortar&&w.salvoCount===3?3:1;
    if(phase!=='playing'||ship.hp<=0||!Number.isFinite(angle)||!Number.isFinite(power)||power<=0||
        time-(lastFire.get(owner)??-Infinity)<w.reload-1e-8||(type!=='laser'&&shots.length+count>100)||activeTorpedo(owner)||activeHarpoon(owner)) return false;
    if(type==='laser')return fireLaser(owner,color,angle,power,w);
    const offset=config.radius+.1,d=direction(angle),parameters=shotParameters(power,w);
    const trajectories=mortar?mortarSalvo(angle,power,w,offset):[{dx:d.x,dz:d.z,...parameters}];
    if(!isHarpoon(type))lastFire.set(owner,time);sound(type==='rapid'?'rapid':type==='torpedo'?'torpedo':'cannon',ship);
    for(const {dx,dz,speed,range} of trajectories){
      const shot={id:++nextShot,owner,color,faction:'crew',x:ship.x+dx*offset,z:ship.z+dz*offset,dx,dz,speed,damage:w.shotDamage,burn:!!w.burn,remaining:range};
      if(type==='torpedo')Object.assign(shot,{kind:type,heading:normalize(angle),speed:w.minShotSpeed,ttl:w.lifetime,blastRadius:w.blastRadius,
        input:{x:0,y:1},controlUntil:time+.5,profile:w,r:w.radius});
      if(mortar)Object.assign(shot,{kind:'mortar',range,peak:w.peak,height:0,blastRadius:w.blastRadius});
      if(type==='rapid')shot.kind=type;
      if(isHarpoon(type))Object.assign(shot,{kind:type,x:ship.x,z:ship.z,heading:normalize(angle),profile:w,ttl:w.lifetime??1,input:{x:0,y:0},controlUntil:0});
      shots.push(shot);gunnerStats(owner).fired++;
    }
    return true;
  }

  function weaponStatus(owner,type='mortar'){
    const w=weaponProfile(type,config,owner),remaining=Math.max(0,w.reload-(time-(lastFire.get(owner)??-Infinity)));
    const status={name:w.name,damage:w.shotDamage,minSpeed:w.minShotSpeed,maxSpeed:w.maxShotSpeed,reload:w.reload,remaining:remaining<1e-8?0:remaining};
    if(type!=='cannon'){status.type=type==='heavy-mortar'?'mortar':type;if(w.blastRadius)status.blastRadius=w.blastRadius;if(w.salvoCount===3)status.salvoCount=3;if(type==='laser'){status.chargeTime=w.chargeTime;status.range=w.maxRange;}}
    const harpoon=activeHarpoon(owner);
    if(isHarpoon(type)){status.range=w.maxRange;status.active=!!harpoon;status.retrieving=harpoon?.pickupId!==undefined;if(harpoon){status.remaining=w.reload;if(type==='harpoon-ii'&&!status.retrieving)status.guided={id:harpoon.id,heading:harpoon.heading,speed:harpoon.speed,remaining:harpoon.ttl,input:harpoon.controlUntil>time?{...harpoon.input}:{x:0,y:0}};}}
    const torpedo=activeTorpedo(owner);
    if(torpedo)status.torpedo={id:torpedo.id,heading:torpedo.heading,speed:torpedo.speed,remaining:torpedo.ttl,input:torpedo.controlUntil>time?{...torpedo.input}:{x:0,y:0}};
    return status;
  }
  return {ship,soundEvents:sounds,shots,beams,mines,enemies,explosions,pickups,walls,obstructed,report,get collected(){return collected},get gold(){return gold},get repairs(){return repairs},step,fire,weaponStatus,steerTorpedo,clearTorpedoInput,
    launchTorpedo:(owner,color)=>fire(owner,color,ship.heading,1,'torpedo'),course,get pursuit(){return phase==='playing'&&Number.isFinite(nextPursuitAt)?{remaining:Math.max(0,nextPursuitAt-time),count:pursuitCount()}:null},get goal(){return goal},get objective(){return course.encounter==='battle'&&!goal?'defeat-boss':goal?'reach-goal':null},get time(){return time},get phase(){return phase},config};
}
