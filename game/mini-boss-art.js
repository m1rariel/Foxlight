import { surface } from './art.js';

// Original pixel bodies and summon markers. Attack trajectories, hit areas and
// warning zones belong to the encounter renderer, never to these sprites.
const palettes = {
  valley:['302e3c','72514a','b27e58','e4b879','f6e2ac'],
  mushroom:['312e4b','625681','aa81ad','d9a9cc','a5e3d0'],
  desert:['3d3040','98624f','ce9765','efc88c','fff0b6'],
  frost:['293b54','536c91','8eafca','c2dce2','edfff1'],
  jungle:['283c37','48654c','81925a','b6b376','e4d89c'],
  crystal:['322d4c','62578a','8a83bd','c6c3e6','e7ffe8'],
  depths:['342b37','63414a','a26150','ec9563','ffe0a0'],
  sky:['30394e','596e8e','91a9bc','c9d8da','fff0c6'],
};
const cache=new Map();
const valid = actor => actor && Object.hasOwn(palettes,actor.biome) && Number.isFinite(actor.x) && Number.isFinite(actor.y);

function paintBody(b,biome,pose,frame) {
  const [edge,shade,mid,light,bright]=palettes[biome];
  const warning=pose==='warning', attack=pose==='attack', rest=pose==='recover';
  const low=warning||rest ? 3 : frame===1 ? 1 : 0;
  if(biome==='valley') {
    const y=17+low;
    b.poly(edge,2,31,4,y+2,10,y-5,20,y-4,26,y,32,y+5,32,y+12,22,31);
    b.poly(mid,4,29,6,y+2,12,y-3,20,y-2,27,y+3,30,y+7,24,29);
    for(const [x,h] of [[7,5],[12,8],[17,6]]) b.poly(shade,x,y,x+1,y-h,x+4,y);
    b.r(6,28,5,7,edge); b.r(23,28,5,7,edge);
    b.r(7,29,2,5,light); b.r(24,29,2,5,mid);
    b.r(21,y+3,8,3,shade); b.r(25,y+4,2,1,bright);
    b.poly(light,29,y+8,34,y+7,33,y+10,28,y+11);
    b.r(2,27,5,2,shade);
  } else if(biome==='mushroom') {
    const capY=warning?12:14+low, radius=warning?16:14;
    b.poly(edge,10,34,12,capY+3,22,capY+3,25,34);
    b.poly(mid,13,33,14,capY+4,20,capY+4,22,33);
    for(const x of [8,15,22]) b.line(17,28,x,35,shade,3);
    b.oval(17,capY,radius,9,edge); b.oval(17,capY-1,radius-2,7,mid);
    b.oval(13,capY-3,7,4,light); b.line(4,capY+4,30,capY+4,shade,2);
    for(const [x,y] of [[8,-1],[22,-4],[26,0]]) b.oval(x,capY+y,2,1,bright);
    b.r(14,capY+9,2,2,bright); b.r(20,capY+9,2,2,bright);
  } else if(biome==='desert') {
    const buried=warning?14:0;
    b.poly(edge,2,33,4,25,11,25,10,18+buried,14,9+buried,23,10+buried,28,16+buried,31,26+buried,25,34);
    b.poly(mid,5,32,8,27,14,28,13,18+buried,17,12+buried,23,14+buried,26,25+buried,23,32);
    for(let i=0;i<4;i++) b.line(14+i,17+i*4+buried,26,19+i*4+buried,shade,2);
    if(!warning) {
      b.r(21,15,3,2,bright);
      b.poly(light,25,18,33,14,31,21,26,23);
      b.poly(edge,27,23,33,25,28,29);
    }
    b.line(3,33,12,35,light,2);
  } else if(biome==='frost') {
    b.poly(edge,8,34,10,23,5,19,9,11,13,14,17,5,22,12,27,10,31,20,24,25,27,34);
    b.poly(mid,10,32,12,23,8,18,11,14,16,17,18,8,22,16,27,13,28,20,22,24,24,32);
    b.poly(light,12,17,18,9,18,25,12,29); b.poly(shade,18,25,25,20,24,32,17,34);
    for(const [x,h] of [[5,warning?11:8],[27,warning?9:6]]) b.poly(bright,x,20,x+1,20-h,x+4,20);
    b.r(17,16,3,2,edge); b.p(18,16,bright);
    b.r(8,33,7,2,edge); b.r(22,33,7,2,edge);
  } else if(biome==='jungle') {
    const hand=attack?31:warning?22:28;
    b.poly(edge,9,35,12,25,11,15,16,11,14,6,18,9,23,5,22,13,25,18,23,26,27,35);
    b.poly(mid,12,32,15,24,13,16,18,13,22,16,21,26,24,33);
    b.line(16,19,9,23,shade,4); b.line(9,23,5,warning?17:28,shade,3);
    b.line(22,19,27,warning?14:20,shade,4); b.line(27,warning?14:20,hand,24,mid,3);
    b.poly(light,8,18,3,13,11,14); b.poly(mid,22,11,28,7,27,14);
    b.r(19,16,3,2,bright); b.line(17,22,19,30,light);
    b.line(14,29,7,35,edge,3); b.line(22,29,29,35,edge,3);
  } else if(biome==='crystal') {
    b.poly(edge,17,3,28,13,26,25,18,33,7,24,5,13);
    b.poly(mid,17,5,25,14,23,24,17,30,9,23,8,14);
    b.poly(light,17,5,17,18,8,14); b.poly(shade,17,18,25,14,23,24,17,30);
    b.poly(bright,13,16,18,12,22,17,17,22); b.poly(edge,15,17,18,15,20,18,17,20);
    if(warning||attack) b.p(18,17,bright);
    for(const [x,y] of [[3,22],[29,22],[15,32]]) b.poly(light,x,y,x+2,y-5,x+4,y+1);
    b.line(12,12,13,9,bright);
  } else if(biome==='depths') {
    const y=warning?13:16+low;
    b.poly(edge,2,33,5,y+5,10,y+2,9,y-5,14,y-6,16,y+1,21,y,23,y-7,28,y-6,27,y+5,32,y+9,30,34);
    b.oval(17,y+10,13,8,shade); b.oval(17,y+8,10,6,mid);
    b.r(10,y-4,3,8,shade); b.r(24,y-5,3,9,shade);
    b.r(10,y-5,3,2,bright); b.r(24,y-6,3,2,bright);
    b.line(10,y+8,15,y+5,light,2); b.line(15,y+5,18,y+13,light,2); b.line(18,y+13,25,y+10,light,2);
    b.r(24,y+5,2,2,bright); b.r(5,32,6,3,edge); b.r(24,32,6,3,edge);
  } else if(biome==='sky') {
    const folded=warning||attack;
    b.poly(edge,17,8,22,14,22,24,26,30,21,32,17,35,13,31,10,23,12,14);
    b.poly(mid,17,10,20,15,19,26,17,32,13,24,14,15);
    if(folded) {
      b.poly(shade,13,15,6,8,9,25,15,29); b.poly(light,21,15,28,7,26,25,20,29);
    } else {
      b.poly(edge,13,17,1,9,3,22,11,27,15,25);
      b.poly(light,12,18,3,12,5,21,12,24);
      b.poly(edge,21,17,33,8,31,22,23,27,19,25);
      b.poly(light,22,18,31,11,29,21,22,24);
    }
    b.r(18,13,3,2,bright); b.poly(light,20,16,26,18,21,21);
    b.line(15,32,10,35,shade,2); b.line(20,32,25,35,shade,2);
  }
  if(rest) b.r(14,33,7,2,shade);
}

function sprite(biome,pose,time) {
  const frame=Math.floor((Number.isFinite(time)?time:0)*6)%2, key=`${biome}/${pose}/${frame}`;
  if(!cache.has(key)) {
    const image=surface(35,36,b=>paintBody(b,biome,pose,frame));
    if(pose==='attack') {
      const leaning=surface(35,36);
      for(let y=0;y<36;y++) for(let x=0;x<35;x++) {
        const color=image.data[y*35+x];
        if(color) leaning.p(x+Math.floor((35-y)/12),y,color);
      }
      cache.set(key,leaning);
    } else cache.set(key,image);
  }
  return cache.get(key);
}

function marker(b,site,cam) {
  const x=Math.round(site.x-cam),y=Math.round(site.y),[edge,shade,mid,light,bright]=palettes[site.biome];
  b.poly(edge,x-9,y,x-8,y-22,x-4,y-26,x+5,y-25,x+9,y-20,x+8,y);
  b.r(x-6,y-21,12,19,shade); b.r(x-5,y-22,9,2,mid); b.r(x-7,y-2,15,2,edge);
  const p=(u,v)=>b.p(x+u,y+v,bright), line=(u,v,a,z)=>b.line(x+u,y+v,x+a,y+z,light);
  if(site.biome==='valley') { line(-4,-15,3,-15);line(1,-18,4,-15);line(4,-15,1,-12);line(-4,-12,0,-12); }
  else if(site.biome==='mushroom') { b.oval(x,y-15,5,3,light);b.r(x-1,y-13,3,6,light);p(-2,-16);p(2,-15); }
  else if(site.biome==='desert') { line(-4,-17,3,-17);line(3,-17,-3,-12);line(-3,-12,4,-12);line(4,-12,1,-8); }
  else if(site.biome==='frost') { line(0,-19,0,-9);line(-4,-17,4,-11);line(-4,-11,4,-17);p(0,-14); }
  else if(site.biome==='jungle') { line(-2,-9,-2,-18);line(-2,-15,3,-19);line(-2,-12,3,-15);line(-2,-17,-5,-19); }
  else if(site.biome==='crystal') { line(0,-20,5,-14);line(5,-14,0,-8);line(0,-8,-5,-14);line(-5,-14,0,-20);line(0,-19,0,-9); }
  else if(site.biome==='depths') { line(-5,-9,-3,-16);line(-3,-16,0,-12);line(0,-12,2,-19);line(2,-19,5,-9);line(-5,-9,5,-9); }
  else { line(-5,-17,0,-12);line(0,-12,5,-17);line(-5,-13,0,-8);line(0,-8,5,-13); }
}

export function drawMiniBoss(b,g,cam,bars=true) {
  const boss=g.miniBoss;
  for(const site of Array.isArray(g.miniSites)?g.miniSites:[]) {
    if(!valid(site) || g.miniWins?.has(site.biome) || boss?.biome===site.biome) continue;
    const x=site.x-cam,y=site.y+b.offsetY;
    if(x+10<0 || x-10>=b.w || y<0 || y-27>=b.h) continue;
    marker(b,site,cam);
  }
  if(!valid(boss) || boss.hp<=0) return;
  const x=Math.round(boss.x-cam),y=Math.round(boss.y),screenY=y+b.offsetY;
  if(x+18<0 || x-18>=b.w || screenY<0 || screenY-42>=b.h) return;
  const pose=['warning','attack','recover'].includes(boss.phase)?boss.phase:'idle';
  b.blit(sprite(boss.biome,pose,boss.time),x-17,y-35,boss.dir<0);
  if(!bars)return;
  const maxHp=Number.isFinite(boss.maxHp)&&boss.maxHp>0?boss.maxHp:12;
  const hp=Number.isFinite(boss.hp)?Math.max(0,Math.min(1,boss.hp/maxHp)):1;
  b.r(x-16,y-41,33,4,'292936');
  b.r(x-15,y-40,31,2,'5c414a');
  if(hp>0) b.r(x-15,y-40,Math.ceil(31*hp),2,palettes[boss.biome][3]);
}
