import { createShotInterpolator, sinkingPose } from './presentation.mjs';
// Hosted edition serves a pinned local module. GitHub Pages has no Node asset route.
const THREE=await import(document.body.dataset.hosted==='true'
  ? './vendor/three.module.js'
  : 'https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.min.js');

const mat=color=>new THREE.MeshStandardMaterial({color,roughness:1,flatShading:true});
const wood=mat(0x986136),lightWood=mat(0xd5a066),darkWood=mat(0x65442d),sail=new THREE.MeshStandardMaterial({color:0xffedc3,side:THREE.DoubleSide,roughness:1}),flag=mat(0x5899c3);
function box(parent,w,h,d,x,y,z,material) {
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
function makeShip(materials={wood,lightWood,darkWood,sail,flag}) {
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
function makeCannonShip(){
  const ship=makeShip({wood:mat(0x92523c),lightWood:mat(0xc98c61),darkWood:mat(0x58382c),
    sail:new THREE.MeshStandardMaterial({color:0xc65b51,side:THREE.DoubleSide,roughness:1}),flag:mat(0xae3833)});
  ship.scale.setScalar(.84);return ship;
}
function makeBoss(p){
  const ship=makeShip({wood:mat(0x734332),lightWood:mat(0xb17a49),darkWood:mat(0x432d29),
    sail:new THREE.MeshStandardMaterial({color:0x913b43,side:THREE.DoubleSide,roughness:1}),flag:mat(0x63242f)});
  // Collision radius is 2.5x the crew radius. The familiar sailboat silhouette
  // becomes a noticeably larger flagship without requiring new assets.
  ship.scale.setScalar(p.r/.9);return ship;
}
function makeTower(){
  const g=new THREE.Group(),stone=mat(0x96918b),trim=mat(0xc6baa2),gun=mat(0x353b42);
  cylinder(g,.59,.77,1.25,0,.72,0,stone,8);
  cylinder(g,.77,.68,.22,0,1.43,0,trim,8);
  for(let i=0;i<8;i++){const a=i*Math.PI/4;box(g,.25,.25,.25,Math.sin(a)*.62,1.65,Math.cos(a)*.62,trim);}
  box(g,.55,.18,.6,0,1.58,0,mat(0x73563a));
  const barrel=cylinder(g,.13,.19,.92,0,1.76,-.48,gun,8);barrel.rotation.x=Math.PI/2;
  return g;
}
function makeChaser(){
  const ship=makeShip({wood:mat(0x956641),lightWood:mat(0xd2a264),darkWood:mat(0x60422e),
    sail:new THREE.MeshStandardMaterial({color:0x4a9d8c,side:THREE.DoubleSide,roughness:1}),flag:mat(0x276e68)});
  ship.scale.set(.68,.76,.80);return ship;
}
function makeAttacker(){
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
function makeReef(r,kind='rock') {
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
function makeTreasure(p={}){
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
function animateTreasure(o,p,t){
  const seed=String(p.id).split('').reduce((a,c)=>a+c.charCodeAt(0),0);
  o.position.set(p.x,.1+.12*Math.sin(t/400+seed),p.z);o.rotation.y=t/1350;
  for(const [i,spark] of o.userData.sparks.entries()){
    const phase=((t/1550+i/7+seed*.13)%1+1)%1,a=i*2.4+t/2400,fade=Math.sin(Math.PI*phase);
    spark.position.set(Math.cos(a)*(.38+phase*.37),.43+phase*.91,Math.sin(a)*(.38+phase*.37));
    spark.scale.set(.65*fade,1.35*fade,.65*fade);spark.material.opacity=fade*.96;
    spark.rotation.y=t/700+i;
  }
}
function makeMine(r){
  const g=new THREE.Group(),metal=mat(0x323d42),accent=mat(0xc87d44);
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
function makeTracer(color,count,outlined=true){
  const group=new THREE.Group();
  for(const [i,c] of (outlined?[0x20272b,color||0xffffff]:[color||0xffffff]).entries()){
    const mesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),
      new THREE.MeshBasicMaterial({color:c,side:THREE.DoubleSide,transparent:true,opacity:(!outlined||i!==0)?.94:.92,depthWrite:false}),count);
    mesh.frustumCulled=false;mesh.count=0;mesh.renderOrder=outlined?1+i:2;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);group.add(mesh);
  }
  return group;
}
function paintTracer(group,segments){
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
function makeProjectile(p){
  const group=new THREE.Group(),dark=new THREE.MeshBasicMaterial({color:p.kind==='rapid'?0xffbd3e:0x33383d});
  const harpoon=p.kind?.startsWith('harpoon'),rapid=p.kind==='rapid',body=harpoon?new THREE.Mesh(new THREE.ConeGeometry(.11,.55,6),new THREE.MeshBasicMaterial({color:0xe1c397})):p.kind==='torpedo'?new THREE.Mesh(new THREE.CapsuleGeometry(.16,.65,3,8),dark):
    rapid?new THREE.Mesh(new THREE.CapsuleGeometry(.055,.19,3,6),dark):
    new THREE.Mesh(new THREE.SphereGeometry(.16,10,8),dark);
  if(p.kind==='torpedo'||rapid||harpoon)body.rotation.x=Math.PI/2;
  const hull=new THREE.Group();hull.add(body);group.add(hull);
  if(p.kind==='torpedo')box(hull,.48,.065,.20,0,0,.25,dark);
  const trail=makeTracer(p.color,6,false);group.add(trail);
  group.userData={hull,trail,history:[]};return group;
}
function updateProjectile(o,p,t,state,current){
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
function makeBlast(event){
  const group=new THREE.Group();
  const ring=new THREE.Mesh(new THREE.RingGeometry(.90,1,40),new THREE.MeshBasicMaterial({color:0xffefd2,side:THREE.DoubleSide,transparent:true,depthWrite:false}));
  ring.rotation.x=-Math.PI/2;ring.position.y=.12;group.add(ring);
  const flash=new THREE.Mesh(new THREE.IcosahedronGeometry(1,0),new THREE.MeshBasicMaterial({color:0xffab5c,transparent:true,depthWrite:false}));
  flash.position.y=.6;group.add(flash);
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
function line(color,dashed) {
  return new THREE.Line(new THREE.BufferGeometry(),dashed?new THREE.LineDashedMaterial({color,dashSize:.26,gapSize:.28}):new THREE.LineBasicMaterial({color,transparent:true,opacity:.8}));
}
function points(l,arr) {l.geometry.dispose();l.geometry=new THREE.BufferGeometry().setFromPoints(arr.map(a=>new THREE.Vector3(...a)));l.computeLineDistances();}
export function createView(container){
  const scene=new THREE.Scene();scene.background=new THREE.Color(0x46939f);
  const camera=new THREE.OrthographicCamera(-20,20,15,-15,.1,120);
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});renderer.setPixelRatio(Math.min(2,devicePixelRatio));renderer.outputColorSpace=THREE.SRGBColorSpace;container.append(renderer.domElement);
  scene.add(new THREE.HemisphereLight(0xfff2d7,0x578194,2.2));
  const sun=new THREE.DirectionalLight(0xffefd8,2.5);sun.position.set(-20,30,14);scene.add(sun);
  const water=new THREE.Mesh(new THREE.PlaneGeometry(110,1100),mat(0x4594a2));water.rotation.x=-Math.PI/2;water.position.set(0,-.01,-480);scene.add(water);
  const ship=makeShip();scene.add(ship);
  const wreckSmoke=new THREE.Group();scene.add(wreckSmoke);wreckSmoke.visible=false;
  for(let i=0;i<6;i++){
    const puff=new THREE.Mesh(new THREE.IcosahedronGeometry(.3,0),new THREE.MeshBasicMaterial({color:i%2?0x777d7c:0x444d51,transparent:true,depthWrite:false}));
    wreckSmoke.add(puff);
  }
  const fireworks=new THREE.Group();scene.add(fireworks);fireworks.visible=false;
  const fireworkColors=[0xffdd68,0xff779b,0xc6a1ff,0xa6f3be];
  for(let i=0;i<40;i++){
    const spark=new THREE.Mesh(new THREE.IcosahedronGeometry(.14,0),new THREE.MeshBasicMaterial({color:fireworkColors[Math.floor(i/10)],transparent:true,depthWrite:false}));
    fireworks.add(spark);
  }
  const shadow=new THREE.Mesh(new THREE.CircleGeometry(.95,32),new THREE.MeshBasicMaterial({color:0x265d6b,transparent:true,opacity:.25,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.position.y=.025;scene.add(shadow);
  const ownershipRing=new THREE.Mesh(new THREE.RingGeometry(1.4,1.49,64),
    new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide,depthWrite:false}));
  ownershipRing.rotation.x=-Math.PI/2;scene.add(ownershipRing);
  const wake=line(0xf2f9e2,false);points(wake,[[-.95,.06,.7],[-.53,.06,-.35],[0,.06,-1.12],[.53,.06,-.35],[.95,.06,.7]]);ship.add(wake);
  const boundary=new THREE.Group();scene.add(boundary);
  const goal=new THREE.Mesh(new THREE.RingGeometry(2.8,3,64),new THREE.MeshBasicMaterial({color:0xc4f7a6,side:THREE.DoubleSide}));goal.rotation.x=-Math.PI/2;goal.position.y=.08;scene.add(goal);
  const cloudUniforms={center:{value:new THREE.Vector2()},radius:{value:22},time:{value:0}};
  const cloud=new THREE.Mesh(new THREE.PlaneGeometry(2200,2200),new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:cloudUniforms,
    vertexShader:'varying vec2 ground; void main(){vec4 p=modelMatrix*vec4(position,1.0);ground=p.xz;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader:'varying vec2 ground;uniform vec2 center;uniform float radius;uniform float time;void main(){vec2 p=ground-center;float n=sin(ground.x*.40+sin(ground.y*.26+time*.12))*sin(ground.y*.32-time*.17);float d=length(p);float a=smoothstep(radius-2.0+n*1.2,radius+2.0+n*1.2,d);gl_FragColor=vec4(mix(vec3(.57,.73,.74),vec3(.74,.83,.82),n*.25+.5),a*.96);}'
  }));cloud.rotation.x=-Math.PI/2;cloud.position.set(0,.08,-480);scene.add(cloud);
  // A few inexpensive repeating ripples, moving in world space with time.
  const ripples=[];
  for(let z=0;z<9;z++)for(let x=0;x<9;x++){
    const l=line(0xa8d7d8,false);points(l,[[-.32,.03,0],[0,.03,-.045],[.32,.03,0]]);scene.add(l);ripples.push({l,x,z});
  }
  const walls=new Map(),ropes=new Map(),pickups=new Map(),reefs=new Map(),shots=new Map(),aims=new Map(),mines=new Map(),blasts=new Map(),beams=new Map();
  const shotMotion=createShotInterpolator(),enemyMotion=createShotInterpolator(),enemyShips=new Map();
  let state,current=null,mapBuilt=false,snapshotAt=0;
  function resize(){const w=container.clientWidth||1,h=container.clientHeight||1,aspect=w/h,v=27;camera.left=-v*aspect/2;camera.right=v*aspect/2;camera.top=v/2;camera.bottom=-v/2;camera.updateProjectionMatrix();renderer.setSize(w,h,false);}
  new ResizeObserver(resize).observe(container);resize();
  function update(s){if(!s.ship)return;
    const now=performance.now();
    if(state&&(s.round!==state.round||s.encounterSerial!==state.encounterSerial)){
      for(const m of [walls,ropes,pickups,reefs,shots,aims,mines,blasts,beams,enemyShips])synchronize(m,[],()=>{},()=>{});
      for(const child of [...boundary.children]){boundary.remove(child);child.geometry?.dispose();child.material?.dispose();}
      current=null;mapBuilt=false;shotMotion.update([],0,now,false);enemyMotion.update([],0,now,false);
    }
    shotMotion.update(s.shots||[],s.elapsed,now,s.phase==='playing');
    enemyMotion.update(s.enemies||[],s.elapsed,now,s.phase==='playing');state=s;snapshotAt=now;
    if(!mapBuilt&&s.bounds){
      mapBuilt=true;
      const {left,right,start,end}=s.bounds,length=start-end;
      for(const x of [left-2,right+2]) {
        box(boundary,4,2.0,length,x,.95,(start+end)/2,mat(0x827a68));
        box(boundary,3.9,.15,length,x,2.02,(start+end)/2,mat(0x81936d));
      }
      box(boundary,right-left+8,1,2,0,.5,start+1,mat(0x827a68));
      box(boundary,right-left+8,1,2,0,.5,end-1,mat(0x827a68));
    }
    if(s.goal){goal.position.set(s.goal.x,.12,s.goal.z);goal.scale.setScalar(s.goal.r/3);}
  }
  function synchronize(map,list,make,apply){
    const ids=new Set(list.map(p=>p.id));
    for(const [id,o] of map)if(!ids.has(id)){scene.remove(o);o.userData.healthBar?.remove();map.delete(id);o.traverse(a=>{if(a.geometry)a.geometry.dispose();if(a.material)a.material.dispose();if(a.isInstancedMesh)a.dispose();});}
    for(const p of list){let o=map.get(p.id);if(!o){o=make(p);map.set(p.id,o);scene.add(o);}apply(o,p);}
  }
  function frame(t){
    requestAnimationFrame(frame);
    if(!state)return;
    const s=state.ship;
    if(!current)current={...s};
    const alpha=state.phase==='playing'?.22:1;
    current.x+=(s.x-current.x)*alpha;current.z+=(s.z-current.z)*alpha;
    current.heading+=(((s.heading-current.heading+540)%360)-180)*alpha;
    const sink=state.phase==='sinking'&&state.sinking?sinkingPose(state.sinking.elapsed+Math.max(0,t-snapshotAt),state.sinking.duration):null;
    ship.position.set(current.x,-(sink?.depth??0),current.z);
    ship.rotation.set(0,-current.heading*Math.PI/180,sink?.tilt??0,'YXZ');
    ship.visible=s.hp>0||!!sink?.visible;
    shadow.visible=ownershipRing.visible=s.hp>0;
    wreckSmoke.visible=!!sink&&sink.smoke>0;
    if(sink){
      wreckSmoke.position.set(s.x,0,s.z);
      for(const [i,puff] of wreckSmoke.children.entries()){
        const age=Math.max(0,sink.progress*1.4-i*.055),a=i*2.4;
        puff.position.set(Math.cos(a)*(.18+age*.8),.65+age*2.7,Math.sin(a)*(.18+age*.8));
        puff.scale.setScalar(.5+age*2.6);puff.material.opacity=sink.smoke*.55*Math.min(1,age*8);
      }
    }
    shadow.position.set(current.x,.025,current.z);
    ownershipRing.position.set(current.x,.10,current.z);
    wake.visible=state.phase==='playing'&&s.hp>0&&s.speed>.1;wake.material.opacity=Math.min(.85,.20+s.speed*.19);
    fireworks.visible=state.phase==='triumph'&&!!state.celebration;
    if(fireworks.visible){
      const elapsed=(state.celebration.elapsed+Math.max(0,t-snapshotAt))/1000;
      fireworks.position.set(current.x,0,current.z);
      for(const [i,spark] of fireworks.children.entries()){
        const group=Math.floor(i/10),age=(elapsed-group*.75)/1.7,angle=(i%10)*Math.PI/5;
        spark.visible=age>=0&&age<1;
        if(!spark.visible)continue;
        const a=group*Math.PI/2+.4,spread=age*2.5;
        spark.position.set(Math.cos(a)*5+Math.cos(angle)*spread,3.1+Math.sin(angle)*spread*.8-age*age*.9,Math.sin(a)*5+Math.sin(angle)*spread*.35);
        spark.material.opacity=1-age;spark.scale.setScalar(1-age*.6);
      }
    }
    camera.position.set(current.x,30,current.z+24);camera.lookAt(current.x,0,current.z);camera.updateMatrixWorld();
    cloudUniforms.center.value.set(current.x,current.z);cloudUniforms.radius.value=s.sight;cloudUniforms.time.value=t/1000;
    goal.visible=!!state.goal&&Math.hypot(s.x-state.goal.x,s.z-state.goal.z)<=s.sight+(state.goal?.r??3);
    for(const {l,x,z} of ripples){const cell=4;
      l.position.set(Math.floor(current.x/cell)*cell+(x-4)*cell+Math.sin(x+z)*1.1,.035,Math.floor(current.z/cell)*cell+(z-4)*cell+Math.sin(x*z+1)*1.2);
      l.visible=Math.hypot(l.position.x-current.x,l.position.z-current.z)<s.sight;
      l.material.opacity=.21+.14*Math.sin(t/800+x+z);
    }
    synchronize(reefs,state.reefs||[],p=>makeReef(p.r,p.kind),(o,p)=>{o.position.set(p.x,0,p.z);});
    synchronize(walls,state.walls||[],p=>{
      const g=new THREE.Group();box(g,p.w,1.15,p.d,0,.575,0,mat(0x96918a));
      box(g,p.w+.08,.14,p.d+.08,0,1.16,0,mat(0xb8b5a7));return g;
    },(o,p)=>{o.position.set(p.x,0,p.z);o.children[0].material.color.setHex(p.hp/p.maxHp>.5?0x96918a:0x625b53);});
    const renderedShots=shotMotion.sample(t);
    synchronize(pickups,state.pickups||[],makeTreasure, (o,p)=>{const rope=renderedShots.find(s=>s.pickupId===p.id);animateTreasure(o,rope?{...p,x:rope.x,z:rope.z}:p,t);});
    synchronize(mines,state.mines||[],p=>makeMine(p.r),(o,p)=>{
      o.position.set(p.x,.32+.045*Math.sin(t/550+p.id),p.z);
    });
    synchronize(enemyShips,enemyMotion.sample(t),p=>{
      const o=p.type==='boss'?makeBoss(p):p.type==='tower'?makeTower():p.type==='chaser'?makeChaser():p.type==='cannon'||p.type==='supply'?makeCannonShip():makeAttacker();
      if(p.type==='supply'){o.scale.setScalar(.85);const cargo=makeTreasure({kind:p.cargo});cargo.position.set(0,.85,.65);cargo.scale.setScalar(.9);o.add(cargo);}
      const bar=document.createElement('div');bar.className=p.type==='boss'?'enemy-health boss-health':'enemy-health';bar.setAttribute('aria-hidden','true');
      bar.append(document.createElement('div'));container.append(bar);o.userData.healthBar=bar;return o;
    },(o,p)=>{
      o.position.set(p.x,0,p.z);o.rotation.y=-p.heading*Math.PI/180;
      const bar=o.userData.healthBar,projected=new THREE.Vector3(p.x,0,p.z).project(camera);
      const w=container.clientWidth,h=container.clientHeight,pct=Math.max(0,Math.min(100,p.hp/p.maxHp*100));
      const bx=(projected.x+1)*w/2,by=(1-projected.y)*h/2+Math.max(10,h*.025)+(p.type==='boss'?12:0);
      bar.hidden=bx<0||bx>w||by<0||by>h;
      bar.style.left=bx+'px';bar.style.top=by+'px';
      bar.firstElementChild.style.width=pct+'%';
      bar.firstElementChild.style.background=pct>65?'#78d791':pct>25?'#ffcc65':'#ed6667';
      for(const [i,puff] of (o.userData.smoke??[]).entries()){
        const progress=((t/1200+i/3)%1+1)%1;
        puff.position.set(.1+progress*.28*Math.sin(p.id+1),1.35+progress*1.25,.08+progress*.30);
        puff.scale.setScalar(.6+progress*1.5);puff.material.opacity=(1-progress)*.55;
      }
    });
    synchronize(blasts,state.explosions||[],makeBlast,(o,p)=>{
      if(o.userData.started===undefined)o.userData.started=t-Math.max(0,state.elapsed-p.startedAt)*1000;
      const age=Math.max((t-o.userData.started)/1000,state.elapsed-p.startedAt);
      const boss=p.kind==='boss',progress=p.id==='crew'&&sink?sink.burst:Math.max(0,Math.min(1,age/(boss?1.4:p.duration)));
      const [ring,flash]=o.children;
      o.position.set(p.x,0,p.z);o.visible=boss?age<p.duration:progress<1;
      if(boss){
        const pose=sinkingPose(age*1000,p.duration*1000),wreck=o.userData.wreck;
        wreck.visible=pose.visible;wreck.position.y=-pose.depth*(p.bodyRadius??2.25)/.9;
        wreck.rotation.set(0,-(p.heading??0)*Math.PI/180,pose.tilt,'YXZ');
      }
      const shipBurst=!!o.userData.splash;
      const size=boss?1.9:1,ringRadius=boss?Math.min(5,p.radius):shipBurst?Math.min(2.8,p.radius*.72):p.radius;
      ring.scale.setScalar(Math.max(.12,ringRadius*progress));ring.material.opacity=(1-progress)*.9;
      flash.scale.setScalar(size*(.32+Math.min(progress,.4)*1.5));flash.material.opacity=Math.max(0,1-progress*2.6);
      if(shipBurst){
        const rise=4*progress*(1-progress);
        for(const [i,droplet] of o.userData.splash.entries()){
          const a=i*Math.PI*2/8,spread=size*(.15+progress*1.35)*(i%2===0?1:.58);
          droplet.position.set(Math.cos(a)*spread,.15+size*rise*(i%2===0?1.7:2.8),Math.sin(a)*spread);
          droplet.scale.set(.65*(1-progress)+.15,1.1+rise*1.8,.65*(1-progress)+.15);
          droplet.material.opacity=(1-progress)*.88;
        }
        for(const [i,flame] of o.userData.fire.entries()){
          const a=i*Math.PI*2/5,spread=size*(.15+progress*.75);
          flame.position.set(Math.cos(a)*spread,.45+rise*.8,Math.sin(a)*spread);
          flame.scale.setScalar(size*(.6+Math.min(progress,.45)*1.8));
          flame.material.opacity=Math.max(0,1-progress*2);
        }
      }
    });
    synchronize(shots,renderedShots,makeProjectile,(o,p)=>updateProjectile(o,p,t,state,current));
    synchronize(ropes,renderedShots.filter(p=>p.kind?.startsWith('harpoon')&&p.pickupId!==undefined),p=>makeTracer(p.color,1,false),(o,p)=>{
      paintTracer(o,[{a:new THREE.Vector3(current.x,.45,current.z),b:new THREE.Vector3(p.x,.38,p.z),width:.065}]);
    });
    synchronize(beams,state.beams||[],p=>{
      const g=new THREE.Group();g.add(makeTracer(p.color,1,false),makeTracer(0xffffff,1,false));return g;
    },(o,p)=>{
      if(o.userData.started===undefined)o.userData.started=t-Math.max(0,state.elapsed-p.startedAt)*1000;
      const age=Math.max(0,(t-o.userData.started)/1000,state.elapsed-p.startedAt),fade=Math.max(0,1-age/p.duration);
      const len=Math.hypot(p.dx,p.dz),ox=p.x-current.x,oz=p.z-current.z;
      // Only draw the part of the beam inside the crew's sight circle.
      const ux=len?p.dx/len:0,uz=len?p.dz/len:0,b=ox*ux+oz*uz,disc=b*b+s.sight*s.sight-ox*ox-oz*oz;
      const lo=disc>0?Math.max(0,-b-Math.sqrt(disc)):0,hi=disc>0?Math.min(len,-b+Math.sqrt(disc)):0;
      const a=new THREE.Vector3(p.x+ux*lo,.9,p.z+uz*lo),end=new THREE.Vector3(p.x+ux*hi,.9,p.z+uz*hi);
      o.visible=fade>0&&hi>lo;
      for(const [i,part] of o.children.entries()){
        paintTracer(part,o.visible?[{a,b:end,width:(i?.11:.38)*(.4+.6*p.charge)*(.5+.5*fade)}]:[]);
        part.children[0].material.opacity=fade;
      }
    });
    synchronize(aims,state.aims||[],p=>{
      const g=new THREE.Group(),beam=makeTracer(p.color,64);g.add(beam);
      if(p.weapon==='laser'){
        const glow=new THREE.Mesh(new THREE.SphereGeometry(.35,12,8),new THREE.MeshBasicMaterial({color:p.color||0xffffff,transparent:true,depthWrite:false}));
        g.add(glow);
      }
      if(p.weapon==='mortar'){
        const cluster=new THREE.Group();
        const count=p.landings?.length??1;
        for(let shell=0;shell<count;shell++){
          const ring=new THREE.Group();
          for(const [i,color] of [0x20272b,p.color||0xffffff].entries()){
            const width=i?.055:.14,part=new THREE.Mesh(new THREE.RingGeometry(p.blastRadius-width/2,p.blastRadius+width/2,64),
              new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide,transparent:true,opacity:shell===0?.9:.55,depthWrite:false}));
            part.rotation.x=-Math.PI/2;part.position.y=.012*i;part.renderOrder=1+i;ring.add(part);
          }
          if(shell===0){
            const cooldown=new THREE.Group();
            for(const [i,color] of [0x20272b,p.color||0xffffff].entries()){
              for(const angle of [-Math.PI/4,Math.PI/4]){
                const part=new THREE.Mesh(new THREE.PlaneGeometry(p.blastRadius*.82,i?.09:.18),
                  new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide,depthWrite:false}));
                part.rotation.set(-Math.PI/2,0,angle);part.position.y=.026+.012*i;part.renderOrder=3+i;cooldown.add(part);
              }
            }
            ring.add(cooldown);ring.userData.cooldown=cooldown;
          }
          cluster.add(ring);
        }
        g.add(cluster);
      }
      return g;
    },(o,p)=>{
      const a=p.angle*Math.PI/180,dx=Math.sin(a),dz=-Math.cos(a),offset=p.launchOffset??1,
        intended=p.range+(p.weapon==='mortar'?offset:0),range=Math.max(0,Math.min(intended,s.sight-1.0));
      const segments=[];
      for(let d=offset;d<range&&segments.length<64;d+=.54){
        const end=Math.min(d+.26,range);
        segments.push({a:new THREE.Vector3(current.x+dx*d,.15,current.z+dz*d),
          b:new THREE.Vector3(current.x+dx*end,.15,current.z+dz*end),width:.085});
      }
      paintTracer(o.children[0],segments);
      if(p.weapon==='laser'){
        const glow=o.children[1],charge=p.charge??0;
        glow.position.set(current.x+dx*.55,.95,current.z+dz*.55);
        glow.scale.setScalar(.3+charge*1.7);glow.material.opacity=.3+charge*.65;glow.visible=charge>0;
      }
      const cluster=p.weapon==='mortar'?o.children[1]:null;if(cluster){const landings=p.landings??[{x:dx*intended,z:dz*intended}];
        cluster.children.forEach((ring,i)=>{const point=landings[i];ring.visible=!!point&&Math.hypot(point.x,point.z)<=s.sight;if(ring.userData.cooldown)ring.userData.cooldown.visible=!!p.coolingDown;if(point)ring.position.set(current.x+point.x,.17,current.z+point.z);});}
    });
    renderer.render(scene,camera);
  }
  requestAnimationFrame(frame);
  return {update};
}
