import { CELL } from './grid.js';
import { lerp, limit } from './art.js';
import { blade, venomDrop } from './mob-attack-art.js';

// Local joint positions from abdomen to venom sac, followed by the sharp tip.
// The attack is live on its first tick, so the snap starts just before contact.
const rest=[[-14,-15],[-21,-19],[-24,-26],[-24,-34],[-22,-42],[-17,-48],[-10,-49],[-3,-39]];
const raised=[[-15,-16],[-21,-24],[-21,-34],[-15,-43],[-4,-48],[7,-47],[17,-41],[24,-31]];
const loaded=[[-14,-16],[-24,-22],[-29,-32],[-29,-44],[-21,-54],[-9,-58],[3,-56],[12,-46]];
const cast=[[-16,-15],[-23,-20],[-27,-27],[-24,-35],[-16,-38],[-9,-33],[-7,-24],[0,-14]];
const reach=5*CELL;
const strike=[[-9,-18],[2,-23],[16,-25],[30,-26],[44,-24],[58,-21],[reach-9,-17],[reach,-12]];
const pinned=[[-9,-18],[3,-22],[17,-24],[31,-23],[45,-20],[59,-16],[reach-6,-10],[reach,0]];
const ease=t=>{t=limit(t);return t*t*(3-2*t);};
const tween=(from,to,t)=>from.map(([x,y],i)=>[lerp(x,to[i][0],t),lerp(y,to[i][1],t)]);

// Release the plates in order. Both ends still arrive on the combat key.
function uncoil(from,to,t) {
  return from.map(([x,y],i)=>{
    const f=ease((t-.024*i)/.832);
    return [lerp(x,to[i][0],f),lerp(y,to[i][1],f)-4*Math.sin(Math.PI*f)];
  });
}

export function articulated(m) {
  const a=m.ai;
  return m.id==='scorpion' && m.hp>0 && !m.respawn && !m.stun && !m.freeze && !!a &&
    !a.hiddenSand && (a.venomMove==='sting' || a.venomMove==='arc') &&
    (m.warning || m.attacking || (a.state==='recover' && a.tailReleased && (a.stuck || a.time<.36)));
}

// Each value identifies one part supplied by a world-space attack overlay.
// False keeps the complete bundled sprite, including death and stun poses.
export function attackLayer(m,heldBy) {
  if(!m.ai || m.hp<=0 || m.respawn>0 || m.stun>0 || m.freeze>0) return false;
  if(m.id==='scorpion') {
    if(articulated(m)) return 'tail';
    if(!m.ai.hiddenSand && m.ai.venomMove==='claw' && (m.warning || m.attacking)) return 'claws';
  }
  if(m.id==='crab' && (heldBy===m || m.attacking || (m.warning && m.ai.move==='grab'))) return 'claw';
  if(m.id==='mimic' && (heldBy===m || (m.attacking && m.ai.mimicMove==='tongue' && !m.didHit))) return 'tongue';
  if(m.id==='cobra' && m.warning && m.ai.venomMove==='feint') return 'tongue';
  return false;
}

function pose(a) {
  const arc=a.venomMove==='arc', wind=a.venomHeavy?loaded:raised;
  if(a.state==='warning') {
    const t=limit(a.time/a.windup);
    const lift=uncoil(rest,wind,t/.72);
    if(arc) return uncoil(lift,cast,(t-.72)/.28);
    return uncoil(lift,strike,(t-.86)/.14);
  }
  if(a.state==='attack') {
    const t=limit(a.time/a.duration);
    if(arc) return uncoil(cast,raised,t);
    return a.venomHeavy?tween(strike,pinned,ease((t-.6)/.4)):strike;
  }
  if(a.stuck) {
    const delay=a.comboPending ? .6 : 1.3;
    return uncoil(pinned,rest,(a.time-delay+.18)/.18);
  }
  if(arc) return uncoil(raised,rest,a.time/.36);
  return a.time<.18?uncoil(strike,raised,a.time/.18):uncoil(raised,rest,(a.time-.18)/.18);
}

const ink='21182f';
function hook(b,px,py,tx,ty,dir) {
  b.oval(px,py,6,5,ink);
  b.oval(px,py,5,4,'167270');
  b.oval(px+dir,py-1,3,2,'4fb994');
  b.r(px-1,py-3,3,1,'d5ff99');
  blade(b,px+dir,py,tx,ty,-dir*3,7,'18364b','409e63','bcfa63');
  b.r(tx,ty,1,1,'fff6d8');
}

export function buriedTail(b,x,feet,dir,time) {
  const rise=Math.round(Math.sin(time*3));
  b.oval(x,feet-1,14,2,'815036');
  b.oval(x,feet-2,12,2,'cf8a49');
  b.oval(x-dir*4,feet-5,5,5,ink);
  b.oval(x-dir*4,feet-6,4,3,'bc5543');
  hook(b,x,feet-11+rise,x+dir*9,feet-6+rise,dir);
  b.oval(x-dir*3,feet-2,7,2,'ac713e');
  b.r(x-6,feet-4,6,1,'ffd685');
  b.r(x+6,feet-3,3,1,'f2bc66');
}

export function drawTail(b,m,x,feet) {
  const a=m.ai, dir=a.dir||m.dir||1;
  const joints=pose(a).map(([u,v])=>[x+dir*Math.round(u),feet+Math.round(v)]);
  const [tx,ty]=joints.pop();
  let px=x-dir*12,py=feet-13;
  for(const [u,v] of joints) {
    b.line(px,py,u,v,ink,7);
    b.line(px,py,u,v,'73344a',4);
    px=u;py=v;
  }
  for(let i=0;i<joints.length-1;i++) {
    const [u,v]=joints[i], [nextX,nextY]=joints[i+1];
    // Facets broaden as the armour slides apart during extension.
    const rx=Math.abs(nextX-u)>10?7:5,ry=Math.abs(nextY-v)>9?6:5;
    b.oval(u,v,rx,ry,ink);
    b.oval(u,v,rx-1,ry-1,'73344a');
    b.poly('bc5543',u-rx+1,v-1,u-1,v-ry+1,u+rx-1,v-1,u+2,v+2,u-2,v+2);
    b.poly('f18d54',u-rx+1,v-1,u-1,v-ry+1,u+rx-1,v-1,u,v-2);
    b.r(u-2,v-ry+1,3,1,'ffd685');
    b.r(u-1,v-1,2,3,'ffcb58');
  }
  hook(b,px,py,tx,ty,dir);
  if(a.venomMove==='arc' && m.warning) venomDrop(b,tx,ty,Math.round(4*ease(a.time/a.windup)));
  if(a.stuck && a.state==='recover' && ty>=feet-1) {
    const t=limit(a.time/.24);
    for(const side of [-1,1]) {
      b.r(tx+side*4-1,feet-2,3,2,'cf8a49');
      b.r(tx+side*(4+5*t),feet-2-16*t*(1-t),2,1,'ffd685');
    }
  }
}
