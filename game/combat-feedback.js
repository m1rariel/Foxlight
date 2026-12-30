import { eliteSize } from './elite.js';

export const mimicBarOffset=m=>54*eliteSize(m);

export function mobBarOffset(m) {
  if(m.id==='mimic')return mimicBarOffset(m);
  return m.id==='scorpion' || m.id==='cobra'?Math.ceil(71*eliteSize(m)):39;
}

export const particleCount=(quality,count)=>quality==='off'?0:quality==='low'?Math.ceil(count/3):count;

export function showMobBar(m,t) {
  return Number.isFinite(m.damagedAt) && (m.perception?.engaged || m.warning || m.attacking ||
    t-Math.max(m.damagedAt,m.lastCombatAt??0)<3);
}

// The AI also records hitAt for a parry. Only a real impact lights the body.
export function impactCanvas(b,m,t) {
  if(!m || !(t>=m.impactAt && t-m.impactAt<.055))return b;
  const canvas=Object.create(b);
  canvas.blit=(sprite,x,y,flip)=>b.blit(sprite,x,y,flip,true);
  return canvas;
}

export function mobImpact(g,m,y,dir,raw,power,swing,impactX) {
  m.impactAt=g.t;
  if(swing?.strong)g.shake=Math.max(g.shake,.115);
  // Carrying fractions across hits can make a protected hit round up to full damage.
  const armor=power<raw || m.modifiers?.includes('armored') || m.ai?.state==='shell' ||
    (m.id==='golem' && !(m.stun>0)) ||
    (m.id==='snail' && m.attacking && m.ai?.canopyMove==='push') ||
    (m.id==='crab' && m.ai?.state!=='opening' && (impactX-m.x)*(m.dir||1)>=0);
  if(armor || swing?.critical)
    g.effects.push({id:'impact',x:m.x,y:y-14,dir,t:0,armor,critical:!!swing?.critical});
  return !!armor;
}

export function parryImpact(g,m,dir) {
  m.parryAt=g.t;
  m.parryDir=dir;
  g.sounds.push('parry');
}

// Small directional spray behind the actors over the existing PixelFX
// hit-spark (MIT, Copyright (c) 2026 Hugo Duprez). No gameplay RNG.
export function drawImpact(b,a,cam,particles='high') {
  if(a.t>=.32 || particles==='off')return;
  const step=particles==='low'?3:1;
  const x=a.x-cam, t=a.t;
  if(a.critical)for(let i=0;i<9;i+=step) {
    const f=t/(.23+.03*(i%4));
    if(f>=1)continue;
    const angle=i*2.4, radius=14+(16+i)*(2-f)*f;
    const u=x+a.dir*(Math.cos(angle)*radius+5*f),v=a.y+Math.sin(angle)*radius*.72+8*f*f;
    b.star(u,v,f<.45?3:1,'ffb21f');
    b.p(u,v,'fff69c');
  }
  if(a.armor)for(let i=0;i<7;i+=step) {
    if(t>=.21+.017*i)continue;
    const dx=a.dir*(i%2?1:-1),u=x+dx*(11+(32+i*9)*t),v=a.y-(i*17%63+26)*t+240*t*t;
    const tilt=Math.round(Math.sin(i+25*t)*2);
    b.line(u,v,u+tilt,v+2,'608aa5');
    b.line(u+1,v,u+tilt+1,v+1,'c0dde7');
    b.p(u+1,v,'f2fdff');
  }
}

export function drawDamageEdges(b,g) {
  const fade=1-(g.t-g.heroHitAt)/.24;
  if(!(fade>0 && fade<=1))return;
  for(let i=0;i<5;i++) {
    const inset=i*3,alpha=.44*fade*(1-i/5);
    for(const x of [inset,b.w-inset-3])b.shade(x,inset,3,b.h-2*inset,'e52937',alpha);
    for(const y of [inset,b.h-inset-3])b.shade(inset+3,y,b.w-2*inset-6,3,'e52937',alpha);
  }
}
