import { STEP, anchorHash } from './landmarks.js';
import { materialAt, hasFrontEdit } from './grid.js';
import { random } from './art.js';
import { lightFits, PATCH } from './cave-light.js';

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

// Creatures and the camera query the same natural patches. Only cache the
// generated layout, never root survival or camera-relative light positions.
const patches=new WeakMap();
function plantLayout(g) {
  const {map,mapSpec:{seed}}=g;
  let layout=patches.get(map);
  if(!layout || layout.seed!==seed || layout.ground!==map.ground || layout.biomeAt!==map.biomeAt) {
    layout={seed,ground:map.ground,biomeAt:map.biomeAt,rows:new Map()};
    patches.set(map,layout);
  }
  return layout.rows;
}

export function plantSources(g,cam,width,top,bottom) {
  if (!g.grid || !g.map.biomeAt || !(g.mapSpec?.generatorVersion>=3)) return [];
  const radius=40, lights=[], rows=plantLayout(g);
  const first=Math.floor((cam-160)/STEP), end=(cam+width+160)/STEP;
  for (let i=first;i<end;i++) {
    let plants=rows.get(i);
    if(!plants) {
      const hash=anchorHash(i,g.mapSpec.seed), x=i*STEP+hash%31;
      plants=g.map.biomeAt(x,g.map.ground(x))==='mushroom' ? fungalPlants(g,x,hash%24) : [];
      if(rows.size>=64)rows.delete(rows.keys().next().value);
      rows.set(i,plants);
    }
    for (const plant of plants) {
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
const tucked = [[5,-23],[5,-12],[1,-18],[1,-29],[1,-5]];
export function wispSources(g) {
  const h=g.h,t=g.t||0;
  if(h?.species!=='fox') return [];
  const count=Number.isInteger(g.wisps)?Math.max(0,Math.min(5,g.wisps)):0;
  const face=h.face<0?-1:1;
  const at=(x,y)=>materialAt(g.grid,x,y,'front',g.map?.baseAt);
  // Reserve one separate resting place per flame before extending the trail.
  const points=tucked.slice(0,count).map(([dx,dy])=>[Math.round(h.x-face*dx),Math.round(h.y+dy)]);
  for(let i=0;i<count;i++) {
    const [dx,dy]=slots[i];
    const x=Math.round(h.x-face*(dx+Math.sin(t*1.8+i)*2));
    const y=Math.round(h.y+dy+Math.sin(t*2.1+i*1.9)*2);
    // Draw the trail in toward the fox in tight shafts. A source inside a
    // solid cell would light up a rectangle of rock, even beyond a wall.
    const [tx,ty]=points[i];
    const steps=Math.ceil(Math.max(Math.abs(tx-x),Math.abs(ty-y))/PATCH);
    for(let j=0;j<steps;j++) {
      const u=Math.round(x+(tx-x)*j/steps),v=Math.round(y+(ty-y)*j/steps);
      if(g.grid && !lightFits(h.x,h.y-16,u,v,at)) continue;
      if(points.some(([a,b],k)=>k!==i && (u-a)**2+(v-b)**2<36)) continue;
      points[i]=[u,v];
      break;
    }
  }
  return points;
}
