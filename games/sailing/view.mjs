import {isMortar} from './attributes.mjs';
import { createShotInterpolator, sinkingPose } from './presentation.mjs';
import {THREE} from './three-runtime.mjs';
import {mat,box,makeShip,makeCannonShip,makeBoss,makeTower,makeChaser,makeAttacker,makeReef,makeTreasure,animateTreasure,makeMine,makeTracer,paintTracer,makeProjectile,updateProjectile,makeBlast,line,points} from './visual-assets.mjs';
import {shortestTurn} from './geometry.mjs';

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
    if(!state||!container.clientWidth||!container.clientHeight)return;
    const s=state.ship;
    if(!current)current={...s};
    const alpha=state.phase==='playing'?.22:1;
    current.x+=(s.x-current.x)*alpha;current.z+=(s.z-current.z)*alpha;
    current.heading+=shortestTurn(current.heading,s.heading)*alpha;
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
    synchronize(mines,state.mines||[],p=>{
      if(!p.deployed)return makeMine(p.r);
      const g=new THREE.Group(),body=makeMine(.65,p.color);
      const ring=new THREE.Mesh(new THREE.RingGeometry(p.r-.045,p.r+.045,48),
        new THREE.MeshBasicMaterial({color:p.color||0xffffff,side:THREE.DoubleSide,transparent:true,opacity:.7,depthWrite:false}));
      ring.rotation.x=-Math.PI/2;ring.position.y=.10;g.add(body,ring);return g;
    },(o,p)=>{
      const bob=.32+.045*Math.sin(t/550+(p.shotId??p.id));
      if(p.deployed){o.position.set(p.x,0,p.z);o.children[0].position.y=bob;}
      else o.position.set(p.x,bob,p.z);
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
      if(p.kind==='impact'){
        ring.scale.setScalar(p.radius*(.22+.78*progress));ring.material.opacity=(1-progress)*.95;
        flash.scale.setScalar(.2+.3*progress);flash.material.opacity=Math.max(0,1-progress*4);
        return;
      }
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
      if(isMortar(p.weapon)){
        const cluster=new THREE.Group();
        const count=p.landings?.length??1;
        for(let shell=0;shell<count;shell++){
          const ring=new THREE.Group();
          for(const [i,color] of [0x20272b,p.color||0xffffff].entries()){
            const width=i?.055:.14,radius=p.triggerRadius??p.blastRadius,part=new THREE.Mesh(new THREE.RingGeometry(radius-width/2,radius+width/2,64),
              new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide,transparent:true,opacity:shell===0?.9:.55,depthWrite:false}));
            part.rotation.x=-Math.PI/2;part.position.y=.012*i;part.renderOrder=1+i;ring.add(part);
          }
          if(shell===0){
            const cooldown=new THREE.Group();
            for(const [i,color] of [0x20272b,p.color||0xffffff].entries()){
              for(const angle of [-Math.PI/4,Math.PI/4]){
                const part=new THREE.Mesh(new THREE.PlaneGeometry((p.triggerRadius??p.blastRadius)*.82,i?.09:.18),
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
        intended=p.range+(isMortar(p.weapon)?offset:0),range=Math.max(0,Math.min(intended,s.sight-1.0));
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
      const cluster=isMortar(p.weapon)?o.children[1]:null;if(cluster){const landings=p.landings??[{x:dx*intended,z:dz*intended}];
        cluster.children.forEach((ring,i)=>{const point=landings[i];ring.visible=!!point&&Math.hypot(point.x,point.z)<=s.sight;if(ring.userData.cooldown)ring.userData.cooldown.visible=!!p.coolingDown;if(point)ring.position.set(current.x+point.x,.17,current.z+point.z);});}
    });
    renderer.render(scene,camera);
  }
  requestAnimationFrame(frame);
  return {update};
}


// Cosmetic turntable: reuse the actual crew mesh, not a second interpretation of it.
// Keep one lightweight scene per client; animate only while the draft is visible.
export function createShipPreview(container){
  const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-2,2,2,-2,.1,40);
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(1.5,devicePixelRatio));renderer.outputColorSpace=THREE.SRGBColorSpace;
  container.append(renderer.domElement);
  camera.position.set(4,3.5,5);camera.lookAt(0,.9,0);
  scene.add(new THREE.HemisphereLight(0xfff2d7,0x578194,2.2));
  const sun=new THREE.DirectionalLight(0xffefd8,2.5);sun.position.set(-4,6,3);scene.add(sun);
  const ship=makeShip();ship.rotation.y=.4;scene.add(ship);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let active=false,frameId=null,last=null;
  function draw(){renderer.render(scene,camera);}
  function resize(){
    if(!active)return;
    const width=container.clientWidth,height=container.clientHeight;
    if(!width||!height)return;
    const aspect=width/height,half=Math.max(1.45,1.45/aspect);
    camera.left=-half*aspect;camera.right=half*aspect;camera.top=half;camera.bottom=-half;camera.updateProjectionMatrix();
    renderer.setSize(width,height,false);draw();
  }
  function frame(now){
    frameId=null;if(!active||reduced.matches)return;
    if(last!==null)ship.rotation.y+=Math.min(.1,(now-last)/1000)*Math.PI/9;
    last=now;draw();frameId=requestAnimationFrame(frame);
  }
  function syncMotion(){
    if(frameId!==null)cancelAnimationFrame(frameId);
    frameId=null;last=null;
    if(active){resize();if(!reduced.matches)frameId=requestAnimationFrame(frame);}
  }
  new ResizeObserver(resize).observe(container);
  reduced.addEventListener('change',syncMotion);
  return {setActive(value){if(active===value)return;active=value;syncMotion();}};
}
