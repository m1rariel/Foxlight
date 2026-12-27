import { drawFrost } from './frost.js';
import { bumpOffset } from './props.js';
import { STEP, anchorHash, footing, landmarks } from './landmarks.js';
import { jungleTree, thicket, understory } from './jungle.js';
import { hash as mixSeed } from './strata.js';
import { surface, random } from './art.js';
import { plantSources, fungalPlants, rootedPlant } from './light-sources.js';
import { materialAt } from './grid.js';
import { caveLights } from './cave-light.js';

// Decorative silhouettes only: anchors use the immutable generated surface,
// while the foreground grid remains responsible for terrain and collisions.
const scenery = new Map();
const SIZE = 256, BASE = 244, CENTER = 128;

function mushroom(b, rng, x, y, h, width, back = false) {
  const top = y - h;
  b.poly(back ? '493f72' : '343752', x - 7, y, x - 4, top, x + 5, top, x + 10, y);
  b.poly(back ? '796794' : 'b69ac8', x - 4, y - 1, x - 2, top, x + 3, top, x + 4, y - 1);
  b.line(x - 1, top + 8, x, y - 5, back ? '9b7ca7' : 'e6c6d6', 2);
  // Vertical fibres, flared roots and radial gills.
  for (let i=0;i<24;i++) {
    const u=x+Math.round(rng(-4,5)), v=Math.floor(rng(top+12,y-8));
    b.line(u,v,u+1,Math.min(y,v+Math.floor(rng(3,14))),back?'665686':i%2?'906b9f':'f4d4d7');
  }
  for (const dir of [-1,1]) {
    b.poly(back?'493f72':'574775',x+dir*4,y-15,x+dir*14,y,x,y);
    b.line(x+dir*3,y-10,x+dir*10,y-1,back?'8773a1':'ceabc2',2);
  }
  b.oval(x,top+4,width,10,back?'413c6b':'342e57');
  for (let i=-12;i<=12;i++) {
    const t=i/13, edge=top+4+Math.sqrt(1-t*t)*9;
    b.line(x+t*width,top+3,x+t*width*.55,edge,back?'716995':'9983b0');
    b.p(x+t*width*.55,edge,back?'8f85a9':'e6adce');
  }
  const cap=back?['484875','5c5889','726da1','8980ab','a69abd']
                :['334273','47558a','6273a8','9195ca','c8c0ec'];
  const rise=Math.floor(width*rng(.48,.69));
  for (let j=-rise;j<=3;j++) {
    const span=Math.round(width*Math.sqrt(1-((j-3)/(rise+3))**2));
    for (let i=-span;i<=span;i++) {
      const v=-j/rise-i/width*.38+Math.sin(i*.32+j*.18)*.06;
      b.p(x+i,top+j,cap[Math.max(0,Math.min(4,Math.floor(1.1+v*3)))]);
    }
  }
  for (let i=0;i<17;i++) {
    const dx=Math.round(rng(-.8,.8)*width);
    const dy=top-Math.round(rng(.05,.77)*rise*Math.sqrt(1-(dx/width)**2));
    const r=i%4 ? 1 : 3;
    b.oval(x+dx,dy+1,r+1,r,cap[1]);
    b.oval(x+dx,dy,r,Math.ceil(r*.55),back?'9aa5c8':'78e0d7');
    b.p(x+dx-1,dy-1,back?'bdd4da':'e0fff2');
  }
  b.line(x-width+1,top+4,x+width-1,top+4,back?'8591b4':'9ef6e3',2);
}

function drawForest(b,g,cam) {
  for (const n of g.nodes ?? []) {
    if (n.respawn>0 || n.x+128<cam || n.x-128>=cam+b.w) continue;
    const {x,style,variant}=n;
    if (style==='jungle') {
      stamp(b,g.map,cam-bumpOffset(n),x,style,variant,jungleTree,16);
    } else if (style==='mushroom') {
      const key='fungus/'+variant;
      if (!scenery.has(key)) {
        const r=random(variant*137+431), small=variant%3===0;
        const sprite=surface(104,208,tile=>mushroom(tile,r,52,206,
          Math.floor(small?r(65,128):r(102,163)),Math.floor(small?r(26,39):r(35,48)),small));
        sprite.freezeLayer();
        scenery.set(key,sprite);
      }
      b.blit(scenery.get(key),x-cam-52+bumpOffset(n),footing(g.map,x,14)-205);
    }
  }
}

function fungi(b,g,cam,x,variant) {
  for (const plant of fungalPlants(g,x,variant)) {
    if (!rootedPlant(g,plant)) continue;
    const {x:u,y,h,width,sporeY,color}=plant;
    b.line(u-cam,y,u-cam-2,y-h,'4c8790',2);
    b.oval(u-cam-3,y-h,width,2,color);
    b.r(u-cam-4,y-h-1,3,1,'e2ffe6');
    b.p(u-cam,sporeY,'a8d7dc');
  }
}

// Dynamic light belongs after the terrain pass: cached silhouettes must never
// retain illumination through an edited block or a removed natural root.
export function drawPlantLights(b,g,cam) {
  const lights=plantSources(g,cam,b.w,-b.offsetY,b.h-b.offsetY);
  for(const light of lights) light[0]-=cam;
  caveLights(b,lights,(x,y)=>materialAt(g.grid,x,y,'front',g.map.baseAt),cam,g.grid);
}

function masonry(b, rng, x, y, w, h, jungle) {
  const dark = jungle ? '253f48' : '795463', mid = jungle ? '526e67' : 'b78072';
  const light = jungle ? '8b9b7d' : 'e7b181';
  b.r(x, y, w, h, dark);
  for (let row = 0; row < h - 2; row += 7)
    for (let col = 1 - (row % 14 ? 5 : 0); col < w - 1; col += 12) {
      const left = Math.max(1, col), right = Math.min(w - 1, col + 11);
      b.r(x + left, y + row + 1, right - left, Math.min(5, h - row - 1), mid);
      b.r(x + left, y + row + 1, right - left, 1, light);
      if (rng() < .35) b.p(x + left + 2, y + row + 3, dark);
    }
}

function pyramid(b, rng, variant) {
  if (variant%3) {
    const tall=variant%3===1, levels=tall?7:5, inset=14;
    const seam=tall?144:102;
    for (let i=0;i<levels;i++) {
      const x=9+i*inset, y=BASE-11*(i+1);
      b.r(x,y,256-2*x,11,'af7a87');
      b.r(x,y,seam-x,10,'d99c87');
      b.r(x,y,seam-x,2,'f5c69c');
      b.r(seam,y,256-x-seam,2,'c18b81');
      b.line(x+5,y+6,x+Math.floor(rng(10,24)),y+6,'eab393');
    }
    const y=BASE-11*levels;
    if (tall) {
      b.r(111,y-15,34,15,'af7a87');
      b.r(120,y-11,9,11,'795463');
      b.r(107,y-17,42,3,'f5c69c');
    } else {
      for (const x of [70,92,145,167]) {
        b.r(x,y-18,12,18,'af7a87');
        b.r(x,y-18,5,18,'d99c87');
        b.r(x-2,y-20,16,3,'f5c69c');
      }
    }
    return;
  }
  const peak = rng(80, 148), height = rng(72, 96);
  b.poly('af7a87', 9, BASE + 6, peak - 18, BASE - height, peak + 6, BASE - height - 3, 248, BASE + 6);
  b.poly('d99c87', 9, BASE + 6, peak - 18, BASE - height, peak + 6, BASE - height - 3, peak + 30, BASE - 13, 145, BASE + 6);
  b.line(peak - 18, BASE - height, peak + 6, BASE - height - 3, 'f5c69c', 2);
  for (let i = 0; i < 7; i++) {
    const y = BASE - 7 - i * 5, x = peak - 25 - i * 5;
    b.line(x, y, x + 32 + i * 2, y - 2, i % 2 ? 'eab393' : 'c18b81');
  }
}

function ruin(b, rng, variant) {
  if (variant % 3 === 0) {
    masonry(b, rng, 99, BASE - 51, 13, 51, false);
    masonry(b, rng, 151, BASE - 42, 15, 42, false);
    masonry(b, rng, 95, BASE - 54, 29, 8, false);
    masonry(b, rng, 146, BASE - 45, 25, 7, false);
    masonry(b, rng, 110, BASE - 54, 39, 9, false);
    b.poly('795463', 145, BASE - 54, 152, BASE - 47, 145, BASE - 45);
    for (let i = 0; i < 4; i++) masonry(b, rng, 122 + i * 8, BASE - rng(3, 8), 8, 8, false);
  } else if (variant%3===1) {
    for (const [x,h] of [[89,31],[115,68],[151,16]]) {
      masonry(b,rng,x,BASE-h,16,h,false);
      masonry(b,rng,x-3,BASE-h-6,22,7,false);
    }
  } else {
    for (let i=0;i<4;i++) masonry(b,rng,87+i*12,BASE-10*(i+1),82-i*14,10,false);
    masonry(b,rng,139,BASE-54,18,14,false);
  }
}

function desert(b) {
  b.r(121, BASE - 24, 5, 24, '5f7264');
  b.line(123, BASE - 11, 113, BASE - 14, '5f7264', 4);
  b.r(111, BASE - 22, 4, 9, '5f7264');
  b.r(121, BASE - 23, 2, 21, '97a076');
}

function temple(b, rng, variant) {
  if (variant%3) {
    const towers=variant%3===1;
    masonry(b,rng,86,BASE-12,84,12,true);
    for (const x of [91,141]) {
      const h=towers && x===91?86:57;
      masonry(b,rng,x,BASE-h,23,h-12,true);
      masonry(b,rng,x-4,BASE-h-6,31,7,true);
      b.r(x+8,BASE-h+10,7,16,'223d43');
      for (let j=0;j<3;j++) {
        const end=BASE-h+Math.floor(rng(8,28));
        b.line(x+j*5,BASE-h-5,x+j*5-2,end,'537e5c',2);
        b.oval(x+j*5-2,end,3,2,'71986a');
      }
    }
    if (towers) masonry(b,rng,114,BASE-29,27,17,true);
    else {
      masonry(b,rng,107,BASE-61,43,15,true);
      masonry(b,rng,115,BASE-72,27,12,true);
      b.r(125,BASE-68,7,7,'e7b181');
    }
    return;
  }
  for (let i = 0; i < 5; i++) masonry(b, rng, 86 + i * 6, BASE - 9 - i * 9, 84 - i * 12, 10, true);
  masonry(b, rng, 113, BASE - 66, 30, 22, true);
  masonry(b, rng, 108, BASE - 69, 40, 6, true);
  b.r(124, BASE - 59, 9, 15, '223d43');
  for (let i = 0; i < 6; i++) {
    b.line(90 + i * 11, BASE - 14 - i * 5, 86 + i * 11, BASE - 3, '537e5c', 2);
    b.oval(91 + i * 11, BASE - 12 - i * 5, 5, 2, '71986a');
  }
}

function stamp(b, map, cam, x, kind, variant, paint, radius) {
  const key = `${kind}/${variant}`;
  if (!scenery.has(key)) {
    const image = surface(SIZE, SIZE, tile => paint(tile, random(variant * 137 + 431), variant));
    image.freezeLayer();
    scenery.set(key, image);
  }
  b.blit(scenery.get(key), x - cam - CENTER, footing(map,x,radius) - BASE + 1);
}

function drawStructures(b,map,cam,sites,kind,paint,radius) {
  for (const {x,variant} of sites)
    if (x+radius>=cam && x-radius<cam+b.w) stamp(b,map,cam,x,kind,variant,paint,radius);
}

export function drawBiomes(b, g, cam) {
  if (!g.map.biomeAt) return;
  if (-b.offsetY > 352 || b.h-b.offsetY < -140) return;
  drawFrost(b,g,cam);
  const {temples,pyramids,ruins}=landmarks(g.map,g.mapSpec.seed);
  drawStructures(b,g.map,cam,pyramids,'pyramid',pyramid,120);
  drawStructures(b,g.map,cam,ruins,'ruin',ruin,43);
  const first = Math.floor((cam-160)/STEP), end = (cam+b.w+160)/STEP;
  for(let i=first;i<end;i++) {
    const x=i*STEP+48;
    if(g.map.biomeAt(x-104,0)!=='jungle' || g.map.biomeAt(x+104,0)!=='jungle') continue;
    const n=mixSeed(g.mapSpec.seed,i,91);
    if(n%4) stamp(b,g.map,cam,x,'thicket',(n>>>8)%12,thicket,92);
  }
  drawStructures(b,g.map,cam,temples,'temple',temple,42);
  drawForest(b,g,cam);
  // Include full sprite extents on either side: camera motion only translates
  // scenery and never changes the random stream or clips it at sector edges.
  for (let i=first; i<end; i++) {
    const hash = anchorHash(i,g.mapSpec.seed);
    const x = i * STEP + hash % 31, y = g.map.ground(x);
    if (y + 160 + b.offsetY < 0 || y - 230 + b.offsetY > b.h) continue;
    const biome = g.map.biomeAt(x,y), variant = hash % 24;
    if (biome==='mushroom') {
      fungi(b,g,cam,x,variant);
      continue;
    }
    if (biome!=='desert' || variant%3===0 || pyramids.some(p=>Math.abs(p.x-x)<140) ||
        ruins.some(r=>Math.abs(r.x-x)<62)) continue;
    if (g.map.biomeAt(x-17,0)!==biome || g.map.biomeAt(x+17,0)!==biome) continue;
    stamp(b,g.map,cam,x,biome,variant,desert,17);
  }
  for(let i=first;i<end;i++) understory(b,g,cam,i,STEP);
}
