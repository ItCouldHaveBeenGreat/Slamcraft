import { createRoomCore } from './room-core.mjs';
import {scenarios,scenarioRoomOptions} from './scenarios.mjs';
export {scenarios} from './scenarios.mjs';

class LocalRoomError extends Error {
  constructor(status,message){super(message);this.status=status;}
}

// No fetch, WebSocket, credentials or remote endpoints. The same authority receives
// the same player commands via an in-process link rather than a network socket.
export function createLocalSession({mode='solo',clock=()=>Date.now(),onState=()=>{},onError=()=>{}}={}) {
  const scenario=scenarios.find(s=>s.id===mode);
  if(!['solo','solo-battle','solo-minefield'].includes(mode)&&!scenario)throw Error('Unknown local scenario.');
  let nextId=0,displayState,playerState,closed=false;
  const service=createRoomCore({
    clock,secret:()=>String(++nextId),makeInvite:()=>({}),RoomError:LocalRoomError,maxRooms:1,roomLifetimeMs:Infinity,
    ...scenarioRoomOptions(mode,scenario),
  });
  const room=service.create(undefined,mode==='solo-battle'||mode==='dev-battle'?'battle':mode==='solo-minefield'||mode==='dev-minefield'?'minefield':'chase');
  const open=(member,receive)=>service.connect(member.key,{
    send:message=>{if(message.type==='state')receive(structuredClone(message));else if(message.type==='error')onError(message.message);},
    close(){},
  });
  const display=open(room,s=>displayState=s);
  let fixture;
  if(scenario&&scenario.role!=='helm'){
    fixture=open(service.join({invite:room.invite,name:'Stationary fixture'}),s=>{if(scenario.id==='dev-upgrades-gunner'&&s.phase==='upgrading'&&s.draft?.remaining){fixture.receive({type:'upgrade',rollId:s.draft.rollId,cardId:s.draft.options[0].id});}});
    fixture.receive({type:'ready',ready:true});
  }
  const member=service.join({invite:room.invite,name:'You'});
  const player=open(member,s=>playerState=s);
  if(scenario){player.receive({type:'role',role:scenario.role});player.receive({type:'ready',ready:true});}
  function tick(dt=1/30,broadcast=true){
    if(closed)return;
    service.tick(dt,broadcast);
    if(broadcast&&displayState&&playerState)onState({...displayState,you:playerState.you,weapon:playerState.weapon,draft:playerState.draft,nextBuild:playerState.nextBuild,nextHull:playerState.nextHull,upgrades:playerState.upgrades,reward:playerState.reward,gold:playerState.gold});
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
