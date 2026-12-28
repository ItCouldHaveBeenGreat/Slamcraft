import {THREE} from './three-runtime.mjs';

// Mesh construction and visual-only animation; no simulation state is mutated.
export const mat=color=>new THREE.MeshStandardMaterial({color,roughness:1,flatShading:true});
const wood=mat(0x986136),lightWood=mat(0xd5a066),darkWood=mat(0x65442d),sail=new THREE.MeshStandardMaterial({color:0xffedc3,side:THREE.DoubleSide,roughness:1}),flag=mat(0x5899c3);
export function box(parent,w,h,d,x,y,z,material) {
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);mesh.position.set(x,y,z);parent.add(mesh);return mesh;
}
function hull(parent,width,length,height,y,material) {
  const w=width/2,l=length/2,shape=new THREE.Shape();
  // Shape y is inverted by the horizontal rotation, so the pointed bow faces north (-z).
  shape.moveTo(-w,-l*.88);shape.lineTo(w,-l*.88);shape.lineTo(w,l*.35);shape.lineTo(w*.55,l*.75);shape.lineTo(0,l);shape.lineTo(-w*.55,l*.75);shape.lineTo(-w,l*.35);shape.closePath();
  const geometry=new THREE.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false});
  geometry.rotateX(-Math.PI/2);
  const mesh=new THREE.Mesh(geometry,material);mesh.position.y=y;parent.add(mesh);
}
export function makeShip(materials={wood,lightWood,darkWood,sail,flag}) {
  const {wood,lightWood,darkWood,sail,flag}=materials;
  const group=new THREE.Group();
  hull(group,1.05,1.75,.22,.01,darkWood);hull(group,1.28,1.95,.28,.22,wood);hull(group,1.31,1.99,.07,.50,lightWood);
  box(group,1.17,.22,.34,0,.66,.67,wood);
  box(group,.98,.06,.34,0,.8,.67,lightWood);
  for(const x of [-.56,.56])box(group,.11,.27,.95,x,.62,.1,wood);
  for(const z of [-.34,.43]) {
    const h=z<0?1.35:1.05;
    box(group,.09,h,.09,0,.52+h/2,z,darkWood);
    box(group,.92,.075,.075,0,.52+h*.83,z,darkWood);
    const geo=new THREE.PlaneGeometry(.82,h*.53,5,1);
    const p=geo.attributes.position;
    for(let i=0;i<p.count;i++)p.setZ(i,.13*(1-Math.pow(p.getX(i)/.41,2)));geo.computeVertexNormals();
    const cloth=new THREE.Mesh(geo,sail);cloth.position.set(0,.52+h*.56,z+.025);group.add(cloth);
  }
  box(group,.085,.085,.64,0,.61,-1.03,darkWood);
  const f=box(group,.32,.16,.045,.13,1.95,-.34,flag);f.rotation.z=.05;
  for(let i=0;i<3;i++)box(group,.13,.13,.025,-.31+i*.31,.67,.85,sail);
  return group;
}
export function makeCannonShip(){
  const ship=makeShip({wood:mat(0x92523c),lightWood:mat(0xc98c61),darkWood:mat(0x58382c),
    sail:new THREE.MeshStandardMaterial({color:0xc65b51,side:THREE.DoubleSide,roughness:1}),flag:mat(0xae3833)});
  ship.scale.setScalar(.84);return ship;
}
export function makeBoss(p){
  const ship=makeShip({wood:mat(0x734332),lightWood:mat(0xb17a49),darkWood:mat(0x432d29),
    sail:new THREE.MeshStandardMaterial({color:0x913b43,side:THREE.DoubleSide,roughness:1}),flag:mat(0x63242f)});
  // Collision radius is 2.5x the crew radius. The familiar sailboat silhouette
  // becomes a noticeably larger flagship without requiring new assets.
  ship.scale.setScalar(p.r/.9);return ship;
}
export function makeTower(){
  const g=new THREE.Group(),stone=mat(0x96918b),trim=mat(0xc6baa2),gun=mat(0x353b42);
  cylinder(g,.59,.77,1.25,0,.72,0,stone,8);
  cylinder(g,.77,.68,.22,0,1.43,0,trim,8);
  for(let i=0;i<8;i++){const a=i*Math.PI/4;box(g,.25,.25,.25,Math.sin(a)*.62,1.65,Math.cos(a)*.62,trim);}
  box(g,.55,.18,.6,0,1.58,0,mat(0x73563a));
  const barrel=cylinder(g,.13,.19,.92,0,1.76,-.48,gun,8);barrel.rotation.x=Math.PI/2;
  return g;
}
export function makeChaser(){
  const ship=makeShip({wood:mat(0x956641),lightWood:mat(0xd2a264),darkWood:mat(0x60422e),
    sail:new THREE.MeshStandardMaterial({color:0x4a9d8c,side:THREE.DoubleSide,roughness:1}),flag:mat(0x276e68)});
  ship.scale.set(.68,.76,.80);return ship;
}
export function makeAttacker(){
  const ship=makeShip({wood:mat(0x8b5737),lightWood:mat(0xc68d59),darkWood:mat(0x56382b),
    sail:new THREE.MeshStandardMaterial({color:0xe0af87,side:THREE.DoubleSide,roughness:1}),flag:mat(0xc84b3b)});
  // Exaggerated cartoon cargo, visible above the deck even at a small scale.
  cylinder(ship,.34,.31,.53,0,.80,.08,mat(0x996035),8);
  cylinder(ship,.35,.35,.08,0,.63,.08,mat(0x3e3b39),8);
  cylinder(ship,.35,.35,.08,0,1.0,.08,mat(0x3e3b39),8);
  for(const [x,z,h] of [[-.15,.02,.35],[.09,.04,.48],[.04,.23,.32]]){
    const stick=cylinder(ship,.065,.065,h,x,1.05+h/2,z,mat(0xc84135),6);
    stick.rotation.z=x<0?.24:-.18;
  }
  const smoke=[];
  for(let i=0;i<3;i++){
    const puff=new THREE.Mesh(new THREE.IcosahedronGeometry(.17,0),new THREE.MeshBasicMaterial({color:0x4a4544,transparent:true,depthWrite:false,opacity:.5}));
    ship.add(puff);smoke.push(puff);
  }
  ship.userData.smoke=smoke;ship.scale.setScalar(.72);
  return ship;
}
function cylinder(parent,rTop,rBottom,h,x,y,z,material,segments=12){
  const o=new THREE.Mesh(new THREE.CylinderGeometry(rTop,rBottom,h,segments),material);o.position.set(x,y,z);parent.add(o);return o;
}
function palm(parent,x,z,height){
  const trunk=mat(0xa57846),leaves=mat(0x4c9d63),tips=mat(0x83b86b);
  const base=.25;
  const stem=cylinder(parent,.11,.16,height,x,base+height/2,z,trunk,5);
  stem.rotation.z=-.12;
  const crown=new THREE.Group();crown.position.set(x+.06*height,base+height,z);parent.add(crown);
  for(let i=0;i<5;i++){
    const frond=new THREE.Group();frond.rotation.y=i*Math.PI*2/5;crown.add(frond);
    const leaf=box(frond,.24,.075,height*.67,0,-.02,-height*.30,i%2?leaves:tips);
    leaf.rotation.x=-.21;
    const tip=box(frond,.14,.06,height*.26,0,-.14,-height*.66,leaves);
    tip.rotation.x=-.45;
  }
}
export function makeReef(r,kind='rock') {
  const g=new THREE.Group();
  cylinder(g,r,r,.12,0,.05,0,mat(0x83c2b5));
  if(kind==='coral'){
    cylinder(g,r*.98,r*.98,.12,0,.15,0,mat(0x54aaa8));
    cylinder(g,r*.83,r*.92,.20,0,.25,0,mat(0x78bdb3),10);
    for(const [i,[x,z]] of [[-.4,-.25],[.34,-.34],[.24,.36],[-.35,.3],[0,0]].entries()){
      const color=mat(i%2?0xe6a0af:0xef9a79),h=.3+(i%3)*.09;
      const cluster=new THREE.Group();cluster.position.set(x*r,.35,z*r);g.add(cluster);
      box(cluster,.17,h,.17,0,h/2,0,color);
      const a=box(cluster,.13,h*.8,.13,.11,h*.67,0,color);a.rotation.z=-.55;
      const b=box(cluster,.13,h*.7,.13,-.12,h*.43,0,color);b.rotation.z=.55;
    }
  }else{
    cylinder(g,r*.98,r*.98,.20,0,.15,0,mat(0xe1ca98));
    if(kind==='palm'){
      cylinder(g,r*.64,r*.70,.13,0,.28,0,mat(0xa8b377),9);
      palm(g,-r*.27,-r*.14,Math.min(1.8,r*.44));
      palm(g,r*.30,r*.16,Math.min(1.4,r*.35));
    }else cylinder(g,r*.71,r*.85,.65,0,.49,0,mat(0x879179),7);
  }
  return g;
}
// Compact, emissive sparkles are children of the visible pickup; removing the
// pickup also removes and disposes every particle. No world-position leaks.
export function makeTreasure(p={}){
  const g=new THREE.Group();
  if(p.kind==='repair'){
    box(g,.8,.55,.65,0,.3,0,mat(0x608967));box(g,.42,.11,.14,0,.60,0,mat(0xf6f5df));box(g,.14,.11,.42,0,.60,0,mat(0xf6f5df));
  }else if(p.kind==='gold'){
    box(g,.8,.40,.55,0,.21,0,mat(0x965829));box(g,.85,.45,.10,0,.56,.28,mat(0x9f6a32));
    for(let i=0;i<7;i++)cylinder(g,.11,.11,.08,(i%3-1)*.20,.45+((i%2)*.07),Math.floor(i/3)*.14-.14,mat(0xffd64a),8);
  }else{
  box(g,.80,.55,.55,0,.3,0,mat(0xb37a2d));box(g,.86,.15,.60,0,.58,0,mat(0xffdb72));
  box(g,.16,.28,.035,0,.42,.29,mat(0xffe7a0));
  for(const x of [-.27,.27])box(g,.08,.12,.62,x,.59,0,mat(0xfff0b4));
  }
  const sparks=[];
  for(let i=0;i<7;i++){
    const o=new THREE.Mesh(new THREE.OctahedronGeometry(.12,0),new THREE.MeshBasicMaterial({color:i%2?0xfff8c5:0xffd462,transparent:true,depthWrite:false}));
    g.add(o);sparks.push(o);
  }
  g.userData.sparks=sparks;return g;
}
export function animateTreasure(o,p,t){
  const seed=String(p.id).split('').reduce((a,c)=>a+c.charCodeAt(0),0);
  o.position.set(p.x,.1+.12*Math.sin(t/400+seed),p.z);o.rotation.y=t/1350;
  for(const [i,spark] of o.userData.sparks.entries()){
    const phase=((t/1550+i/7+seed*.13)%1+1)%1,a=i*2.4+t/2400,fade=Math.sin(Math.PI*phase);
    spark.position.set(Math.cos(a)*(.38+phase*.37),.43+phase*.91,Math.sin(a)*(.38+phase*.37));
    spark.scale.set(.65*fade,1.35*fade,.65*fade);spark.material.opacity=fade*.96;
    spark.rotation.y=t/700+i;
  }
}
export function makeMine(r,color=0xc87d44){
  const g=new THREE.Group(),metal=mat(0x323d42),accent=mat(color);
  const ball=new THREE.Mesh(new THREE.IcosahedronGeometry(r*.68,1),metal);g.add(ball);
  for(let i=0;i<10;i++){
    const a=i*Math.PI*2/8;
    const d=i<8?new THREE.Vector3(Math.cos(a),.24,Math.sin(a)).normalize()
      :new THREE.Vector3(i===8?.42:-.42,1,0).normalize();
    const spike=new THREE.Mesh(new THREE.CylinderGeometry(r*.055,r*.08,r*.36,5),accent);
    spike.position.copy(d).multiplyScalar(r*.82);
    spike.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d);g.add(spike);
  }
  return g;
}
// Face tracer strips toward the fixed isometric camera. Actual mesh
// widths are portable; WebGL lineWidth is often limited to one screen pixel.
const tracerNormal=new THREE.Vector3(0,30,24).normalize();
export function makeTracer(color,count,outlined=true){
  const group=new THREE.Group();
  for(const [i,c] of (outlined?[0x20272b,color||0xffffff]:[color||0xffffff]).entries()){
    const mesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),
      new THREE.MeshBasicMaterial({color:c,side:THREE.DoubleSide,transparent:true,opacity:(!outlined||i!==0)?.94:.92,depthWrite:false}),count);
    mesh.frustumCulled=false;mesh.count=0;mesh.renderOrder=outlined?1+i:2;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);group.add(mesh);
  }
  return group;
}
export function paintTracer(group,segments){
  const core=group.children.at(-1),outline=group.children.length===2?group.children[0]:null;
  let index=0;
  for(const {a,b,width} of segments){
    const along=new THREE.Vector3().subVectors(b,a),length=along.length();
    if(length<.01)continue;
    along.normalize();
    const side=new THREE.Vector3().crossVectors(along,tracerNormal);
    if(side.lengthSq()<1e-8)continue;
    side.normalize();
    const facing=new THREE.Vector3().crossVectors(side,along).normalize();
    const center=a.clone().add(b).multiplyScalar(.5),basis=new THREE.Matrix4().makeBasis(side,along,facing);
    if(outline)outline.setMatrixAt(index,basis.clone().scale(new THREE.Vector3(width+.065,length+.035,1)).setPosition(center));
    core.setMatrixAt(index,basis.scale(new THREE.Vector3(width,length,1)).setPosition(outline?center.clone().addScaledVector(facing,.012):center));
    index++;
  }
  core.count=index;core.instanceMatrix.needsUpdate=true;
  if(outline){outline.count=index;outline.instanceMatrix.needsUpdate=true;}
}
export function makeProjectile(p){
  const group=new THREE.Group(),dark=new THREE.MeshBasicMaterial({color:p.kind==='rapid'?0xffbd3e:0x33383d});
  const harpoon=p.kind?.startsWith('harpoon'),rapid=p.kind==='rapid',body=p.kind==='mine-mortar'?makeMine(.32,p.color):harpoon?new THREE.Mesh(new THREE.ConeGeometry(.11,.55,6),new THREE.MeshBasicMaterial({color:0xe1c397})):p.kind==='torpedo'?new THREE.Mesh(new THREE.CapsuleGeometry(.16,.65,3,8),dark):
    rapid?new THREE.Mesh(new THREE.CapsuleGeometry(.055,.19,3,6),dark):
    new THREE.Mesh(new THREE.SphereGeometry(.16,10,8),dark);
  if(p.kind==='torpedo'||rapid||harpoon)body.rotation.x=Math.PI/2;
  const hull=new THREE.Group();hull.add(body);group.add(hull);
  if(p.kind==='torpedo')box(hull,.48,.065,.20,0,0,.25,dark);
  const trail=makeTracer(p.color,6,false);group.add(trail);
  group.userData={hull,trail,history:[]};return group;
}
export function updateProjectile(o,p,t,state,current){
  const y=.28+(p.height??0),pos=new THREE.Vector3(p.x,y,p.z),{hull,trail,history}=o.userData;
  o.position.copy(pos);if(p.kind==='torpedo')hull.rotation.y=-(p.heading??0)*Math.PI/180;
  else if(p.kind==='rapid'||p.kind?.startsWith('harpoon'))hull.rotation.y=-Math.atan2(p.dx,-p.dz);
  // Fog and pause cannot preserve trails through previously hidden water.
  const visible=q=>Math.hypot(q.x-current.x,q.z-current.z)<=state.ship.sight;
  while(history.length&&(t-history[0].time>280||!visible(history[0].pos)))history.shift();
  if(state.phase==='playing'&&visible(pos)&&(!history.length||t-history.at(-1).time>=38))history.push({time:t,pos:pos.clone()});
  const track=[pos,...history.slice(-6).reverse().map(h=>h.pos)];
  const segments=[];
  for(let i=0;i<6;i++){
    const a=track[i],b=track[i+1];
    if(!a||!b||!visible(a)||!visible(b))continue;
    segments.push({a:a.clone().sub(pos),b:b.clone().sub(pos),width:.1035*(1-i*.11)});
  }
  paintTracer(trail,segments);
}
export function makeBlast(event){
  const group=new THREE.Group();
  const impact=event.kind==='impact';
  const ring=new THREE.Mesh(new THREE.RingGeometry(impact ? .84 : .90,1,40),new THREE.MeshBasicMaterial({color:impact?0xdaf8ff:0xffefd2,side:THREE.DoubleSide,transparent:true,depthWrite:false}));
  ring.rotation.x=-Math.PI/2;ring.position.y=impact ? .22 : .12;group.add(ring);
  const flash=new THREE.Mesh(new THREE.IcosahedronGeometry(1,0),new THREE.MeshBasicMaterial({color:impact?0xf3ffff:0xffab5c,transparent:true,depthWrite:false}));
  flash.position.y=impact ? .38 : .6;group.add(flash);
  if(event.kind==='ship'||event.kind==='explosive'||event.kind==='boss'){
    flash.material.color.set(0xfff3aa);
    const splash=[],fire=[];
    // Compact low-poly jets and droplets climb then fall outward into the water.
    for(let i=0;i<8;i++){
      const droplet=new THREE.Mesh(new THREE.IcosahedronGeometry(.32,0),new THREE.MeshBasicMaterial({color:i%2===0?0xf6ffff:0xa9e0eb,transparent:true,depthWrite:false}));
      group.add(droplet);splash.push(droplet);
    }
    for(let i=0;i<5;i++){
      const flame=new THREE.Mesh(new THREE.IcosahedronGeometry(.48,0),new THREE.MeshBasicMaterial({color:i%2===0?0xf05b32:0xffa33d,transparent:true,depthWrite:false}));
      group.add(flame);fire.push(flame);
    }
    group.userData.splash=splash;group.userData.fire=fire;
    if(event.kind==='boss'){
      const wreck=makeBoss({r:event.bodyRadius??2.25});group.add(wreck);group.userData.wreck=wreck;
    }
  }
  return group;
}
export function line(color,dashed) {
  return new THREE.Line(new THREE.BufferGeometry(),dashed?new THREE.LineDashedMaterial({color,dashSize:.26,gapSize:.28}):new THREE.LineBasicMaterial({color,transparent:true,opacity:.8}));
}
export function points(l,arr) {l.geometry.dispose();l.geometry=new THREE.BufferGeometry().setFromPoints(arr.map(a=>new THREE.Vector3(...a)));l.computeLineDistances();}
