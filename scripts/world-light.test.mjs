import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen, c } from '../game/art.js';
import { createGame } from '../game/world.js';
import { renderer } from '../game/render.js';
import { mine } from '../game/grid.js';
import { mineSight } from '../game/mine-sight.js';
import { drawFoxMagic, drawWispLight } from '../game/fox-art.js';
import { plantSources, wispSources } from '../game/light-sources.js';
import { paintDiscoveries } from '../game/discovery-art.js';
import { paintYardSite } from '../game/yard-art.js';
import { drawVillageSellers } from '../game/village-trade-art.js';
import { villageSellersPresent } from '../game/village-trade.js';

const world=()=>createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:9});
const dark=c('080711');

test('#623 · mushroom picker, dyer and architect keep their palette under overlapping lights',()=>{
  const g=world(), draw=renderer(()=>{}), app={mode:'play',weather:false};
  for(const role of ['picker','dyer','architect']) {
    const {x,y}=g.residents.find(r=>r.role===role)?.site ?? villageSellersPresent(g).find(s=>s.role===role);
    if(role==='picker') assert.ok(plantSources(g,x-8,16,y-38,y).length>=4);
    Object.assign(g,{cam:x-256,camY:y-160});
    Object.assign(g.h,{x:x+90,y,face:1});
    for(const item of [null,'torch','lamp','lantern','campfire','wisps']) {
      g.decor=item && item!=='wisps' ? [{item,x:x-8,y:y-24}] : [];
      g.wisps=item==='wisps'?5:0;
      const actual=draw(g,app), portrait=new Screen();
      portrait.offsetY=app.viewTop;
      if(role==='picker') paintYardSite(portrait,x-app.cam,y,'R131',g.knownRecipes.has('R131'),g.t);
      if(role==='dyer') paintDiscoveries(portrait,{t:g.t,recipeSites:{dyer:{x,y}}},app.cam);
      if(role==='architect') drawVillageSellers(portrait,g,app.cam);
      let count=0;
      for(let i=0;i<portrait.data.length;i++) if(portrait.data[i]) {
        assert.equal(actual.data[i],portrait.data[i],role+' / '+item+' / '+i);
        count++;
      }
      assert.ok(count>700,role);
    }
  }
});

function shaft() {
  const g=world();
  for(let x=240;x<272;x+=16) for(let y=384;y<544;y+=16)
    assert.ok(mine(g.grid,x,y,'front',g.map.baseAt).ok);
  return g;
}

test('#624 · moving in a two-cell shaft fades into either wall without lighting the next block',()=>{
  const g=shaft(), draw=renderer(()=>{}), app={mode:'play',weather:false};
  for(const wisps of [1,5]) for(const face of [-1,1]) for(let i=0;i<6;i++) {
    Object.assign(g,{cam:i,camY:320+i,wisps,t:i*.27});
    Object.assign(g.h,{x:251+i*2,y:479-i*3,face});
    const b=draw(g,app);
    // Isolate the continuous falloff from ore textures and the moving tail.
    const mask=new Screen(80,128),cam=217+i;
    mask.offsetY=-400+i;
    mask.data.fill(c('ffffff'));
    mask.mineSight=mineSight(mask,g,cam);
    drawWispLight(mask,g,cam);
    mask.mineSight.apply();
    for(const [x,y] of wispSources(g)) {
      assert.ok(x>=240 && x<272);
      const wall=d=>face===1?239-d:272+d;
      const ray=d=>b.data[(y+app.viewTop)*b.w+wall(d)-app.cam];
      const green=d=>(ray(d)>>>8)&255;
      const level=d=>mask.data[(y+mask.offsetY)*mask.w+wall(d)-cam]&255;
      for(let d=1;d<=16;d++) {
        const step=level(d-1)-level(d);
        assert.ok(step>0 && step<=25,[x,y,face,i,d,step].join(','));
      }
      assert.notEqual(ray(0),dark,'the face stays visible');
      assert.ok(green(15)<=10,'no bright rectangular edge');
      assert.equal(ray(16),dark);
    }
  }
});

test('#624 · only the glow, never the sprite, touches shaft walls, floor or ceiling',()=>{
  const g=shaft(), cam=211,top=373;
  for(const y of [416,544]) for(const face of [-1,1]) for(const wisps of [1,5]) {
    Object.assign(g.h,{x:256,y,face});
    g.wisps=wisps;
    const b=new Screen(93,196);
    b.offsetY=-top;
    const points=drawWispLight(b,g,cam);
    const lit=b.data.slice();
    drawFoxMagic(b,g,cam,points);
    let flamePixels=0;
    for(let i=0;i<lit.length;i++) if(lit[i]!==b.data[i]) {
      const x=cam+i%b.w,y=top+Math.floor(i/b.w);
      assert.ok(x>=240 && x<272 && y>=384 && y<544,'flame in rock at '+x+','+y);
      flamePixels++;
    }
    assert.ok(flamePixels>=12*wisps);
  }
});
