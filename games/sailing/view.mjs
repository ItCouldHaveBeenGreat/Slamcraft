import { createShotInterpolator } from './presentation.mjs';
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
function makeShip() {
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
function makeReef(r) {
  const g=new THREE.Group();
  const base=new THREE.Mesh(new THREE.CylinderGeometry(r,r, .12,12),mat(0x83c2b5));base.position.y=.05;g.add(base);
  const sand=new THREE.Mesh(new THREE.CylinderGeometry(r*.98,r*.98,.20,12),mat(0xe1ca98));sand.position.y=.15;g.add(sand);
  const stone=new THREE.Mesh(new THREE.CylinderGeometry(r*.71,r*.85,.65,7),mat(0x879179));stone.position.y=.49;g.add(stone);return g;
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
    fragmentShader:'varying vec2 ground;uniform vec2 center;uniform float radius;uniform float time;void main(){vec2 p=ground-center;float n=sin(ground.x*.40+sin(ground.y*.26+time*.12))*sin(ground.y*.32-time*.17);float d=length(p);float a=smoothstep(radius-3.0+n*1.2,radius+4.0+n*1.2,d);gl_FragColor=vec4(mix(vec3(.57,.73,.74),vec3(.74,.83,.82),n*.25+.5),a*.90);}'
  }));cloud.rotation.x=-Math.PI/2;cloud.position.set(0,.08,-480);scene.add(cloud);
  // A few inexpensive repeating ripples, moving in world space with time.
  const ripples=[];
  for(let z=0;z<9;z++)for(let x=0;x<9;x++){
    const l=line(0xa8d7d8,false);points(l,[[-.32,.03,0],[0,.03,-.045],[.32,.03,0]]);scene.add(l);ripples.push({l,x,z});
  }
  const reefs=new Map(),shots=new Map(),aims=new Map();
  const shotMotion=createShotInterpolator();
  let state,current=null,mapBuilt=false;
  function resize(){const w=container.clientWidth||1,h=container.clientHeight||1,aspect=w/h,v=27;camera.left=-v*aspect/2;camera.right=v*aspect/2;camera.top=v/2;camera.bottom=-v/2;camera.updateProjectionMatrix();renderer.setSize(w,h,false);}
  new ResizeObserver(resize).observe(container);resize();
  function update(s){if(!s.ship)return;
    shotMotion.update(s.shots||[],s.elapsed,performance.now(),s.phase==='playing');state=s;
    if(!mapBuilt&&s.bounds){
      mapBuilt=true;
      const {left,right,start,end}=s.bounds,length=start-end;
      for(const x of [left-2,right+2]) {
        box(boundary,4,2.0,length,x,.95,(start+end)/2,mat(0x827a68));
        box(boundary,3.9,.15,length,x,2.02,(start+end)/2,mat(0x81936d));
      }
      box(boundary,right-left+8,1,2,0,.5,start+1,mat(0x827a68));
      box(boundary,right-left+8,1,2,0,.5,end-1,mat(0x827a68));
      if(s.goal)goal.position.set(s.goal.x,.12,s.goal.z);
    }
  }
  function synchronize(map,list,make,apply){
    const ids=new Set(list.map(p=>p.id));
    for(const [id,o] of map)if(!ids.has(id)){scene.remove(o);map.delete(id);o.traverse(a=>{if(a.geometry)a.geometry.dispose();if(a.material)a.material.dispose();});}
    for(const p of list){let o=map.get(p.id);if(!o){o=make(p);map.set(p.id,o);scene.add(o);}apply(o,p);}
  }
  function frame(t){
    requestAnimationFrame(frame);
    if(!state)return;
    const s=state.ship;
    if(!current)current={...s};
    const alpha=.22;
    current.x+=(s.x-current.x)*alpha;current.z+=(s.z-current.z)*alpha;
    current.heading+=(((s.heading-current.heading+540)%360)-180)*alpha;
    ship.position.set(current.x,0,current.z);ship.rotation.y=-current.heading*Math.PI/180;
    shadow.position.set(current.x,.025,current.z);
    ownershipRing.position.set(current.x,.10,current.z);
    wake.visible=s.speed>.1;wake.material.opacity=Math.min(.85,.20+s.speed*.19);
    camera.position.set(current.x,30,current.z+24);camera.lookAt(current.x,0,current.z);
    cloudUniforms.center.value.set(current.x,current.z);cloudUniforms.radius.value=s.sight;cloudUniforms.time.value=t/1000;
    goal.visible=!!state.goal&&Math.hypot(s.x-state.goal.x,s.z-state.goal.z)<=s.sight+3;
    for(const {l,x,z} of ripples){const cell=4;
      l.position.set(Math.floor(current.x/cell)*cell+(x-4)*cell+Math.sin(x+z)*1.1,.035,Math.floor(current.z/cell)*cell+(z-4)*cell+Math.sin(x*z+1)*1.2);
      l.visible=Math.hypot(l.position.x-current.x,l.position.z-current.z)<s.sight;
      l.material.opacity=.21+.14*Math.sin(t/800+x+z);
    }
    synchronize(reefs,state.reefs||[],p=>makeReef(p.r),(o,p)=>{o.position.set(p.x,0,p.z);});
    synchronize(shots,shotMotion.sample(t),p=>new THREE.Mesh(new THREE.SphereGeometry(.11,8,6),new THREE.MeshBasicMaterial({color:p.color||0x242a2e})),(o,p)=>o.position.set(p.x,.28,p.z));
    synchronize(aims,state.aims||[],p=>line(p.color||0xffffff,true),(o,p)=>{
      const a=p.angle*Math.PI/180,dx=Math.sin(a),dz=-Math.cos(a),range=Math.max(0,Math.min(p.range,s.sight-1.0));
      points(o,[[current.x+dx,.15,current.z+dz],[current.x+dx*range,.15,current.z+dz*range]]);
    });
    renderer.render(scene,camera);
  }
  requestAnimationFrame(frame);
  return {update};
}
