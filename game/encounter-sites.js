import {CELL, materialAt} from './grid.js';
import {SPAWN, BEACON} from './valley.js';
import {landmarks} from './landmarks.js';
import {biomeCreatures, biomeMobStats} from './biome-creatures.js';
import {landscapeAt} from './biomes.js';
import {fluidAt} from './water.js';
import {mobProtected} from './mob-perception.js';
import {rates} from './encounter-rates.js';

const swampPlans=new WeakMap(), rotations=new WeakMap();
const localHabitats=Object.fromEntries(Object.entries(biomeCreatures).map(([zone,rows])=>{
  const ids=rows.map(([id])=>id);
  return [zone,{
    ground:ids.filter(id=>!biomeMobStats[id].fly),
    air:ids.filter(id=>biomeMobStats[id].fly && id!=='glass-spider'),
  }];
}));
const plans=g=>landmarks(g.map,g.mapSpec?.seed??0);
const baseSolid=(map,x,y)=>!!map.baseAt(x*CELL,y*CELL,'front');

// The 24-column strip is a property of the original terrain, not of camera
// position or later excavation. Match the v7 survey, including western ties.
export function swampBounds(g) {
  const map=g.map;
  if(swampPlans.has(map)) return swampPlans.get(map);
  const jungle=[];
  for(let x=Math.ceil(map.west/CELL)+1;x<map.east/CELL-2;x++) {
    if(map.biomeAt?.(x*CELL,0)!=='jungle') continue;
    const y=map.ground(x*CELL)/CELL;
    let flat=true;
    for(let i=x-1;i<=x+1;i++) {
      if(!baseSolid(map,i,y)) flat=false;
      for(let j=1;j<=3;j++) if(baseSolid(map,i,y-j)) flat=false;
    }
    jungle.push({x,flat});
  }
  const temples=jungle.length?plans(g).temples:[];
  let best=null,score=-1;
  for(let i=0;i+24<=jungle.length;i++) {
    const strip=jungle.slice(i,i+24);
    if(strip.at(-1).x-strip[0].x!==23||strip.some(c=>temples.some(p=>Math.abs(c.x-p.x/CELL)<6))) continue;
    const count=strip.slice(1,-1).filter(c=>c.flat).length;
    if(count>score) {score=count;best={left:strip[0].x*CELL,right:(strip.at(-1).x+1)*CELL};}
  }
  swampPlans.set(map,best);
  return best;
}

// Shallow water always retains the natural solid footing. These labels are
// shared with rendering so creatures and their visible habitat agree.
export function swampHabitat(g,x) {
  const bounds=swampBounds(g);
  if(!bounds||g.map.biomeAt(x,0)!=='jungle')return null;
  const u=(x-bounds.left)/CELL;
  if(u < -4||u>=28)return null;
  if(u<3||u>=21)return 'bank';
  if(u<8||u>=16)return 'reeds';
  return 'mud';
}

// No RNG is consumed here. Reachability is deliberately conservative: a
// connected run of supported, hero-sized steps; no guesses across pits or
// through sealed chambers. Front-layer edits are re-read on every attempt.
export function encounterSites(g,view) {
  const {map,h}=g;
  if(!map.biomeAt||!h||!view||![h.x,h.y,view.x,view.y,view.width,view.height].every(Number.isFinite)) return [];
  const hx=Math.floor(h.x/CELL),hy=Math.round(h.y/CELL);
  // At a clamped camera the opposite edge may already be 64 tiles away.
  // Walk from the outermost column, reserving body clearance only at emission.
  const clamped=view.x<=map.west || view.x+view.width>=map.east;
  const radius=clamped?Math.min(84,Math.max(60,Math.ceil(view.width/CELL)+12)):60;
  const minX=Math.max(Math.ceil(map.west/CELL),hx-radius-2);
  const maxX=Math.min(Math.floor(map.east/CELL)-1,hx+radius+2);
  const minY=Math.max(Math.ceil(map.top/CELL)+3,hy-62),maxY=Math.min(Math.floor(map.bottom/CELL)-1,hy+62);
  // The walk spans hx ± (radius + 2). Include clearance on both edges
  // so adjacent rows never share a key, even west of the origin.
  const stride=2*radius+12;
  const key=(x,y)=>y*stride+x;
  const memo=new Map();
  function solid(x,y) {
    if(x*CELL<map.west||x*CELL>=map.east||y*CELL<map.top||y*CELL>=map.bottom)return true;
    const id=key(x,y);
    let value=memo.get(id);
    if(value===undefined){
      value=materialAt(g.grid,x*CELL,y*CELL,'front',map.baseAt);
      memo.set(id,value);
    }
    return value;
  }
  function volume(x,y,w,height,floor=true) {
    const left=x-Math.floor(w/2);
    for(let u=left;u<left+w;u++) {
      if(floor) {
        const support=solid(u,y);
        if(!support||support==='lava')return false;
        if(support===true&&materialAt(g.grid,u*CELL,y*CELL,'front',map.baseAt)==='lava')return false;
      }
      for(let v=y-height;v<y;v++) if(solid(u,v)) return false;
    }
    return true;
  }
  const reachable=new Set(),queue=[];
  const originZone=landscapeAt(g,h.x,h.y-1);
  const local=Object.hasOwn(biomeCreatures,originZone);
  const safeFloor=(x,y)=>fluidAt(g,x*CELL,y*CELL-1)!=='lava';
  // Start below the actual feet, never on a roof above a sealed room.
  // Flight can be high above a ledge. Never search through solid terrain.
  const firstRow=Math.ceil(h.y/CELL);
  if(g.noclip && solid(hx,firstRow-1)) return [];
  const floorLimit=g.noclip ? Math.min(maxY,Math.floor(h.y/CELL)+60) : hy+3;
  for(let y=firstRow;y<=floorLimit;y++) {
    if(!solid(hx,y)) continue;
    if(volume(hx,y,1,2)) {queue.push([hx,y]);reachable.add(key(hx,y));}
    break;
  }
  for(let i=0;i<queue.length;i++) {
    const [x,y]=queue[i];
    for(const nx of [x-1,x+1]) {
      if(nx<minX||nx>maxX) continue;
      for(let ny=Math.max(minY,y-3);ny<=Math.min(maxY,y+3);ny++) {
        if(reachable.has(key(nx,ny))||!volume(nx,ny,1,2) || (local && !safeFloor(nx,ny))) continue;
        // Swept headroom above both sides prevents stepping through a wall.
        const swept=2+Math.abs(ny-y);
        if(!volume(x,y,1,ny<y?swept:2,false)||!volume(nx,ny,1,y<ny?swept:2,false)) continue;
        reachable.add(key(nx,ny));queue.push([nx,ny]);
      }
    }
  }
  const swamp=swampBounds(g),land=plans(g),safe=[];
  const add=(p,r)=> {if(p&&Number.isFinite(p.x))safe.push({x:p.x,y:p.y??map.ground(p.x),r:r*CELL});};
  add({x:SPAWN},12);add({x:109},12);
  if(g.lit)add({x:BEACON},6);
  for(const fire of g.fires??[])add(typeof fire==='number'?{x:fire}:fire,6);
  for(const field of ['npcs','workbenches','stations','chests','homes','housing','landingSites'])for(const p of Array.isArray(g[field])?g[field]:[])add(p,6);
  // The abandoned model has no resident. Reserve its physical footprint only.
  const clearing=p=>g.settlementClearings?.has(p)?g.settlementClearings.get(p):p;
  for(const p of Object.values(g.recipeSites??{}))add(clearing(p),p===g.recipeSites.abandoned?2:6);
  for(const p of g.workshopSites??[])add(clearing(p),6);
  if(g.respawnPoint)add(g.respawnPoint,12);
  // The actual recipe cache and its six-block approach are protected above.
  const sites=[];
  function emit(x,y,ids,w,height) {
    if(!ids.length)return;
    const px=x*CELL+(w%2?CELL/2:0),py=y*CELL;
    const d=Math.hypot(px-h.x,py-h.y);
    if(d<18*CELL||d>radius*CELL)return;
    const left=px-w*CELL/2,right=px+w*CELL/2,top=py-height*CELL;
    if(left<map.west || right>map.east)return;
    if(!(right<=view.x-3*CELL||left>=view.x+view.width+3*CELL||py<=view.y-3*CELL||top>=view.y+view.height+3*CELL))return;
    if(safe.some(p=>Math.hypot(px-p.x,py-p.y)<p.r+w*CELL/2))return;
    const zone=map.biomeAt(px,py-1);
    if(Object.hasOwn(biomeCreatures,zone) && (zone!==originZone || landscapeAt(g,px,py-1)!==zone || mobProtected(g,px)))return;
    if(local && zone!==originZone)return;
    if(!Object.hasOwn(rates,zone))return;
    ids=ids.filter(id=>Object.hasOwn(rates[zone].weights,id));
    if(ids.length)sites.push({x:px,y:py,zone,ids,narrow:!volume(x,y,w,4,false)});
  }
  function localSites(x,y,zone) {
    // Reserve the lip and isolated footholds. Large bodies need floor,
    // headroom and room to pass on either side, including on lava shores.
    if(!volume(x,y,3,3) || ![x-1,x,x+1].every(u=>safeFloor(u,y)))return;
    const {ground,air}=localHabitats[zone];
    emit(x,y,ground,3,3);
    // The first row above a chamber floor leaves a hero-sized opening
    // underneath, yet keeps the flyer in range of attacks from below.
    if(volume(x,y-1,3,2,false))emit(x,y-1,air,3,2);
    if(zone==='crystal') {
      for(let row=y-3;row>=y-18;row--) {
        if(![x-1,x,x+1].some(u=>solid(u,row)))continue;
        if(volume(x,row+3,3,2,false))emit(x,row+3,['glass-spider'],3,2);
        break;
      }
    }
  }
  const cursor=g.encounters?.cursor??rotations.get(g)??0;
  const offset=cursor%Math.max(1,queue.length);
  if(g.encounters)g.encounters.cursor=cursor+31;
  else rotations.set(g,cursor+31);
  const dir=Math.sign(g.noclip?.dx ?? h.vx ?? 0);
  for(let n=0;n<queue.length;n++) {
    const [x,y]=queue[(n+offset)%queue.length];
    const px=x*CELL+CELL/2,py=y*CELL,zone=map.biomeAt(px,py-1);
    if(!Object.hasOwn(rates,zone))continue;
    if(Object.hasOwn(biomeCreatures,zone)) {
      if(local && originZone===zone && zone!=='sky')localSites(x,y,zone);
      continue;
    }
    const surface=Math.abs(py-map.ground(px))<CELL;
    // Retreat must remain possible in both directions. Two-column side
    // clearance also avoids filling the only hero-sized tunnel with a body.
    const retreat=reachable.has(key(x-1,y))||reachable.has(key(x+1,y));
    const small=retreat&&volume(x,y,2,2),large=retreat&&volume(x,y,3,3);
    const air=volume(x,y,1,6)&&volume(x,y-3,4,3,false);
    let smallIds=[],largeIds=[],airIds=[];
    if(zone==='valley'&&surface) {
      smallIds=['slime','hedgehog'];
      largeIds=['stump'];
      if(volume(x,y,7,3))largeIds.push('boar');
      airIds=['wasp','magpie'];
    }
    if(zone==='mushroom'&&surface) {
      const roots=(g.nodes??[]).some(n=>n.style==='mushroom' && n.respawn<=0 && Math.abs(n.x-px)<=4*CELL);
      const slope=[-3,-2,2,3].some(dx=>map.ground(px+dx*CELL)!==py);
      smallIds=roots?['snail']:['amanita'];
      if(slope)smallIds.push('mole');
      if(roots)largeIds.push('mantis');
      if(!roots && slope)largeIds.push('puffball');
      airIds=['jelly'];
    }
    if(zone==='desert'&&surface) {
      smallIds=['scorpion','cobra','scarab'];airIds=['vulture'];
      const ruin=land.ruins.find(p=>Math.abs(px-p.x)>=6*CELL&&Math.abs(px-p.x)<=14*CELL);
      if(ruin)largeIds=['mimic','hound'];
    }
    if(zone==='frost') {
      smallIds=surface?[]:['centipede'];
      largeIds=surface?['ibex','golem','leopard']:['golem'];
      airIds=surface?['owl']:['bat'];
      if(!surface && !air && volume(x,y-1,4,3,false) && py-4*CELL>=26*CELL)
        emit(x,y-1,['bat'],4,3);
    }
    if(zone==='jungle'&&surface&&swamp) {
      const habitat=swampHabitat(g,px);
      if(habitat==='bank') {smallIds=['frog','crab'];largeIds=['doll'];}
      if(habitat==='mud')smallIds=['leech'];
      if(habitat==='reeds') {smallIds=['frog'];airIds=['heron','dragonfly'];}
      if(habitat==='mud')airIds=['dragonfly'];
    }
    if(small)emit(x,y,smallIds,2,2);
    if(large)emit(x,y,largeIds,3,3);
    if(air)emit(x,y-3,airIds,4,3);
  }
  // Another sky island can be off camera across a gap. Survey its actual
  // upper surface, never the void or a roof below the hero's current biome.
  if(originZone==='sky' && queue.length) {
    for(let x=minX+2;x<=maxX-2;x++)for(let y=minY;y<=Math.min(-1,maxY);y++) {
      if(solid(x,y) && !solid(x,y-1) && !solid(x,y-2))localSites(x,y,'sky');
    }
  }
  // Keep candidates on both sides even when one side has many more habitats.
  const sides=[[],[]];
  for(const p of sites) sides[Number(p.x>h.x)].push(p);
  for(const side of sides)side.sort((a,b)=>Math.hypot(a.x-h.x,a.y-h.y)-Math.hypot(b.x-h.x,b.y-h.y));
  const result=[];
  const first=Number(dir>0);
  for(let i=0;result.length<64 && i<sites.length;i++) {
    for(const k of [first,1-first])if(sides[k][i] && result.length<64)result.push(sides[k][i]);
  }
  return result;
}
