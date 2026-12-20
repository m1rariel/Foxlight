import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen, c } from '../game/art.js';
import { createGame, snapshot, STEP, tick } from '../game/world.js';
import { drawTerrain } from '../game/grid-art.js';
import { drawBiomes } from '../game/biome-surface.js';
import { paintStrata } from '../game/cave-art.js';
import { reload } from './route-actions.mjs';

const world=(seed,size='small')=>createGame(undefined,'fox',{size,seed,generatorVersion:6});
function boundaries(map) {
  const edges=[];
  for(let x=-4096;x<=4608;x+=16)
    if(map.biomeAt(x-1,0)!==map.biomeAt(x,0)) edges.push(x);
  assert.equal(edges.length,4);
  return edges;
}

test('Surface objects stay inside their own region, including all painted pixels of the crown and pyramid',()=>{
  for (const seed of [0,1,37,147,323,876,1984,999999]) {
    const g=world(seed);
    const b=new Screen(9216,360);
    let pyramids=0;
    b.blit=function(sprite,sx) {
      const center=sx+sprite.w/2-4608;
      const biome=g.map.biomeAt(center,0);
      if(sprite.data.includes(c('af7a87'))) {
        assert.equal(g.map.biomeAt(center-200,0),'desert');
        pyramids++;
      }
      for(let u=0;u<sprite.w;u++) {
        const x=sx+u-4608;
        if(g.map.biomeAt(x,0)===biome) continue;
        for(let v=0;v<sprite.h;v++)
          assert.equal(sprite.data[v*sprite.w+u],0,JSON.stringify({seed,biome,x,center,v}));
      }
    };
    drawBiomes(b,g,-4608);
    assert.ok(pyramids>0);
  }
});

test('Transition weight changes within a tile on both faces of the jungle and desert seam',()=>{
  const g=world(323), edge=boundaries(g.map).at(-1);
  function paint(x,front,forced) {
    const b=new Screen(16,16), y=256;
    b.offsetY=-y;
    const game=forced ? {...g,map:{...g.map,biomeAt:()=>forced}} : g;
    paintStrata(b,game,game.map.biomeAt(x,y),0,x,y,front,'stone',()=>true,[],[]);
    return b.data;
  }
  for(const front of ['stone',null]) {
    const weights=[];
    for(const x of [edge-16,edge]) {
      const pixels=paint(x,front), a=paint(x,front,'jungle'), d=paint(x,front,'desert');
      for(let u=0;u<16;u++) {
        let total=0,delta=0;
        for(let i=u;i<256;i+=16) for(const shift of [0,8,16]) {
          const channel=p=>(p[i]>>shift)&255;
          const diff=channel(d)-channel(a);
          delta+=diff*(channel(pixels)-channel(a));
          total+=diff*diff;
        }
        weights.push(delta/total);
      }
    }
    assert.ok(weights.at(-1)-weights[0]>.24);
    for(let i=1;i<weights.length;i++) assert.ok(Math.abs(weights[i]-weights[i-1])<.045);
  }
});

test('Cross every boundary in both directions and compare shifted camera crops after reload',()=>{
  for(const [size,seed] of [['small',323],['medium',0],['large',999999]]) {
    const w=world(seed,size);
    for(const species of ['fox','cat']) for(const edge of boundaries(w.map)) {
      const x=edge-88;
      let g=createGame({...snapshot(w),species,x,y:w.map.ground(x)});
      for(const right of [true,false]) {
        for(let i=0;i<500 && (right?g.h.x<edge+64:g.h.x>edge-64);i++)
          tick(g,STEP,{right,left:!right,jump:g.h.grounded || !!g.h.wall});
        for(let i=0;i<130;i++) tick(g,STEP);
        assert.ok(right?g.h.x>edge:g.h.x<edge,JSON.stringify({seed,edge,right,x:g.h.x,y:g.h.y,hp:g.h.hp}));
        assert.ok(g.h.grounded && g.h.hp>0);
        const wide=new Screen(720,400), cropped=new Screen(384,234);
        wide.offsetY=right?25:-55;
        cropped.offsetY=wide.offsetY-63;
        drawTerrain(wide,g,edge-360);
        g=reload(g);
        drawTerrain(cropped,g,edge-199);
        for(let row=0;row<cropped.h;row++) {
          const i=(63+row)*wide.w+161;
          assert.deepEqual(cropped.data.subarray(row*384,(row+1)*384),wide.data.subarray(i,i+384));
        }
      }
    }
  }
});
