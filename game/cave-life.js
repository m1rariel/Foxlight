import { CELL, materialAt } from './grid.js';
import { lightReaches } from './cave-light.js';
import { plantSources, wispSources } from './light-sources.js';
import { landscapeAt } from './biomes.js';
import { blocked } from './terrain.js';
import { mobLineOfSight } from './mob-perception.js';

const ids=['shade','eater','moth','watcher'];
const fungi=new Set(['amanita','snail','jelly','mantis','mole','puffball']);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const open=(g,x,y)=>x>=g.map.west+6 && x<=g.map.east-6 && !blocked(g,x,y+6,6,12);
const sees=(g,a,b)=>mobLineOfSight(g,a.x,a.y,b.x,b.y);

// The valley has solid overburden down to row 26. Use the first open
// passages under it for ordinary cave fauna, deeper crystal chambers for moths.
export function loadCaveLife(g,save) {
  g.caveLife=[];
  if(!(g.mapSpec?.generatorVersion>=8)) return;
  if(save) {
    if(!Array.isArray(save.caveLife)) return;
    for(const m of save.caveLife.slice(0,4)) {
      if(!ids.includes(m?.id) || !Number.isFinite(m.x) || !Number.isFinite(m.y) ||
        !open(g,m.x,m.y) || g.caveLife.some(other=>other.id===m.id)) continue;
      g.caveLife.push({id:m.id,x:m.x,y:m.y,dir:m.dir===-1?-1:1,rest:Number.isFinite(m.rest)?Math.min(10,Math.max(0,m.rest)):0});
    }
    return;
  }
  const map=g.map;
  for(const id of ids) {
    const start=id==='watcher'?82:id==='moth'?55:26;
    const end=id==='watcher'?180:id==='moth'?101:80;
    find: for(const gap of [96,32]) for(let row=start;row<end;row++) for(let i=0;i<204;i++) {
      const x=264+(i%2?-1:1)*Math.ceil(i/2)*CELL,y=row*CELL+8;
      if((id==='moth'||id==='watcher') ? landscapeAt(g,x,y)!==(id==='moth'?'crystal':'depths')
          : map.biomeAt(x,0)!=='valley') continue;
      if(map.baseAt(x,y,'front') || !map.baseAt(x,y+CELL,'front') ||
          map.baseAt(x-CELL,y,'front') || map.baseAt(x+CELL,y,'front') ||
          g.water?.cells.has((x-8)+','+(y-8)) || g.caveLife.some(m=>distance(m,{x,y})<gap)) continue;
      g.caveLife.push({id,x,y,dir:1});
      break find;
    }
  }
}
export function caveLifeDelta(g) {
  if(!g.caveLife.length) return {};
  return {caveLife:g.caveLife.map(({id,x,y,dir,rest})=>({id,x,y,dir,...(rest>0 && {rest})}))};
}

function move(g,m,dx,dy,step) {
  const length=Math.hypot(dx,dy);
  if(!length) return;
  const k=Math.min(1,step/length);
  const x=m.x+dx*k,y=m.y+dy*k;
  if(dx) m.dir=Math.sign(dx);
  if(open(g,x,m.y)) m.x=x;
  if(open(g,m.x,y)) m.y=y;
}

export function tickCaveLife(g,dt) {
  const sources=[];
  const at=(x,y)=>materialAt(g.grid,x,y,'front',g.map.baseAt);
  for(const torch of g.decor) {
    if(torch.item!=='torch') continue;
    if(torch.out>0) {
      torch.out-=dt;
      if(torch.out>1e-8) continue;
      delete torch.out;
    }
    sources.push({x:torch.x+8,y:torch.y+4,r:66,torch});
  }
  // Extinguished torches recover globally. Only nearby creatures and
  // mushroom enemies need the animated positions of fox wisps.
  let sampled=false;
  function sampleWisps() {
    if(sampled) return;
    sampled=true;
    if(g.wisps>0) for(const [x,y] of wispSources(g)) sources.push({x,y,r:58});
  }
  const h=g.h;
  for(const m of g.caveLife) {
    if(distance(h,m)>480 || !open(g,m.x,m.y)) continue;
    sampleWisps();
    let torch=null,light=null;
    for(const p of sources) {
      const d=distance(p,m);
      if(d>160 || p.torch?.out || !lightReaches(p.x,p.y,m.x,m.y,at)) continue;
      if(p.torch && (!torch || d<distance(m,torch))) torch=p;
      if(d<=p.r && (!light || d<distance(m,light))) light=p;
    }
    m.lit=!!light;
    const hero={x:h.x,y:h.y-14};
    if(m.id==='watcher' && light) {m.mode='still';continue;}
    if(m.id==='eater') {
      if(m.rest>0) {
        m.rest=Math.max(0,m.rest-dt);
        m.mode=m.rest>9.65?'eat':'idle';
        continue;
      }
      m.mode='idle';
      if(!torch) continue;
      if(distance(m,torch)<12) {
        torch.torch.out=5;
        m.rest=10;
        m.mode='eat';
        m.lit=false;
      } else move(g,m,torch.x-m.x,torch.y-m.y,dt*28);
      continue;
    }
    if(m.id==='moth') {
      const goal=torch??light;
      if(goal) move(g,m,goal.x-m.x,goal.y-m.y,dt*42);
      continue;
    }
    const flee=m.id==='shade' && light;
    m.mode=flee?'retreat':'approach';
    if(!flee && !sees(g,m,hero)) {
      if(m.id==='watcher') {
        const before=m.x;
        move(g,m,m.dir,0,dt*18);
        if(m.x===before) m.dir=-m.dir;
      }
      continue;
    }
    const target=flee?light:hero,dir=flee?-1:1;
    move(g,m,dir*(target.x-m.x),dir*(target.y-m.y),dt*(flee?46:23));
  }
  if(!(g.mapSpec?.generatorVersion>=3) || !g.map.biomeAt) return;
  for(const m of g.slimes) {
    if(!fungi.has(m.id) || m.hp<=0) continue;
    if(g.map.biomeAt(m.x,g.map.ground(m.x))!=='mushroom') {
      delete m.plantLit;
      continue;
    }
    sampleWisps();
    const y=m.y-10;
    const exposed=(x1,y1,r)=>Math.hypot(x1-m.x,y1-y)<=r && lightReaches(x1,y1,m.x,y,at);
    m.plantLit=sources.some(p=>!p.torch?.out && exposed(p.x,p.y,p.r)) ||
      plantSources(g,m.x,1,y,y+1).some(([x1,y1,r])=>exposed(x1,y1,r));
  }
}
