// Only consecutive visible positions may supply movement or action edges.
const swings=new WeakMap();
let nextSwing=0;
const empty=Object.freeze({still:false,retreating:false,jumping:false,flurry:false,vx:0,vy:0});
const fresh=()=>({time:0,stillTime:0,jumps:[],swings:[],sample:null,...empty});
export function observeHero(m,h,perception,dt) {
  if(!perception.engaged) {m.observation=null;return empty;}
  const o=m.observation ||= fresh();
  const elapsed=Number.isFinite(dt)&&dt>0?dt:0;
  // Difficulty changes recognition and memory, never observed movement speed.
  const adaptation=perception.adaptation??1;
  o.time+=elapsed;
  while(o.time-o.jumps[0]>3*adaptation) o.jumps.shift();
  while(o.time-o.swings[0]>1.2*adaptation) o.swings.shift();
  Object.assign(o,empty);
  if(!perception.visible) {o.sample=null;o.stillTime=0;return empty;}
  const x=h.x,y=h.y,grounded=!!h.grounded,action=h.action;
  if(!Number.isFinite(x)||!Number.isFinite(y)) {o.sample=null;o.stillTime=0;return empty;}
  let swing=null;
  if(action?.tool===0) {
    if(!swings.has(action)) swings.set(action,++nextSwing);
    swing=swings.get(action);
  }
  const previous=o.sample;
  o.sample={x,y,grounded,swing};
  const newSwing=swing!==null&&swing!==o.lastSwing;
  if(swing!==null) o.lastSwing=swing;
  if(previous && elapsed>0 && elapsed<=.25) {
    const vx=(x-previous.x)/elapsed,vy=(y-previous.y)/elapsed;
    // A teleport is a new observation, never an extreme predicted lunge.
    if(Math.hypot(vx,vy)>700) {
      o.jumps=[];o.swings=[];o.stillTime=0;return empty;
    }
    o.vx=vx;o.vy=vy;
    o.stillTime=Math.hypot(vx,vy)<6?o.stillTime+elapsed:0;
    o.still=o.stillTime+1e-8>=.2/adaptation;
    o.retreating=vx*Math.sign(x-m.x)>12;
    if(previous.grounded&&!grounded&&vy< -12) o.jumps.push(o.time);
  } else o.stillTime=0;
  if(newSwing) o.swings.push(o.time);
  if(o.jumps.length>2) o.jumps.shift();
  if(o.swings.length>2) o.swings.shift();
  o.jumping=o.jumps.length>=2;o.flurry=o.swings.length>=2;
  return {still:o.still,retreating:o.retreating,jumping:o.jumping,flurry:o.flurry,vx:o.vx,vy:o.vy};
}
