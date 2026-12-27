// Snapshot-to-cue adapter, separate from browser audio for deterministic tests.
// Baseline a newly connected display; consume only live, confirmed events.
export function createCueTracker(){
  let previous=null,serial=null,lastId=0,count=null;
  function reset(){previous=null;serial=null;lastId=0;count=null;}
  function update(s){
    const cues=[],fresh=previous!==null,changed=serial!==s.encounterSerial;
    if(changed){serial=s.encounterSerial;lastId=0;count=null;}
    const events=s.sounds??[];
    for(const e of events){
      if(e.id>lastId&&fresh&&!changed&&s.elapsed-e.at<=.35)cues.push(e.kind);
      lastId=Math.max(lastId,e.id);
    }
    const intro=s.phase==='countdown'||s.phase==='next',n=Math.ceil(s.remaining/1000);
    const waiting=s.phase==='next'&&!s.players?.some(p=>p.role==='helm'&&p.connected);
    if(intro&&!waiting&&n>0&&n!==count){cues.push('tick');count=n;}
    if(!intro)count=null;
    if(fresh&&s.phase!==previous){
      if(s.phase==='playing'&&s.goRemaining>0&&(previous==='countdown'||previous==='next'))cues.push('go');
      if(s.phase==='celebrating'||s.phase==='triumph'||s.phase==='won')cues.push(s.phase==='triumph'?'victory':'success');
    }
    previous=s.phase;return cues;
  }
  return {update,reset};
}

// Battle has its own soundtrack; the lobby uses disco regardless of encounter.
export function encounterMusicTrack(encounter){
  return encounter==='battle'?'battle-music.mp3':'encounter-music.mp3';
}

export function soundtrackForState(shared,phase,encounter){
  if(!shared)return null;
  if(phase==='lobby')return 'disco-music.mp3';
  if(phase==='playing')return encounterMusicTrack(encounter);
  return null;
}

// Cache each selected track, keep at most one playing source, and never start
// a stale decode after the encounter changes or ends.
export function createEncounterMusic(load=async(ctx,track)=>{
  const response=await fetch(new URL('./'+track,import.meta.url));
  if(!response.ok)throw Error('Music unavailable');
  return ctx.decodeAudioData(await response.arrayBuffer());
}){
  let context,output,wanted=false,track=encounterMusicTrack(),source;
  const buffers=new Map(),loading=new Set(),failed=new Set();
  function stop(){if(!source)return;try{source.stop();source.disconnect();}catch{}source=null;}
  function sync(){
    if(!wanted||failed.has(track)||context?.state!=='running'){stop();return;}
    if(buffers.has(track)){
      if(source)return;
      try{source=context.createBufferSource();source.buffer=buffers.get(track);source.loop=true;source.connect(output);source.start();}catch{failed.add(track);stop();}
    }else if(!loading.has(track)){
      const key=track,ctx=context;loading.add(key);
      Promise.resolve().then(()=>load(ctx,key)).then(data=>{buffers.set(key,data);sync();}).catch(()=>{failed.add(key);if(track===key)stop();});
    }
  }
  return {set(on,ctx,destination,nextTrack=track){
    if(nextTrack!==track){stop();track=nextTrack;}
    wanted=!!on;context=ctx;output=destination;sync();
  }};
}

// Compact non-musical Web Audio effects: filtered noise, pitched transients,
// and single bell-like cues. Music uses a single decoded, pre-rendered loop.
export function createSoundPlayer({onChange=()=>{}}={}){
  let ctx,master,musicGain,noiseBuffer,enabled=true,musicTrack=null;const music=createEncounterMusic();const active=new Set(),last=new Map();
  try{enabled=localStorage.getItem('sailing:sound')!=='off';}catch{}
  function notify(){onChange({enabled,unlocked:ctx?.state==='running'});}
  async function unlock(){
    if(!enabled)return;
    try{
      if(!ctx){
        const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;if(!Audio)return;
        ctx=new Audio();master=ctx.createGain();master.gain.value=.48;master.connect(ctx.destination);musicGain=ctx.createGain();musicGain.gain.value=.42;musicGain.connect(master);
        noiseBuffer=ctx.createBuffer(1,Math.floor(ctx.sampleRate*.95),ctx.sampleRate);
        const data=noiseBuffer.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
      }
      await ctx.resume();syncMusic();notify();
    }catch{notify();}
  }
  function toggle(){
    enabled=!enabled;try{localStorage.setItem('sailing:sound',enabled?'on':'off');}catch{}
    if(master)master.gain.setValueAtTime(enabled?.48:0,ctx.currentTime);
    syncMusic();if(enabled)void unlock();notify();
  }
  function syncMusic(){music.set(enabled&&!!musicTrack,ctx,musicGain,musicTrack??undefined);}
  function setMusic(track){musicTrack=track;syncMusic();}
  function voice(source,gain,at,duration){
    active.add(source);source.onended=()=>{active.delete(source);source.disconnect();gain.disconnect();};
    source.start(at);source.stop(at+duration);
  }
  function tone(at,hz,end,duration,volume,type='sine'){
    if(active.size>=24)return;
    const o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(hz,at);
    o.frequency.exponentialRampToValueAtTime(end,at+duration);g.gain.setValueAtTime(.001,at);g.gain.linearRampToValueAtTime(volume,at+.012);g.gain.exponentialRampToValueAtTime(.001,at+duration);
    o.connect(g);g.connect(master);voice(o,g,at,duration);
  }
  function noise(at,frequency,duration,volume,type='lowpass'){
    if(active.size>=24)return;
    const o=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();o.buffer=noiseBuffer;f.type=type;f.frequency.value=frequency;
    g.gain.setValueAtTime(volume,at);g.gain.exponentialRampToValueAtTime(.001,at+duration);
    o.connect(f);f.connect(g);g.connect(master);voice(o,g,at,duration);
  }
  function play(kind){
    if(!enabled||ctx?.state!=='running')return;
    const t=ctx.currentTime,interval=kind==='rapid'?.09:kind==='explosion'||kind==='splash'?.1:.075;
    if(t-(last.get(kind)??-Infinity)<interval)return;last.set(kind,t);
    switch(kind){
      case 'cannon':noise(t,850,.24,.45);tone(t,120,38,.27,.35,'triangle');break;
      case 'laser':tone(t,1200,210,.28,.23,'triangle');noise(t,3000,.10,.12,'bandpass');break;
      case 'rapid':noise(t,2400,.08,.20);tone(t,200,100,.07,.12,'triangle');break;
      case 'torpedo':noise(t,1800,.32,.20,'bandpass');tone(t,260,65,.3,.16);break;
      case 'impact':noise(t,500,.19,.32);tone(t,145,75,.14,.22,'triangle');break;
      case 'splash':noise(t,1300,.28,.22);tone(t,95,50,.18,.16);break;
      case 'explosion':case 'sinking':case 'boss':{
        const heavy=kind!=='explosion';noise(t,heavy?800:1200,heavy?.8:.38,heavy?.52:.36);
        tone(t,heavy?100:135,35,heavy?.7:.33,.33,'triangle');break;
      }
      case 'treasure':tone(t,1150,950,.20,.18);break;
      case 'tick':tone(t,650,650,.12,.19,'triangle');break;
      case 'go':tone(t,520,900,.35,.22,'triangle');break;
      case 'success':case 'victory':tone(t,660,990,.55,.23,'triangle');noise(t+.08,2700,.45,.13,'highpass');break;
    }
  }
  notify();return {unlock,toggle,play,setMusic};
}
