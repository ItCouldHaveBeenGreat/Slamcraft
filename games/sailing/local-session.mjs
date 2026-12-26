import { createRoomCore } from './room-core.mjs';
import { createEncounter, defaults } from './model.mjs';

export const scenarios=Object.freeze([
  Object.freeze({id:'dev-gunner',name:'Gunner — stationary ship',role:'gunner-1',description:'Open water, fixed heading, real aim and cannon fire.'}),
]);
const gunnerCourse=Object.freeze({left:-50,right:50,start:50,end:-50,goal:null,reefs:[]});
class LocalRoomError extends Error {
  constructor(status,message){super(message);this.status=status;}
}

// No fetch, WebSocket, credentials or remote endpoints. The same authority receives
// the same player commands via an in-process link rather than a network socket.
export function createLocalSession({mode='solo',clock=()=>Date.now(),onState=()=>{},onError=()=>{}}={}) {
  const scenario=scenarios.find(s=>s.id===mode);
  if(mode!=='solo'&&!scenario)throw Error('Unknown local scenario.');
  let nextId=0,displayState,playerState,closed=false;
  const service=createRoomCore({
    clock,secret:()=>String(++nextId),makeInvite:()=>({}),RoomError:LocalRoomError,maxRooms:1,roomLifetimeMs:Infinity,
    countdownMs:scenario?0:5000,
    encounterFactory:scenario?()=>createEncounter(defaults,gunnerCourse):createEncounter,
  });
  const room=service.create();
  const open=(member,receive)=>service.connect(member.key,{
    send:message=>{if(message.type==='state')receive(structuredClone(message));else if(message.type==='error')onError(message.message);},
    close(){},
  });
  const display=open(room,s=>displayState=s);
  let fixture;
  if(scenario){
    fixture=open(service.join({invite:room.invite,name:'Stationary fixture'}),()=>{});
    fixture.receive({type:'ready',ready:true});
  }
  const member=service.join({invite:room.invite,name:'You'});
  const player=open(member,s=>playerState=s);
  if(scenario)player.receive({type:'ready',ready:true});
  function tick(dt=1/30,broadcast=true){
    if(closed)return;
    service.tick(dt,broadcast);
    if(broadcast&&displayState&&playerState)onState({...displayState,you:playerState.you});
  }
  // A neutral connected fixture occupies the helm only in the private test room.
  // Two ticks advance the zero-duration readiness countdown before the first frame.
  if(scenario){service.tick(0,false);service.tick(0,false);}
  return {
    tick,
    send(packet){
      if(closed||packet?.type==='role')return;
      player.receive(packet);
    },
    close(){closed=true;player.disconnect();fixture?.disconnect();display.disconnect();},
  };
}
