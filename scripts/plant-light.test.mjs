import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen, c } from '../game/art.js';
import { drawBiomes, drawPlantLights } from '../game/biome-surface.js';
import { createGrid, place, mine, materialAt } from '../game/grid.js';
import { createGame, snapshot } from '../game/world.js';
import { editBlock } from '../game/terrain.js';

const dark=c('100c20');
function plot(version=7) {
  return {grid:createGrid(),mapSpec:{seed:42,generatorVersion:version},
    map:{west:-256,east:256,top:0,bottom:256,ground:()=>64,biomeAt:()=> 'mushroom',
      baseAt:(x,y,layer)=>layer==='front' && x===-112 && y===64?'dirt':null}};
}
function frame(g,cam=-144,top=0,w=128,h=112) {
  const b=new Screen(w,h); b.offsetY=-top; b.data.fill(dark);
  drawPlantLights(b,g,cam);
  return b;
}
function sources(g,cam=-144,top=0,w=128,h=112) {
  const out=[], b=new Screen(w,h); b.offsetY=-top;
  b.glow=(x,y,...rest)=>out.push([x+cam,y,...rest]);
  drawPlantLights(b,g,cam);
  return out;
}
function fungiStrokes(g,cam=-144) {
  const out=[];
  const b={w:128,h:112,offsetY:0,blit(){},line(x,y,x2,y2,color){if(color==='4c8790')out.push([x+cam,y,x2+cam,y2]);},oval(){},r(){},p(){}};
  drawBiomes(b,g,cam);
  return out;
}

test('existing fungi caps emit shadowed colored light for generator versions 3 and later',()=>{
  for(const version of [3,4,6,7]) {
    const g=plot(version), lamps=sources(g), stems=fungiStrokes(g);
    assert.ok(lamps.length>0);
    assert.equal(lamps.length,stems.length);
    for(const [x,y,radius,color] of lamps) {
      assert.ok(stems.some(([rootX,,tipX,tipY])=>rootX-3===x && tipX===rootX-2 && tipY===y));
      assert.equal(radius,40);
      assert.ok(['6bbfba','b7cafa'].includes(color));
    }
    assert.ok(frame(g).data.some(pixel=>pixel!==dark));
  }
  for(const version of [1,2]) assert.equal(sources(plot(version)).length,0);
});

test('a front barrier shades actual plant light; mining it restores identical visible pixels immediately',()=>{
  const g=plot(), before=frame(g);
  for(let y=0;y<=64;y+=16) assert.ok(place(g.grid,-96,y,'stone','front',g.map.baseAt).ok);
  const blocked=frame(g);
  let shaded=0;
  for(let y=0;y<blocked.h;y++) for(let x=64;x<blocked.w;x++) {
    const i=y*blocked.w+x;
    if(before.data[i]!==dark && blocked.data[i]===dark) shaded++;
  }
  assert.ok(shaded>0,'a visible region beyond the front barrier loses plant illumination');
  for(let y=0;y<=64;y+=16) assert.ok(mine(g.grid,-96,y,'front',g.map.baseAt).ok);
  assert.deepEqual(frame(g).data,before.data);
  for(let y=0;y<=64;y+=16) assert.ok(place(g.grid,-96,y,'stone','back',g.map.baseAt).ok);
  assert.deepEqual(frame(g).data,before.data,'background scenery cannot cast a plant shadow');
});

test('root removal hides the plant, its spore and its light while keeping neighbouring random positions stable',()=>{
  const g=plot(), original=sources(g), before=fungiStrokes(g);
  assert.ok(original.length && before.length);
  assert.ok(mine(g.grid,-112,64,'front',g.map.baseAt).ok);
  assert.deepEqual(sources(g),[]);
  assert.deepEqual(fungiStrokes(g),[]);
  assert.ok(frame(g).data.every(pixel=>pixel===dark));
  assert.ok(place(g.grid,-112,64,'dirt','front',g.map.baseAt).ok);
  assert.deepEqual(sources(g),[],'replacing soil does not resurrect a dug-out natural plant');
  assert.deepEqual(fungiStrokes(g),[]);
});

test('offscreen source extents, negative coordinates and both camera axes preserve overlapping pixels',()=>{
  const g=plot(), large=frame(g,-176,-32,256,192);
  assert.ok(sources(g).length);
  for(const [cam,top] of [[-144,0],[-109,3],[-96,17],[-127,-9]]) {
    const crop=frame(g,cam,top,64,64);
    for(let y=0;y<crop.h;y++) for(let x=0;x<crop.w;x++)
      assert.equal(crop.data[y*crop.w+x],large.data[(y+top+32)*large.w+x+cam+176],`camera ${cam},${top}, pixel ${x},${y}`);
  }
  const offscreen=frame(g,-96,0,48,96);
  assert.ok(sources(g,-96,0,48,96).every(([x])=>x<-96));
  assert.ok(offscreen.data.some(pixel=>pixel!==dark),'a cap outside the viewport still lights its visible border');
});

for(const generatorVersion of [3,7]) test('v'+generatorVersion+': pickaxe root removal and grid saves persist plants and light without new loot',()=>{
  const g=createGame(undefined,'fox',{seed:42,size:'small',generatorVersion});
  let candidates=[];
  for(let cam=g.map.west;cam<g.map.east && !candidates.length;cam+=512)
    candidates=sources(g,cam,0,512,360);
  assert.ok(candidates.length);
  const [sx,sy]=candidates[0], rootX=Math.floor((sx+3)/16)*16;
  const rootY=Math.floor(g.map.ground(sx+3)/16)*16;
  const before=sources(g,rootX-64,0,128,360);
  const originalPlants=before.filter(([x])=>Math.floor((x+3)/16)*16===rootX);
  assert.ok(originalPlants.length);
  g.h.x=rootX-16; g.h.y=rootY;
  const counts=()=>g.pack.cells.filter(Boolean).map(({item,count,instanceId})=>({item,count,...(instanceId && {instanceId})}));
  const oldCounts=counts(), material=materialAt(g.grid,rootX,rootY,'front',g.map.baseAt);
  assert.ok(['dirt','stone'].includes(material));
  assert.ok(editBlock(g,{x:rootX,y:rootY}));
  assert.equal(sources(g,rootX-64,0,128,360).some(([x])=>Math.floor((x+3)/16)*16===rootX),false);
  assert.ok(counts().filter(s=>!oldCounts.some(c=>c.item===s.item)).every(s=>s.item===material),'only ordinary mined terrain may appear');
  const loaded=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assert.equal(loaded.used,true);
  assert.deepEqual(sources(loaded,rootX-64,0,128,360),sources(g,rootX-64,0,128,360));
  assert.deepEqual(frame(loaded,rootX-64,rootY-96,128,160).data,frame(g,rootX-64,rootY-96,128,160).data);
  assert.deepEqual(counts(),loaded.pack.cells.filter(Boolean).map(({item,count,instanceId})=>({item,count,...(instanceId && {instanceId})})));
});

test('digging out one root leaves neighbouring plants at their original seeded positions',()=>{
  const g=plot();
  g.map.baseAt=(x,y,layer)=>layer==='front' && y===64 && [-128,-112].includes(x)?'dirt':null;
  const before=sources(g), stems=fungiStrokes(g);
  const neighbour=before.filter(([x])=>Math.floor((x+3)/16)*16!==-112);
  assert.ok(neighbour.length);
  assert.ok(mine(g.grid,-112,64,'front',g.map.baseAt).ok);
  assert.deepEqual(sources(g),neighbour);
  assert.deepEqual(fungiStrokes(g),stems.filter(([x])=>Math.floor(x/16)*16!==-112));
});

test('plant illumination is a dynamic pass and never uploads an immutable light layer',()=>{
  const g=plot(), previous=globalThis.nativeUpload;
  let uploads=0;
  globalThis.nativeUpload=()=>{uploads++;return 1;};
  try {
    const before=frame(g);
    assert.ok(mine(g.grid,-112,64,'front',g.map.baseAt).ok);
    assert.notDeepEqual(frame(g).data,before.data);
    assert.equal(uploads,0);
  } finally {
    if(previous===undefined) delete globalThis.nativeUpload;
    else globalThis.nativeUpload=previous;
  }
});

test('scrolling into an edited shadow keeps the same light as a fresh view',()=>{
  const g=plot(), fresh=plot();
  frame(g,-144,0,45,48);
  for(const scene of [g,fresh]) {
    for(let y=0;y<=64;y+=16)
      assert.ok(place(scene.grid,-96,y,'stone','front',scene.map.baseAt).ok);
  }
  const view=scene=>frame(scene,-103,2,57,83).data;
  assert.deepEqual(view(g),view(fresh));
  assert.deepEqual(view(g),view(fresh));
  for(let y=0;y<=64;y+=16)assert.ok(mine(g.grid,-96,y,'front',g.map.baseAt).ok);
  assert.notDeepEqual(view(g),view(fresh));
  assert.deepEqual(view(g),view(plot()));
});
