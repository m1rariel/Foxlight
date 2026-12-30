import { limit, mix, pal, random, surface } from './art.js';
import { defeatPose } from './boss-exit.js';
import { bossFeet, bossPosition } from './boss-fight.js';
import { drawBoss } from './boss-art.js';
import { largeMiniPortrait } from './mini-portrait.js';

const {abs, round, floor, sin, cos, PI} = Math;
const materials = {
  valley:   pal('97452b e7993b fff79a'),
  mushroom: pal('924eb6 d894f1 99ffdb'),
  desert:   pal('a55935 f3a64a fff1a0'),
  frost:    pal('4773ad 70d7fc ecfffe'),
  jungle:   pal('3b7540 9bd544 f4ff99'),
  crystal:  pal('6d4db3 cf87ff 9dfafd'),
  depths:   pal('972b2b fa6222 ffdf69'),
  sky:      pal('6554af b8afff ffe499'),
};

// Cut only the actual body into irregular pieces. A fragment keeps its
// original texels until it sheds a last seed, splinter or spark.
const fractures = new WeakMap();
function fracture(image,foot,mini) {
  const {w,data}=image, size=mini?7:10, rng=random(379);
  const pieces=new Map();
  for(let i=0;i<data.length;i++) {
    if(!data[i])continue;
    const x=i%w,y=floor(i/w),u=x-(w-1)/2,v=y-foot;
    const a=floor((u+v*.32+sin(v*.67))/size);
    const b=floor((v-u*.27+sin(u*.82))/size);
    const key=a+256*b;
    if(!pieces.has(key))pieces.set(key,{pixels:[],seed:rng(),spin:rng(0,PI*2)});
    const edge=!x || x===w-1 || !data[i-1] || !data[i+1] || !data[i-w] || !data[i+w];
    pieces.get(key).pixels.push({u,v,edge,color:data[i],loss:rng(.13,.51)});
  }
  for(const p of pieces.values()) {
    const {u,v}=p.pixels[floor(p.pixels.length/2)];
    p.u=u;p.v=v;
    // The outermost pieces tear loose before the bright, dense core.
    const distance=Math.hypot(u,v+(mini?35:60))/(mini?44:78);
    p.release=.13+.23*limit(1-distance)+.055*p.seed;
    p.life=(.8-p.release)*(.56+.44*abs(cos(p.spin))*(.72+.28*p.seed));
  }
  return [...pieces.values()];
}

// Local offsets are mirrored only after snapping, including the tiny details.
function scatter(dot,id,p,t,scale) {
  const {u,v,spin,seed}=p,side=u<0?-1:1;
  const spread=side*(10+24*seed)*t*(2-t), rise=(16+15*seed)*t;
  let dx=spread,dy=-rise;
  switch(id) {
    case 'valley': dy+=42*t*t;break; // heavy bark
    case 'mushroom': dx=spread*.45+7*t*sin(spin+6*t);dy-=13*t*t;break;
    case 'desert': dx=spread*.32+46*t*t;dy+=36*t*t;break;
    case 'frost': dy+=57*t*t;break;
    case 'jungle': dx+=10*t*sin(spin+7*t);dy+=30*t*t;break;
    case 'crystal': dx=34*t*cos(spin);dy=34*t*sin(spin);break;
    case 'depths': dx=spread*.38+5*t*sin(spin+10*t);dy-=26*t*t;break;
    case 'sky': dx=spread+10*t*cos(spin+5*t);dy=-rise+12*t*sin(spin+4*t);break;
  }
  const x=round(scale*dx),y=round(scale*dy);
  const [dark,mid,light]=materials[id];
  for(const pixel of p.pixels) {
    if(t>pixel.loss)continue;
    dot(pixel.u+x,pixel.v+y,mix(pixel.color,mid,.54-t));
  }
  if(t<.17)return;
  const fleck=(a,b,color)=>dot(u+x+a,v+y+b,color);
  const bright=t<.65?light:mid;
  if(t<.76 && seed>.23) {
    switch(id) {
      case 'valley': fleck(side,1,dark);fleck(-side,-1,mid);break;
      case 'mushroom': fleck(1,0,mid);fleck(0,1,dark);fleck(1,1,mid);break;
      case 'desert': fleck(-1,0,mid);fleck(-3,0,dark);break;
      case 'frost': fleck(0,1,mid);fleck(-side,-1,light);fleck(0,2,dark);break;
      case 'jungle': {
        const curl=round(sin(spin+9*t));
        fleck(1,curl,mid);fleck(-1,-curl,dark);fleck(0,1,mid);break;
      }
      case 'crystal': fleck(0,-1,light);fleck(0,1,mid);fleck(1,0,dark);fleck(-1,0,mid);break;
      case 'depths': fleck(0,1,mid);fleck(round(sin(spin+6*t)),2,dark);break;
      case 'sky': fleck(-side,1,mid);fleck(-2*side,2,dark);fleck(-side,0,light);break;
    }
  }
  fleck(0,0,t>.88?dark:bright);
}

function dissolve(b,entry,id,x,y,mini) {
  const {pose,age,start}=entry;
  let pieces=fractures.get(pose);
  if(!pieces) {
    const body=mini ? largeMiniPortrait(pose,start) : surface(225,204,canvas=>
      drawBoss(canvas,id,112,188,start,pose.phase,1,false,false,pose));
    pieces=fracture(body,mini?body.h-1:188,mini);
    fractures.set(pose,pieces);
  }
  const dir=mini && pose.dir<0?-1:1;
  // Keep the few pixels of overlap painted into some arena feet.
  const dot=(u,v,color)=>{if(v<=(mini?0:6))b.p(x+dir*u,y+v,color);};
  const pulse=sin(PI*limit(age/.17));
  for(const p of pieces) {
    const elapsed=age-p.release;
    if(elapsed>=p.life)continue;
    if(elapsed>=0) {
      scatter(dot,id,p,elapsed/p.life,mini?1:1.4);
      continue;
    }
    const heat=limit(1+elapsed/.055);
    for(const {u,v,color,edge} of p.pixels) {
      const accent=Math.max(heat*.55,pulse*(edge?.94:.21));
      dot(u,v,mix(color,materials[id][2],accent));
    }
  }
}

export function drawBossExit(b,g,s,cx,floorY) {
  const entry=defeatPose(s,g.t);
  if(!entry)return;
  const id=s.portal.biome;
  const bossX=bossPosition(entry.pose);
  dissolve(b,entry,id,cx+bossX,floorY+bossFeet({...entry.pose,arena:id}),false);
}

export function drawMiniExit(b,g,cam) {
  const entry=defeatPose(g,g.t);
  if(!entry)return;
  const m=entry.pose;
  dissolve(b,entry,m.biome,round(m.x-cam),round(m.y),true);
}
