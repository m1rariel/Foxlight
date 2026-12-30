import { c, limit, mix, surface } from './art.js';
import { danger, warning, attackAge, attackFrame, bossPosition, bossX } from './boss-fight.js';
import { roots, spores, heart } from './boss-portrait-grove.js';
import { king, guardian } from './boss-portrait-regalia.js';
import { devourer, titan } from './boss-portrait-giants.js';

import { serpent } from './boss-mirror-art.js';

const artists = {crystal:serpent,valley:roots,mushroom:spores,desert:king,frost:devourer,jungle:heart,depths:titan,sky:guardian};
const {sin,PI,round} = Math;
const altarImages=new Map();
const luminance=v=>((v&255)*2+((v>>8)&255)*3+((v>>16)&255))/1530;

function ease(v) {
  const a=limit(v);
  return a*a*(3-2*a);
}

// Joint offsets in portrait pixels, relative to each creature's own resting
// pose. Wind-up and release can move in opposite directions.
function gesture(kind,wind,snap,progress) {
  switch(kind) {
    case 'melee': return [-13*wind+10*snap,6*wind+9*snap,0];
    case 'rush': return [-7*wind+5*snap,16*wind+5*snap,Math.sin(progress*4*PI)*snap];
    case 'wave': return [9*wind-5*snap,14*wind+13*snap,0];
    case 'rain': return [7*wind-11*snap,-9*wind-19*snap,0];
    case 'split': return [12*wind+10*snap,5*wind-7*snap,0];
    case 'bolt': return [-9*wind+13*snap,-5*wind-3*snap,0];
    case 'burst': return [-11*wind+8*snap,13*wind-10*snap,0];
    default: return [0,0,0];
  }
}

// Seconds on the normalized pose clock. A stone fist hangs at the top
// and settles late, the serpent coils slowly then releases in a few frames.
// The instant of contact and the end of recovery stay fixed for every rig.
const phrasing={
  //            load   release  hold   drag
  valley:      [.55,   .16,    .17,   1.15],
  mushroom:    [.44,   .22,    .06,   1.25],
  jungle:      [.67,   .09,    .08,   1.12],
  crystal:     [.76,   .08,    .045,   .82],
  desert:      [.58,   .13,    .21,    .94],
  frost:       [.64,   .12,    .09,    .88],
  depths:      [.52,   .205,   .22,   1.22],
  sky:         [.62,   .24,    .10,   1.06],
};

// All secondary motion samples the same combat clock. Delay the trailing
// pieces, never the point of contact. No previous frame needed after a load.
export function bossPose(t,phase,intro,hit,m,illusion=false) {
  t*=1.6;
  const state=m??{phase,time:0};
  const ready=intro>=1 && !state.intro;
  const impact=ready && danger(state);
  const warningNow=ready && warning(state);
  const age=warningNow ? attackAge(state) : -1;
  const move=warningNow && state.pattern ? attackFrame(state) : null;
  const [load,release,hold,drag]=phrasing[state.arena]??[.68,.105,.125,1];
  const drive=ease(1+age/release);
  const wind=ease((age+.90)/load)*(1-drive);
  const snap=drive*(1-ease((age-hold)/(.6-hold)));
  const [reach,lift,stride]=gesture(move?.kind,wind,snap,move?.progress);
  const turn=phase===2 ? limit(state.change??1) : 0;
  const hurt=illusion?0:limit((state.hurt??(hit ? .16 : 0))/.16);
  const change=ease(turn/.78);
  return {
    t,phase,impact,hurt,change,reach,lift,
    stride:move?.kind==='rush'?stride:sin(state.field?.walk??0)*limit(Math.abs(state.field?.speed??0)/55),
    arenaX:state.arena?bossPosition(state):bossX,
    kind:move?.kind??'native',active:impact,
    progress:move?.progress??(impact?age/.6:limit(1+age/.9)),
    facing:(move || state.field) && state.target>(state.field?.origin??state.field?.x??bossX) ? -1 : 1,
    both:['rain','split','burst','wave'].includes(move?.kind),
    sweep:move?.kind==='melee'?snap-wind*.4:0,
    enter:ease(intro), open:ease((intro-.24)/.68),
    flare:sin(PI*ease(turn/.58)),
    recoil:hurt ? sin(PI*Math.sqrt(1-hurt)) : 0,
    // Front-load preparation, hold the silhouette, then snap into contact.
    wind,
    strike:impact ? snap : 0,
    snap,
    trail:delay=>{
      const lag=Math.min(.33,delay*drag);
      const settle=hold+.02+lag;
      return ease(1+(age-lag)/release)*(1-ease((age-settle)/(.6-settle)));
    },
    wave:(rate,offset=0)=>sin(t*rate+offset),
  };
}

// Leave room under the HUD for the titan on its ledge, the king's raised
// staff and the mushroom copies directly below the phase label.
export function bossScale(id) {
  if(id==='depths')return 1.3;
  if(id==='desert' || id==='mushroom')return 1.35;
  return 1.45;
}

// Scale geometry before rasterisation. Moving pieces share a snapped pivot,
// while fine glints and the thinnest outlines stay one pixel wide.
function painter(b,x,y,paint,scale,dir=1) {
  const size=v=>round(v*scale);
  const extent=v=>Math.max(1,size(v));
  const X=u=>x+dir*size(u),Y=v=>y+size(v);
  function at(u,v,side=1) { return painter(b,X(u),Y(v),paint,scale,dir*side); }
  function oval(col,u,v,rx,ry) { b.oval(X(u),Y(v),size(rx),size(ry),paint(col)); }
  function rect(col,u,v,w=1,h=1) { b.r(X(u)-(dir<0?extent(w)-1:0),Y(v),extent(w),extent(h),paint(col)); }
  function line(col,width,...points) {
    for(let i=2;i<points.length;i+=2)
      b.line(X(points[i-2]),Y(points[i-1]),X(points[i]),Y(points[i+1]),paint(col),extent(width));
  }
  function poly(col,...points) {
    for(let i=0;i<points.length;i+=2) {
      points[i]=X(points[i]);
      points[i+1]=Y(points[i+1]);
    }
    b.poly(paint(col),...points);
  }
  // Split a tapered shape along its ridge. Broad end is kept at the pivot.
  function blade(u,v,a,z,width,dark,mid,light) {
    const dx=a-u,dy=z-v,scale=width/(Math.hypot(dx,dy)||1);
    const nx=-dy*scale,ny=dx*scale,m=u+.36*dx,n=v+.36*dy;
    poly(dark,u,v,m+nx,n+ny,a,z,m-nx,n-ny);
    poly(mid,u,v,m+nx*.72,n+ny*.72,a,z,m-nx*.66,n-ny*.66);
    poly(light,u,v,m-nx*.7,n-ny*.7,a,z);
  }
  return {at,oval,rect,line,poly,blade};
}

function tint(pose,illusion) {
  if(!pose.hurt && !illusion) return v=>v;
  if(pose.hurt>=.85) return ()=>'fff4dc';
  const palette=new Map();
  return color=>{
    if(palette.has(color))return palette.get(color);
    const v=c(color);
    const adjusted=illusion ? mix('402d61','c894e4',luminance(v)) : mix(v,'ffdfbf',pose.hurt*.65);
    palette.set(color,adjusted);
    return adjusted;
  };
}

export function drawBoss(b,biome,x,y,t,phase,intro=1,hit=false,illusion=false,m,flashes=true) {
  const paint=artists[biome];
  if(!paint)return;
  const pose=bossPose(t,phase,intro,hit,m,illusion);
  const p=painter(b,round(x),round(y),tint(flashes?pose:{...pose,hurt:0},illusion),bossScale(biome),pose.facing);
  paint(p,pose);
}

export function drawAltarPortrait(b,biome,x,y) {
  let image=altarImages.get(biome);
  if(!image) {
    const gold=color=>mix('62371d','fff4ae',luminance(c(color)));
    image=surface(76,58,canvas=>{
      const p=painter(canvas,38,58,gold,bossScale(biome)*.36);
      artists[biome](p,bossPose(.35,1,1,false));
    });
    altarImages.set(biome,image);
  }
  b.blit(image,x-38,y-58);
}
