import {defaults} from './model.mjs';

const card=(id,name,description,effect,eligible=()=>true)=>({id,name,description,effect,eligible});
const mul=(key,factor)=>s=>{s.mods[key]=(s.mods[key]??1)*factor;};
const branch=(id,name,description)=>card(id,name,description,s=>{s.weapon=id;},(s,bot)=>s.weapon==='mortar'&&(!bot||id==='heavy-mortar'));
const durabilityCards=[
  card('reinforced-hull','Reinforced hull','+20 maximum HP for the shared ship',s=>{s.durability.maxHp+=20;}),
  card('iron-bands','Iron bands','+1 flat armor for the shared ship',s=>{s.durability.armor+=1;}),
];
export const helmCards=[
  card('full-sails','Full sails','+20% max speed · −10% acceleration',s=>{mul('maxSpeed',1.2)(s);mul('acceleration',.9)(s);}),
  card('trim','Trim the sails','+15% acceleration',mul('acceleration',1.15)),
  card('rudder','Responsive rudder','+15% turning speed',mul('turnSpeed',1.15)),
  card('brake','Sea brake','+20% braking',s=>{mul('neutralBrake',1.2)(s);mul('activeBrake',1.2)(s);}),
  card('crows-nest',"Crow’s nest",'+15% sight radius',mul('sight',1.15)),
  card('treasure','Treasure spotter','Reveal all remaining treasure directions',s=>{s.treasure=true;},s=>!s.treasure),
  ...durabilityCards,
];
export const gunnerCards=[
  branch('torpedo','Guided torpedo','Switch permanently to a guided splash weapon'),
  branch('rapid','Rapid-fire gun','Switch permanently to a hold-to-fire weapon'),
  branch('heavy-mortar','Heavy mortar','Switch permanently to 48 damage and 2.6 m splash radius'),
  card('triple-salvo','Triple salvo','Fire 3 tightly clustered full-damage mortar shells · 2× reload; mortar family only',s=>{s.salvo=true;},s=>!s.salvo&&['mortar','heavy-mortar'].includes(s.weapon)),
  card('incendiary','Incendiary rounds','Hits add 1 burn stack (1 HP/s each, 10 s, max 20)',s=>{s.burn=true;},s=>!s.burn),
  card('heavy-ammo','Heavy ammunition','+15% weapon damage',mul('shotDamage',1.15)),
  card('reload','Quick reload','−10% reload time',mul('reload',.9)),
  card('powder','Improved powder','+10% projectile speed',s=>{for(const key of ['minShotSpeed','maxShotSpeed','maxSpeed'])mul(key,1.1)(s);}),
  card('blast','Wider blast','+20% splash radius',mul('blastRadius',1.2),s=>s.weapon!=='rapid'),
  ...durabilityCards,
];
export function makeSeat(role,bot=false){return {role,bot,weapon:'mortar',mods:{},durability:{maxHp:0,armor:0},history:[],burn:false,treasure:false,salvo:false};}
export function draw(seat,rng=Math.random){
  const deck=(seat.role==='helm'?helmCards:gunnerCards).filter(c=>c.eligible(seat,seat.bot));
  const options=[];
  while(options.length<3&&deck.length){
    const i=Math.min(deck.length-1,Math.max(0,Math.floor(rng()*deck.length)));
    const {id,name,description}=deck.splice(i,1)[0];options.push({id,name,description});
  }
  return options;
}
export function apply(seat,id){
  const c=(seat.role==='helm'?helmCards:gunnerCards).find(c=>c.id===id&&c.eligible(seat,seat.bot));
  if(!c)return false;c.effect(seat);seat.history.push(c.name);return true;
}
export function sharedHull(seats){
  const hull={maxHp:defaults.maxHp,armor:defaults.armor};
  for(const seat of Object.values(seats)){hull.maxHp+=seat.durability.maxHp;hull.armor+=seat.durability.armor;}
  return hull;
}
export function runConfig(seats,players){
  const helm=seats.helm,config={...defaults,...sharedHull(seats),sight:14,treasureSpotter:helm.treasure,weaponModifiers:{}};
  for(const [key,factor] of Object.entries(helm.mods))config[key]*=factor;
  for(const [role,seat] of Object.entries(seats))if(role.startsWith('gunner-')){
    const id=players.find(p=>p.role===role)?.id??'bot:'+role;
    config.weaponModifiers[id]={...seat.mods,burn:seat.burn,salvo:seat.salvo};
  }
  return config;
}
