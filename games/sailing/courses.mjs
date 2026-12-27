// Hand-authored course data; runtime state is created by the encounter.
export const chaserWave=(delay=30)=>[-1.8,1.8].map(x=>({at:delay,spawn:{type:'chaser',lane:x<0?0:1,x,z:0,heading:0}}));
export function enclosureWalls(x,z,half=2.5,prefix='cache'){
  return [{id:prefix+'-n',x,z:z-half,w:2*half+.5,d:.5},{id:prefix+'-s',x,z:z+half,w:2*half+.5,d:.5},
    {id:prefix+'-w',x:x-half,z,w:.5,d:2*half-.5},{id:prefix+'-e',x:x+half,z,w:.5,d:2*half-.5}];
}
export const map = Object.freeze({
  harpoonBots:true,walls:enclosureWalls(-12,-136),salvage:[{id:'gold-cache',x:-12,z:-136,kind:'gold'},{id:'repair-1',x:13,z:-80,kind:'repair'}],
  gunnerBots:true,pursuit:{firstAt:18,interval:13,tripleAt:44,lateInterval:24},chaserLanes:[-13,13,-16,16],
  towers:[{id:7,reefId:1,bearing:90},{id:8,reefId:9,bearing:90},
    {id:9,reefId:21,bearing:15},{id:10,reefId:22,bearing:165}],
  left: -18, right: 18, start: 4, end: -283,
  goal: { x: 0, z: -273, r: 3 },
  // Inlet: enter from the south and reverse course. Cache: clear ring and survive towers.
  pickups:[{id:0,x:-15.4,z:-98.35,r:.7},{id:1,x:-12.5,z:-185.5,r:.7}],
  reefs: [
    [0,-12.6,2.6],[-8,-25.9,3.1],[5,-39.9,3.4],[0,-56.7,3.8],[-5,-73.5,2.7],
    [4,-93.8,4.7],[-3,-110.6,3.8],[0,-128.8,4.1],[8,-144.9,3.5],[-6,-162.4,3.8],
    [0,-179.2,4.5],[3,-196,3.2],[-4,-214.2,4.4],[7,-231.7,4],[-2,-249.2,3.8],
    [-8,-263.9,3.1],
    // Overlapping rocky arm and cap form a single closed-north inlet against the west cliff.
    [-9.3,-85.85,3.65],[-9.3,-91.85,3.65],[-9.3,-97.85,3.65],[-9.3,-103.85,3.65],[-15,-104.85,3.6],
    // Two high-risk tower islands flanking the fortified cache.
    [-15,-174.5,2.4],[-15,-196.5,2.4],
  ].map(([x,z,r],id)=>({id,x,z,r,kind:id>=16?'rock':['rock','palm','coral'][id%3]})),
  mines: [
    [4,-6.3],[-3,-19.6],[3,-32.2],[.4,-32.2],[-2.2,-32.2],[-2,-47.6],[5,-64.4],[2.4,-64.4],[-.2,-64.4],[-3,-83.3],
    [1,-101.5],[4,-120.4],[-4,-136.5],[2,-153.3],[5,-170.8],[-4,-187.6],
    [0,-205.1],[3,-222.6],[-4,-240.8],[5,-257.6],
    // Six overlapping hull-contact circles form a closed ring; all chain together.
    [-10,-185.5],[-11.25,-187.665],[-13.75,-187.665],[-15,-185.5],[-13.75,-183.335],[-11.25,-183.335],
  ].map(([x,z],id)=>({id,x,z,...(id>=20?{rewardCache:true}:{})})),
  enemies:[...[[-8,-33.6],[-7,-77.7],[-9,-141.4],[-7,-209.3]].map(([x,z],id)=>({id,x,z,type:'explosive',heading:180})),
    ...[[-8,-58.1],[-9,-120.4],[-8,-189]].map(([x,z],id)=>({id:id+4,x,z,type:'cannon',heading:180}))],
});
// The row positions and openings are hand-authored; expansion merely assigns mine IDs.
export const minefieldRows=Object.freeze([
  {z:-26.6,side:1},{z:-58.8,side:-1},{z:-91,side:1},{z:-123.2,side:-1},
  {z:-155.4,side:1},{z:-187.6,side:-1},{z:-219.8,side:1},
]);
const mineString=[-17,-14.4,-11.8,-8.75,-6.15,-3.55,-.5,2.1,4.7];
export const minefieldMap=Object.freeze({
  salvage:[{id:'gold-1',x:-13,z:-96,kind:'gold'},{id:'repair-1',x:13,z:-146,kind:'repair'}],
  encounter:'minefield',gunnerBots:true,harpoonBots:true,clearMines:true,pursuit:{firstAt:18,interval:13,tripleAt:44,lateInterval:24},
  left:-18,right:18,start:4,end:-255,goal:{x:0,z:-245,r:3},mineRows:minefieldRows,
  mines:minefieldRows.flatMap(({z,side},row)=>mineString.map((x,i)=>({id:row*mineString.length+i,x:x*side,z}))),
  reefs:[[-9,-42.7,2.2],[8,-75.6,2.4],[-8,-137.2,2.4],[8,-202.3,2.6]].map(([x,z,r],id)=>({id,x,z,r,kind:['palm','coral','rock'][id%3]})),
  pickups:[{id:0,x:-11,z:-31.6,r:.7},{id:1,x:11,z:-128.2,r:.7},{id:2,x:11,z:-192.6,r:.7},
    {id:3,x:14.5,z:-63.8,r:.7},{id:4,x:-14.5,z:-224.8,r:.7}],
  enemies:[{id:0,type:'cannon',x:-9,z:-46.2,heading:180},{id:1,type:'explosive',x:10,z:-105.7,heading:180},
    {id:2,type:'cannon',x:10,z:-168,heading:180},{id:3,type:'explosive',x:-10,z:-234.5,heading:180}],
});
export const courseFor=mode=>mode==='battle'?battleMap:mode==='minefield'?minefieldMap:map;
export const battleMap=Object.freeze({
  encounter:'battle',bossId:0,goalRadius:3,gunnerBots:true,harpoonBots:true,convoyInterval:35,
  left:-30,right:30,start:35,end:-35,goal:null,reefs:[],mines:[],
  pickups:[],
  enemies:[{id:0,type:'boss',x:0,z:-14,heading:180}],
});
