import {defaults,isMortar,weaponProfile} from './attributes.mjs';
import {defaultWeapon,weaponRole} from './crew.mjs';

const card=(id,name,description,effect,eligible=()=>true)=>({id,name,description,effect,eligible});
const mul=(key,factor)=>s=>{s.mods[key]=(s.mods[key]??1)*factor;};
const branch=(id,name,description)=>card(id,name,description,s=>{s.weapon=id;},(s,bot)=>s.weapon==='mortar'&&(!bot||id==='heavy-mortar'));
const durabilityCards=[
  card('regeneration','Hull regeneration','+1 HP per second for the shared ship',s=>{s.durability.regeneration+=1;}),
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
  card('juice-is-loose','The Juice is Loose','75% less mine damage (max 5 HP per blast) · direct mine hit: +150% speed and acceleration for 15 s (max 3 stacks)',s=>{s.juice=true;},s=>!s.juice),
  card('hard-headed','Hard Headed','−75% hull damage received from ship rams',s=>{s.hardHeaded=true;},s=>!s.hardHeaded),
  card('need-for-speed','Need for Speed','At least +30% ram damage dealt · increases with actual speed',s=>{s.needForSpeed=true;},s=>!s.needForSpeed),
  ...durabilityCards,
];
export const gunnerCards=[
  branch('torpedo','Guided torpedo','Switch permanently to a guided splash weapon'),
  branch('rapid','Rapid-fire gun','Switch permanently to a hold-to-fire weapon'),
  card('laser','Charge laser','Switch Rapid-fire to a piercing laser · charge up to 2 s, release to fire',s=>{s.weapon='laser';},(s,bot)=>s.weapon==='rapid'&&!bot),
  branch('heavy-mortar','Heavy mortar','Switch permanently to 48 damage and 2.6 m splash radius'),
  card('mine-mortar','Mine Layer','Mortar shells deploy mines · +50% damage · +1 m blast radius · friendly fire',s=>{s.mineLayer=true;},(s,bot)=>!bot&&!s.mineLayer&&isMortar(s.weapon)),
  card('triple-salvo','Triple salvo','Fire 3 tightly clustered full-damage mortar shells · 2× reload; mortar family only',s=>{s.salvo=true;},s=>!s.salvo&&isMortar(s.weapon)),
  card('incendiary','Incendiary rounds','Hits add 1 burn stack (1 HP/s each, 10 s, max 20)',s=>{s.burn=true;},s=>!s.burn),
  card('heavy-ammo','Heavy ammunition','+15% weapon damage',mul('shotDamage',1.15)),
  card('reload','Quick reload','−10% reload time',mul('reload',.9)),
  card('powder','Improved powder','+10% projectile speed',s=>{for(const key of ['minShotSpeed','maxShotSpeed','maxSpeed'])mul(key,1.1)(s);},s=>s.weapon!=='laser'),
  card('blast','Wider blast','+20% splash radius',mul('blastRadius',1.2),s=>!['rapid','laser'].includes(s.weapon)),
  ...durabilityCards,
];
export const harpoonCards=[
  card('harpoon-ii','Harpoon Mark II','Steer the harpoon in flight · 80% projectile speed',s=>{s.weapon='harpoon-ii';},(s,bot)=>s.weapon==='harpoon'&&!bot),
  card('reload','Quick reload','−20% harpoon reload time',mul('reload',.8)),
  ...durabilityCards,
];
const deckFor=role=>role==='helm'?helmCards:role==='harpooner'?harpoonCards:gunnerCards;
export function makeSeat(role,bot=false){return {role,bot,gold:0,weapon:defaultWeapon(role),mods:{},durability:{maxHp:0,armor:0,regeneration:0},history:[],burn:false,treasure:false,salvo:false,mineLayer:false,juice:false,hardHeaded:false,needForSpeed:false};}
export function draw(seat,rng=Math.random){
  const deck=deckFor(seat.role).filter(c=>c.eligible(seat,seat.bot));
  const options=[];
  while(options.length<3&&deck.length){
    const i=Math.min(deck.length-1,Math.max(0,Math.floor(rng()*deck.length)));
    const {id,name,description}=deck.splice(i,1)[0];options.push({id,name,description});
  }
  return options;
}
export function apply(seat,id){
  const c=deckFor(seat.role).find(c=>c.id===id&&c.eligible(seat,seat.bot));
  if(!c)return false;c.effect(seat);seat.history.push(c.name);return true;
}
export function sharedHull(seats){
  const hull={maxHp:defaults.maxHp,armor:defaults.armor,regeneration:defaults.regeneration};
  for(const seat of Object.values(seats)){hull.maxHp+=seat.durability.maxHp;hull.armor+=seat.durability.armor;hull.regeneration+=seat.durability.regeneration;}
  return hull;
}
export function runConfig(seats,players){
  const helm=seats.helm,config={...defaults,...sharedHull(seats),sight:14,treasureSpotter:helm.treasure,juice:helm.juice,hardHeaded:helm.hardHeaded,needForSpeed:helm.needForSpeed,weaponModifiers:{}};
  for(const [key,factor] of Object.entries(helm.mods))config[key]*=factor;
  for(const [role,seat] of Object.entries(seats))if(weaponRole(role)){
    const id=players.find(p=>p.role===role)?.id??'bot:'+role;
    config.weaponModifiers[id]={...seat.mods,burn:seat.burn,salvo:seat.salvo,mineLayer:seat.mineLayer};
  }
  return config;
}


// Project the persistent build using exactly the same configuration as the next round.
// Select only public stats; transient encounter effects and draft offers are not included.
export function buildSummary(seats,players){
  const cfg=runConfig(seats,players);
  const ship=Object.fromEntries(['maxHp','armor','regeneration','maxSpeed','acceleration','turnSpeed','neutralBrake','activeBrake','sight'].map(key=>[key,cfg[key]]));
  const durabilityNames=new Set(durabilityCards.map(card=>card.name));
  const shipPerks=Object.values(seats).flatMap(seat=>seat.role==='helm'?[...seat.history]:seat.history.filter(name=>durabilityNames.has(name)));
  const weapons=Object.values(seats).filter(seat=>weaponRole(seat.role)).map(seat=>{
    const owner=players.find(p=>p.role===seat.role)?.id??'bot:'+seat.role;
    const w=weaponProfile(seat.weapon,cfg,owner);
    return {role:seat.role,type:seat.weapon,name:w.name,damage:w.shotDamage,reload:w.reload,minSpeed:w.minShotSpeed,maxSpeed:w.maxShotSpeed,
      minRange:w.minRange,maxRange:w.maxRange,salvoCount:w.salvoCount??1,blastRadius:w.blastRadius,triggerRadius:w.triggerRadius,
      chargeTime:w.chargeTime,lifetime:w.lifetime,retrieveSpeed:w.retrieveSpeed,burn:!!w.burn,mineLayer:!!w.mineLayer};
  });
  return {ship,shipPerks,weapons};
}
