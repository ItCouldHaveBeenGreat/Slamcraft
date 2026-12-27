import {explosiveDefaults,cannonDefaults,chaserDefaults,bossDefaults,towerDefaults} from './attributes.mjs';
import {chaserWave} from './courses.mjs';
import {clamp,normalize,direction,segmentHitsCircle} from './geometry.mjs';
import {pursuitInput,mineGapWaypoint,chaserMovementAttributes} from './navigation.mjs';

// Owns enemy creation, scheduled arrivals, navigation policy and attack decisions.
// The encounter controls movement/collision order and resolves resulting damage.
export function createEnemyDirector(world,fireEnemy){
  const {course,ship,shots,mines}=world;
  function spawnEnemy(f){
    const attrs={...(f.type==='supply'?{...cannonDefaults,maxHp:60,armor:0,maxSpeed:2.5,activationRadius:0}:f.type==='boss'?bossDefaults:f.type==='tower'?towerDefaults:f.type==='chaser'?chaserDefaults:f.type==='cannon'?cannonDefaults:explosiveDefaults),...f.attributes};
    return {id:f.id,type:f.type??'explosive',supportId:f.supportId,cargo:f.cargo,lane:f.lane,pursuitWave:f.pursuitWave,x:f.x,z:f.z,heading:f.heading??180,speed:0,
      hp:attrs.maxHp,maxHp:attrs.maxHp,r:attrs.radius,active:f.type==='chaser',circling:false,lastFire:-Infinity,attrs};
  }
  const enemies=world.enemies;
  enemies.push(...(course.enemies??[]).map(spawnEnemy));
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
  function bossFire(e){
    const a=e.attrs;
    if(!e.active||shots.length>=100)return;
    if(!e.salvo||e.salvo.left===0){
      const dx=ship.x-e.x,dz=ship.z-e.z,d=Math.hypot(dx,dz);
      if(d>a.fireDistance||d<=e.r+.1||!clearShot(e)||world.time-e.lastFire<a.reload-1e-8)return;
      e.salvo={left:a.salvoCount,nextAt:world.time,dx:dx/d,dz:dz/d};
    }
    const salvo=e.salvo;
    if(world.time+1e-8<salvo.nextAt)return;
    fireEnemy(e,salvo.dx,salvo.dz,e.r+.1);
    salvo.left--;salvo.nextAt+=a.salvoInterval;
  }
  function enemyFire(e){
    if(e.type==='supply')return;
    if(e.type==='boss'){bossFire(e);return;}
    const a=e.attrs,dx=ship.x-e.x,dz=ship.z-e.z,d=Math.hypot(dx,dz);
    if((e.type!=='cannon'&&e.type!=='chaser'&&e.type!=='tower')||!e.active||d>a.fireDistance||d===0||
      !clearShot(e)||world.time-e.lastFire<a.reload-1e-8||shots.length>=100)return;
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
    fireEnemy(e,x,z,offset);
  }
  function beforeMovement(){
    for(const f of repeats)while(world.time+1e-8>=f.nextAt){
      enemies.push(spawnEnemy({...f.spawn,id:nextEnemy++}));f.nextAt+=f.interval;
    }
  }
  function afterResolution(){
    for(let i=enemies.length-1;i>=0;i--){const e=enemies[i];if(e.type==='supply'&&(e.heading===90?e.x>=course.right-1:e.x<=course.left+1))enemies.splice(i,1);}
    if(world.phase==='playing'){
      if(course.convoyInterval>0&&!world.goal)while(convoys<2&&world.time+1e-8>=course.convoyInterval*(convoys+1)){
        const east=convoys===0;enemies.push(spawnEnemy({id:nextEnemy++,type:'supply',x:east?course.left+1:course.right-1,z:course.end+8,heading:east?90:270,cargo:east?'upgrade':'repair'}));convoys++;
      }
      while(nextDelayed<delayed.length&&world.time+1e-8>=delayed[nextDelayed].at){
        enemies.push(spawnEnemy({...delayed[nextDelayed++].spawn,id:nextEnemy++}));
      }
      while(world.time+1e-8>=nextPursuitAt){
        const formation=chaserWave(nextPursuitAt).map(f=>f.spawn);
        if(pursuitCount()===3)formation.push({type:'chaser',x:0,z:0,heading:0,lane:2+pursuitWaves%2});
        for(const spawn of formation)enemies.push(spawnEnemy({...spawn,id:nextEnemy++,pursuitWave:pursuitWaves+1}));
        pursuitWaves++;nextPursuitAt+=(pursuitCount()===3?lateInterval:pursuit.interval);
      }
    }
  }
  function pursuitStatus(){
    return world.phase==='playing'&&Number.isFinite(nextPursuitAt)?{remaining:Math.max(0,nextPursuitAt-world.time),count:pursuitCount()}:null;
  }
  return {beforeMovement,afterResolution,chaseMovement,enemyInput,enemyFire,pursuitStatus};
}
