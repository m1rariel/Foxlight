import { largeMiniPortrait } from './mini-portrait.js';

// Original pixel bodies and summon markers. Attack trajectories, hit areas and
// warning zones belong to the encounter renderer, never to these sprites.
export const miniBar={half:32,top:77};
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
const valid = actor => actor && Object.hasOwn(palettes,actor.biome) && Number.isFinite(actor.x) && Number.isFinite(actor.y);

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

export function drawMiniBoss(b,g,cam,withHealth=true) {
  const boss=g.miniBoss;
  for(const site of Array.isArray(g.miniSites)?g.miniSites:[]) {
    if(!valid(site) || g.miniWins?.has(site.biome) || boss?.biome===site.biome) continue;
    const x=site.x-cam,y=site.y+b.offsetY;
    if(x+10<0 || x-10>=b.w || y<0 || y-27>=b.h) continue;
    marker(b,site,cam);
  }
  if(!valid(boss) || boss.hp<=0) return;
  const x=Math.round(boss.x-cam),y=Math.round(boss.y),screenY=y+b.offsetY;
  const {top}=miniBar;
  if(x+35<0 || x-35>=b.w || screenY<0 || screenY-top>=b.h) return;
  b.blit(largeMiniPortrait(boss,g.t),x-35,y-71,boss.dir<0);
  if(withHealth)drawMiniHealth(b,boss,x,y-top);
}

export function drawMiniHealth(b,boss,x,y) {
  if(!valid(boss) || boss.hp<=0)return;
  const {half}=miniBar;
  const maxHp=Number.isFinite(boss.maxHp)&&boss.maxHp>0?boss.maxHp:12;
  const hp=Number.isFinite(boss.hp)?Math.max(0,Math.min(1,boss.hp/maxHp)):1;
  const width=2*half-1;
  b.r(x-half,y,width+2,4,'292936');
  b.r(x-half+1,y+1,width,2,'5c414a');
  if(hp>0) b.r(x-half+1,y+1,Math.ceil(width*hp),2,palettes[boss.biome][3]);
}
