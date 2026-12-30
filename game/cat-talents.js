import { strikeHP } from './combat-scale.js';
import { chosen } from './talents.js';
import { CELL } from './grid.js';
import { blocked, horizontal, vertical } from './terrain.js';
import { staminaLimit } from './vitals.js';
import { swordDamage } from './sword.js';
import { hop } from './slime-motion.js';
import { parrySword } from './fungal-mantis.js';
import { mix, surface } from './art.js';

export const shadowDuration=h=>chosen(h,20,'a')?5:4;

export function refund(h,attack) {
  if(!attack.fromShadow || h.species!=='cat' || !chosen(h,20,'b'))return;
  attack.fromShadow=false; // A sweep can connect with several targets.
  const limit=staminaLimit(h);
  h.stamina=Math.min(limit,h.stamina+1);
  if(h.stamina===limit)h.staminaRecovery=0;
}

export function holdWall(h,wall,dir,input,dt,jumped,x) {
  if(h.species!=='cat' || !chosen(h,10,'a'))return 0;
  if(!wall || dir || input.down || jumped || h.dash || h.climbing || h.hurt || x!==h.x) {
    h.wallRelease=0;
    return 0;
  }
  h.wallRelease=(h.wallRelease||0)+dt;
  return h.wallRelease<=1.5+1e-9 ? wall : 0;
}

export function rebound(h,wall) {
  if(h.species==='cat' && chosen(h,10,'b'))h.catTravel=-wall*CELL;
}

// Add a fixed distance over the first part of the jump, before collision resolution.
export function extraTravel(h,dt) {
  if(!h.catTravel)return 0;
  if(h.grounded || h.dash || h.hurt || h.climbing || h.vy>=0) {
    h.catTravel=0;
    return 0;
  }
  const dx=Math.sign(h.catTravel)*Math.min(Math.abs(h.catTravel),CELL*dt/.2);
  h.catTravel-=dx;
  return dx;
}

function destination(g,dx) {
  const {h,map}=g;
  const x=h.x+dx;
  return x>=map.west+12 && x<=map.east-12 && horizontal(g,h,x)===x;
}

export function ultimate(g) {
  const h=g.h;
  if(h.species!=='cat' || h.hp<=0 || h.stun || h.grab || h.dash || h.action ||
     h.charge || h.hurt || g.noclip || g.respawn>0 || g.expedition)return false;
  if(chosen(h,30,'a')) {
    const dx=h.face*6*CELL;
    if(!(h.shadow>0) || !destination(g,dx))return false;
    g.catStep={x:h.x,y:h.y,end:h.x+dx,age:0};
    h.x+=dx;
    h.wall=0;
    h.climbing=false;
    h.grounded=vertical(g,h,h.y+1)===h.y;
    if(!h.grounded)h.coyote=0;
    return true;
  }
  if(!chosen(h,30,'b') || g.catCopies)return false;
  const bodies=[-1,1].map(side=>{
    const dx=side*CELL;
    return {x:h.x+(destination(g,dx)?dx:0),y:h.y,face:h.face,species:'cat',
      grounded:h.grounded,vx:0,vy:0,stride:0,tool:0,hurt:0};
  });
  g.catCopies={bodies,left:3};
  return true;
}

export function tickCat(g,dt) {
  if(g.expedition || g.respawn>0 || g.h.hp<=0 || g.noclip) {
    g.catStep=g.catCopies=null;
    g.h.catTravel=g.h.wallRelease=0;
    return;
  }
  if(g.catStep && (g.catStep.age+=dt)>=.45)g.catStep=null;
  const copies=g.catCopies;
  if(!copies)return;
  copies.left-=dt;
  if(copies.left<1e-9)g.catCopies=null;
  else if(copies.spent)copies.age+=dt;
}

const ordinary=a=>a?.tool===0 && !a.heavy && !a.fangMove && !a.counter && !a.finish && !a.down;

export function repeatSwing(g,a,targets,inReach,damageMob) {
  const copies=g.catCopies;
  if(copies.spent || !ordinary(a))return;
  copies.spent=true;
  copies.pose={tool:0,index:a.index,strong:a.strong};
  copies.age=0;
  for(const body of copies.bodies) {
    body.face=a.face;
    if(blocked(g,body.x,body.y))continue;
    for(const m of targets) {
      if(m.hp<=0 || !inReach(g,body,m,false,false,a.reach) || parrySword(m))continue;
      // Keep the same fractional ledger as the hero, without crit, combo or ambush.
      const damage=swordDamage(m,.3*strikeHP);
      if(damage)damageMob(g,m,m.y-hop(m),body.face,damage,{poise:0},body.x,a.damageType);
    }
  }
}

let silhouette;
export function drawCatTalents(b,g,cam,drawHero,effect,options) {
  const step=g.catStep;
  if(step) {
    for(const x of [step.x,step.end])effect(b,'poof',x-cam,step.y,step.age);
    if(options.trails && step.age<.22) {
      for(let i=1;i<12;i++) {
        const x=step.x+(step.end-step.x)*i/12-cam;
        b.star(x,step.y-15+Math.sin(i*2)*6,2-step.age*8,'d2a9fa');
      }
    }
  }
  const copies=g.catCopies;
  if(!copies)return;
  silhouette??=surface(121,109);
  const alpha=Math.round(148*Math.min(1,copies.left*4));
  for(const body of copies.bodies) {
    const x=Math.round(body.x-cam), y=Math.round(body.y);
    const windup=!copies.spent && ordinary(g.h.action) && g.h.action.t<.18;
    const action=windup ? g.h.action : copies.spent && copies.age<.27 ? {...copies.pose,t:.18+copies.age} : null;
    const face=windup ? action.face : body.face;
    silhouette.data.fill(0);
    drawHero(silhouette,{...body,face,action},60,75,g.t,null,false);
    const data=silhouette.data;
    for(let i=0;i<data.length;i++)if(data[i]>>>24)
      data[i]=(mix(data[i],'a97add',.52)&0xffffff)|(alpha<<24);
    b.blit(silhouette,x-60,y-75);
    if(action && action.t>=.12)effect(b,'slash',x,y+5,action.t-.12,face);
  }
}
