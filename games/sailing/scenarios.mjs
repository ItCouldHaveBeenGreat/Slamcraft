import {createEncounter} from './model.mjs';
import {defaults} from './attributes.mjs';
import {battleMap,minefieldMap,courseFor,enclosureWalls} from './courses.mjs';

export const scenarios=Object.freeze([
  Object.freeze({id:'dev-harpoon',name:'Harpooner — retrieval',title:'Harpoon test',role:'harpooner',description:'Retrieve upgrade boxes, gold and repair crates; hit an enemy.'}),
  Object.freeze({id:'dev-harpoon-ii',name:'Harpooner — Mark II',title:'Guided harpoon test',role:'harpooner',description:'Aim, launch, steer and reel in cargo.'}),
  Object.freeze({id:'dev-enclosure',name:'Gunner — armored enclosure',title:'Armored enclosure',role:'gunner-1',description:'Destroy an armored wall; the harpoon bot retrieves the loot through the breach.'}),
  Object.freeze({id:'dev-minefield',name:'Helm — Minefield',title:'Minefield',role:'helm',description:'Navigate seven mine barriers or let mortar bots make a safe passage.'}),
  Object.freeze({id:'dev-voyage',name:'Voyage transitions',title:'Voyage test',role:'helm',description:'Preview the intro, captain’s log, draft and final victory in two short test encounters.'}),
  Object.freeze({id:'dev-upgrades',name:'Helm — upgrade draft',title:'Upgrade draft',role:'helm',description:'Collect two tokens and immediately draft three upgrades; continue into Battle.'}),
  Object.freeze({id:'dev-upgrades-gunner',name:'Gunner — upgrade draft',title:'Gunner upgrade draft',role:'gunner-1',description:'Draft three upgrades, then try the upgraded weapon in Battle.'}),
  Object.freeze({id:'dev-gunner',name:'Gunner — stationary ship',title:'Gunner test',role:'gunner-1',description:'Open water, fixed heading, real aim and mortar fire.'}),
  Object.freeze({id:'dev-mines',name:'Gunner — sea mines',title:'Sea mine test',role:'gunner-1',description:'Lob mortar shells at mines at different ranges, including a three-mine cluster. A nearby blast can damage your ship.'}),
  Object.freeze({id:'dev-attacker',name:'Gunner — explosive attacker',title:'Attacker test',role:'gunner-1',description:'Destroy incoming explosive ships. A new one arrives every 20 seconds.'}),
  Object.freeze({id:'dev-cannon',name:'Gunner — cannon attacker',title:'Cannon attacker test',role:'gunner-1',description:'Destroy a cannon ship before it sinks you.'}),
  Object.freeze({id:'dev-cannon-helm',name:'Helm — cannon attacker',title:'Dodge cannon fire',role:'helm',description:'Steer around slow incoming cannonballs.'}),
  Object.freeze({id:'dev-chasers',name:'Helm — chasers',title:'Chaser test',role:'helm',description:'Sail north. First pursuit wave arrives after five seconds, then every 20; no gunner bots.'}),
  Object.freeze({id:'dev-bots',name:'Helm — gunner bots',title:'Gunner bot test',role:'helm',description:'Watch three bot gunners defend the ship against approaching enemies.'}),
  Object.freeze({id:'dev-torpedo',name:'Gunner — guided torpedo',title:'Torpedo test',role:'gunner-1',description:'Press Launch, then steer into clustered ships.'}),
  Object.freeze({id:'dev-laser',name:'Gunner — charge laser',title:'Charge laser test',role:'gunner-1',description:'Pull back, charge for up to two seconds, then release through lined-up targets.'}),
  Object.freeze({id:'dev-juice',name:'Helm — The Juice is Loose',title:'Mine boost and regeneration',role:'helm',description:'Strike mines for stacking 15-second speed boosts; test passive hull recovery.'}),
  Object.freeze({id:'dev-ramming',name:'Helm — ramming',title:'Ramming upgrades test',role:'helm',description:'Build speed through spaced mines, then ram stationary ships with Hard Headed and Need for Speed.'}),
  Object.freeze({id:'dev-rapid',name:'Gunner — rapid-fire gun',title:'Rapid-fire test',role:'gunner-1',description:'Point and hold to fire at ships without pulling back.'}),
  Object.freeze({id:'dev-triple-mortar',name:'Gunner — triple mortar',title:'Triple mortar',role:'gunner-1',description:'Fire three closely clustered shells with double reload.'}),
  Object.freeze({id:'dev-mine-mortar',name:'Gunner — Mine Layer',title:'Mine Layer test',role:'gunner-1',description:'Deploy mines in open water or hit ships directly. Mines can damage your own ship.'}),
  Object.freeze({id:'dev-mortar',name:'Gunner — mortar',title:'Mortar test',role:'gunner-1',description:'Lob shells over an island into a cluster of enemy ships.'}),
  Object.freeze({id:'dev-battle',name:'Helm — Battle',title:'Battle',role:'helm',description:'Dodge boss salvos while three mortar bots attack, then sail to the wreck site.'}),
  Object.freeze({id:'dev-tower',name:'Gunner — island tower',title:'Island tower test',role:'gunner-1',description:'Destroy a long-range island cannon with your mortar.'}),
]);
const gunnerCourse=Object.freeze({left:-50,right:50,start:50,end:-50,goal:null,reefs:[],mines:[]});
const mineCourse=Object.freeze({...gunnerCourse,mines:[
  {id:0,x:0,z:-3.5},{id:1,x:8,z:-6},{id:2,x:-10,z:-4},{id:3,x:4,z:8},{id:4,x:-4,z:9},{id:5,x:10.5,z:-6},{id:6,x:13,z:-6},
]});
const attacker={id:0,type:'explosive',x:-10,z:-16,heading:120,attributes:{activationRadius:22}};
const attackerCourse=Object.freeze({...gunnerCourse,enemies:[attacker],repeatEnemies:[{interval:20,spawn:attacker}]});
const cannonCourse=Object.freeze({...gunnerCourse,enemies:[{id:0,type:'cannon',x:-10,z:-14,heading:120}]});
const chaserCourse=Object.freeze({...gunnerCourse,left:-18,right:18,start:4,end:-160,goal:{x:0,z:-150,r:3},pursuit:{firstAt:5,interval:20,tripleAt:45}});
const botsCourse=Object.freeze({...gunnerCourse,gunnerBots:true,enemies:[
  {id:0,type:'cannon',x:-10,z:-14,heading:120},
  {id:1,type:'explosive',x:9,z:-12,heading:220},
  {id:2,type:'cannon',x:13,z:8,heading:300},
]});
const stationary=(id,x,z)=>({id,type:'cannon',x,z,heading:180,attributes:{activationRadius:0}});
const torpedoCourse=Object.freeze({...gunnerCourse,weaponsByRole:{'gunner-1':'torpedo'},enemies:[
  stationary(0,0,-13),stationary(1,-2.7,-13),stationary(2,2.7,-13),stationary(3,10,-7),
]});
const rapidCourse=Object.freeze({...gunnerCourse,weaponsByRole:{'gunner-1':'rapid'},enemies:[
  stationary(0,-8,-10),stationary(1,11,-9),{id:2,type:'cannon',x:0,z:-16,heading:180},
]});
const laserCourse=Object.freeze({...gunnerCourse,weaponsByRole:{'gunner-1':'laser'},enemies:[
 stationary(0,0,-5),stationary(1,0,-10),stationary(2,0,-15),stationary(3,5,-9),
],mines:[{id:0,x:0,z:-20}]});
const juiceCourse=Object.freeze({...gunnerCourse,mines:[{id:0,x:0,z:-6},{id:1,x:0,z:-20},{id:2,x:10,z:-30}]});
const ramCourse={...gunnerCourse,end:-100,mines:[{id:0,x:0,z:-6},{id:1,x:0,z:-14},{id:2,x:0,z:-22}],enemies:[stationary(0,0,-44),stationary(1,12,-44),stationary(2,-12,-44)]};
const mortarCourse=Object.freeze({...gunnerCourse,weaponsByRole:{'gunner-1':'mortar'},reefs:[{id:0,x:0,z:-7,r:2,kind:'palm'}],enemies:[
  stationary(0,0,-14),stationary(1,2.7,-14),stationary(2,-2.7,-14),
]});
const towerCourse=Object.freeze({...gunnerCourse,weaponsByRole:{'gunner-1':'mortar'},reefs:[{id:0,x:0,z:-19,r:3,kind:'rock'}],towers:[{id:0,reefId:0,bearing:180}]});
const harpoonCourse={...gunnerCourse,startHp:70,pickups:[{id:0,x:0,z:-9},{id:1,x:8,z:-6,kind:'gold'},{id:2,x:-7,z:-6,kind:'repair'}],enemies:[stationary(0,9,0)]};
const enclosureCourse={...gunnerCourse,harpoonBots:true,gunnerBots:false,walls:enclosureWalls(0,-10),pickups:[{id:0,x:0,z:-10}]};
const mineMortarCourse={...gunnerCourse,weaponsByRole:{'gunner-1':'mortar'},enemies:[stationary(0,0,-14),stationary(1,7,-12),stationary(2,-10,-8)]};
const scenarioCourses={'dev-ramming':ramCourse,'dev-mine-mortar':mineMortarCourse,'dev-harpoon':harpoonCourse,'dev-harpoon-ii':{...harpoonCourse,weaponsByRole:{harpooner:'harpoon-ii'}},'dev-enclosure':enclosureCourse,'dev-laser':laserCourse,'dev-juice':juiceCourse,'dev-minefield':minefieldMap,'dev-battle':{...battleMap,pickups:[]},'dev-torpedo':torpedoCourse,'dev-rapid':rapidCourse,'dev-mortar':mortarCourse,'dev-triple-mortar':mortarCourse,'dev-tower':towerCourse,'dev-gunner':gunnerCourse,'dev-mines':mineCourse,'dev-attacker':attackerCourse,'dev-cannon':cannonCourse,'dev-cannon-helm':cannonCourse,'dev-chasers':chaserCourse,'dev-bots':botsCourse};
// The fixture catalog configures the same authoritative room, not a parallel simulation.
export function scenarioRoomOptions(mode,scenario){
  const countdownMs=mode==='dev-voyage'?2000:scenario?0:5000;
  if(mode==='dev-voyage'||scenario?.id.startsWith('dev-upgrades')){
    const voyage=mode==='dev-voyage';
    return {countdownMs,progression:true,itineraries:{chase:['chase','battle']},debriefMs:voyage?3500:0,
      encounterFactory:(encounter,config,round)=>createEncounter(config,voyage||round===1?
        {...gunnerCourse,gunnerBots:true,goal:{x:0,z:0,r:3},pickups:voyage?[{id:0,x:0,z:0},...Array.from({length:5},(_,id)=>({id:'gold:'+id,x:0,z:0,kind:'gold'}))]:[{id:0,x:0,z:0},{id:1,x:1,z:0}]}:courseFor(encounter))};
  }
  if(!scenario)return {countdownMs};
  const overrides={
    'dev-juice':{juice:true,regeneration:1},
    'dev-ramming':{juice:true,hardHeaded:true,needForSpeed:true},
    'dev-mine-mortar':{weaponOverrides:{mortar:{mineLayer:true}}},
    'dev-minefield':{sight:14},
    'dev-triple-mortar':{weaponOverrides:{mortar:{salvoCount:3,salvoSpread:.8,reload:7}}},
  };
  return {countdownMs,encounterFactory:()=>createEncounter(overrides[mode]?{...defaults,...overrides[mode]}:defaults,scenarioCourses[scenario.id])};
}
