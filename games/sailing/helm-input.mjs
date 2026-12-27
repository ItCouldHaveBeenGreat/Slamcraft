import {normalizeHelmVector} from './model.mjs';

// Client-side two-axis lever. A normal pointer release latches the command;
// cancellation/disconnection resets it. The server still expires stale input.
export function createHelmLever(){
  let value={x:0,y:0},latched=false;
  function set(x,y){
    value={x:Math.max(-1,Math.min(1,x)),y:Math.max(-1,Math.min(1,y))};latched=true;return {...value};
  }
  function release(){return {...value};}
  function cancel(){latched=false;value={x:0,y:0};return {...value};}
  function command(){return latched?{...value}:null;}
  return {set,release,cancel,command};
}

// Equal pixel scale on both axes, even if the pad becomes rectangular on a narrow screen.
export function directionStickPoint(clientX,clientY,rect){
  const radius=Math.min(rect.width,rect.height)*.45;
  if(radius<=0)return {x:0,y:0};
  return normalizeHelmVector((clientX-rect.left-rect.width/2)/radius,(rect.top+rect.height/2-clientY)/radius);
}
