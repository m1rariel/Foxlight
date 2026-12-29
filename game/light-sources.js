import { STEP, anchorHash } from './landmarks.js';
import { materialAt, hasFrontEdit } from './grid.js';
import { random } from './art.js';

export function fungalPlants(g, x, variant) {
  const rng=random(variant*137+431), plants=[];
  for (let i=0;i<8;i++) {
    const u=x+Math.floor(rng(-56,56)), y=g.map.ground(u), h=rng(5,23);
    if (g.map.biomeAt(u-10,0)!=='mushroom' || g.map.biomeAt(u+4,0)!=='mushroom') continue;
    // Consume the original random stream even when a plant was dug out, so
    // removing one supporting cell never shifts neighbouring plants.
    const width=rng(3,6), sporeY=y-rng(28,166);
    plants.push({x:u,y,h,width,sporeY,color:i%2?'6bbfba':'b7cafa'});
  }
  return plants;
}

export function rootedPlant(g, plant) {
  // A foreground delta records that the natural root was removed, including
  // when its cell was later filled again. It is already part of world saves.
  return !g.grid || !hasFrontEdit(g.grid,plant.x,plant.y) &&
    !!materialAt(g.grid,plant.x,plant.y,'front',g.map.baseAt);
}

export function plantSources(g,cam,width,top,bottom) {
  if (!g.grid || !g.map.biomeAt || !(g.mapSpec?.generatorVersion>=3)) return [];
  const radius=40, lights=[];
  const first=Math.floor((cam-160)/STEP), end=(cam+width+160)/STEP;
  for (let i=first;i<end;i++) {
    const hash=anchorHash(i,g.mapSpec.seed), x=i*STEP+hash%31;
    if (g.map.biomeAt(x,g.map.ground(x))!=='mushroom') continue;
    for (const plant of fungalPlants(g,x,hash%24)) {
      const sx=plant.x-3, y=plant.y-plant.h;
      if (sx+radius<cam || sx-radius>=cam+width || y+radius<top ||
          y-radius>=bottom || !rootedPlant(g,plant)) continue;
      lights.push([sx,y,radius,plant.color,.28]);
    }
  }
  return lights;
}

// Trail slots stay outside the face and below the six breathing bubbles.
const slots = [[28,-26],[42,-14],[52,-29],[39,-40],[61,-8]];
export function wispSources(g) {
  const h=g.h,t=g.t||0;
  if(h?.species!=='fox') return [];
  const count=Number.isInteger(g.wisps)?Math.max(0,Math.min(5,g.wisps)):0;
  const face=h.face<0?-1:1;
  return slots.slice(0,count).map(([dx,dy],i)=>[
    Math.round(h.x-face*(dx+Math.sin(t*1.8+i)*2)),
    Math.round(h.y+dy+Math.sin(t*2.1+i*1.9)*2),
  ]);
}
