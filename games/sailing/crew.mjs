// Shared roster and protocol role predicates. Both room and controller use this list.
export const roles=['helm','gunner-1','gunner-2','gunner-3','harpooner'];
export const colors=['#ff5829','#ffe15a','#ff668e','#c39bff','#b8f35a'];
export const weaponRole=role=>role==='harpooner'||role?.startsWith('gunner-');
export const validNumber=v=>typeof v==='number'&&Number.isFinite(v);
export const roleLabel=role=>({'helm':'Helmsperson','gunner-1':'Gunner 1','gunner-2':'Gunner 2','gunner-3':'Gunner 3','harpooner':'Harpooner'})[role]||role;
export const defaultWeapon=role=>role==='harpooner'?'harpoon':'mortar';
export const botColor='#b6d7d2';
