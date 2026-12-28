// Immutable base tuning; each encounter derives its own weapon profiles.
export const isMortar=type=>type==='mortar'||type==='heavy-mortar'||type==='mine-mortar';
export const isHarpoon=type=>type==='harpoon'||type==='harpoon-ii';
export const isGuided=type=>type==='torpedo'||type==='harpoon-ii';

export const defaults = Object.freeze({
  maxSpeed: 3.5, acceleration: 1.2, neutralBrake: .65, activeBrake: 2, turnSpeed: 70,
  radius: .9, terrainRadius: .63, maxHp: 100, armor: 0, regeneration: 0, juice: false, hardHeaded: false, needForSpeed: false, sight: 22,
  minRange: 4, maxRange: 30, minShotSpeed: 4, maxShotSpeed: 5.5, reload: 2, shotDamage: 20,
  mineRadius: .65, mineDamage: 30, mineBlastRadius: 4.5, mineChainRadius: 3, blastDuration: .75,
});
export const juiceBoost=Object.freeze({duration:15,maxStacks:3,bonus:1.5});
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
const mortarFlight=Object.freeze({minRange:4,maxRange:24,minShotSpeed:7.125,maxShotSpeed:7.125,reload:3.5,peak:3.5});
export const specialWeapons=Object.freeze({
  harpoon:Object.freeze({name:'Harpoon',minRange:14,maxRange:14,minShotSpeed:14,maxShotSpeed:14,shotDamage:18,reload:12,retrieveSpeed:14}),
  'harpoon-ii':Object.freeze({name:'Harpoon Mark II',minRange:14,maxRange:14,minShotSpeed:11.2,maxShotSpeed:11.2,shotDamage:18,reload:12,retrieveSpeed:14,lifetime:3,turnSpeed:180}),
  torpedo:Object.freeze({name:'Guided torpedo',minRange:6,maxRange:6,minShotSpeed:2.8,maxShotSpeed:3,shotDamage:65,reload:10,
    radius:.25,maxSpeed:3,acceleration:18,turnSpeed:125,neutralBrake:1,activeBrake:5,lifetime:10,blastRadius:4.5}),
  laser:Object.freeze({name:'Charge laser',minRange:24,maxRange:24,minShotSpeed:0,maxShotSpeed:0,shotDamage:60,reload:2,chargeTime:2}),
  rapid:Object.freeze({name:'Rapid-fire gun',minRange:20,maxRange:20,minShotSpeed:8,maxShotSpeed:8,shotDamage:6,reload:.3}),
  'heavy-mortar':Object.freeze({...mortarFlight,name:'Heavy mortar',shotDamage:48,blastRadius:2.6}),
  mortar:Object.freeze({...mortarFlight,name:'Mortar',shotDamage:36,blastRadius:1.9}),
});
export function weaponProfile(type,config=defaults,owner){
  // The surface-cannon profile remains for low-level collision regression tests;
  // no room loadout exposes it to crew players.
  if(type==='cannon')return {...config,name:'Cannon'};
  const key=Object.hasOwn(specialWeapons,type)?type:'mortar';
  const w={...specialWeapons[key],...config.weaponOverrides?.[key]};
  const mods=config.weaponModifiers?.[owner]??{};
  // Delivery perks augment the equipped mortar; stat modifiers then apply to both radii.
  if(isMortar(key)&&(w.mineLayer||mods.mineLayer)){
    w.mineLayer=true;w.triggerRadius=w.blastRadius;w.blastRadius+=1;w.shotDamage*=1.5;
  }
  for(const [stat,factor] of Object.entries(mods)){if(stat==='burn')w.burn=factor;else if(typeof w[stat]==='number')w[stat]*=factor;}
  if(w.mineLayer)w.triggerRadius*=mods.blastRadius??1;
  if(mods.salvo&&isMortar(key)){w.salvoCount=3;w.salvoSpread=.8;w.reload*=2;}
  return w;
}
