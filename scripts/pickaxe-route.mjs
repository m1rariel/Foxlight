import assert from 'node:assert/strict';
import { bindQuick, stockCount } from '../game/inventory.js';
import { selectSlot } from '../game/pack-controls.js';
import { materialAt } from '../game/grid.js';
import { act, craft, run, walk } from './material-route.mjs';

export function usePick(g,item) {
  const slot=g.pack.cells.findIndex(c=>c?.item===item);
  assert.ok(bindQuick(g,1,{slot}),item);
  assert.ok(selectSlot(g,{},1));
}

// Walk from the workbench to a vein, cut short headings and build the way up.
export function shaft(g,x,ore,count,depth) {
  if (x>360 || x<0) {
    for(let i=0;i<1800 && Math.abs(g.h.x-x)>12;i++)
      run(g,1,{left:g.h.x>x,right:g.h.x<x,jump:g.h.grounded,slash:true});
    run(g,140,{slash:true});run(g,90);
  }
  walk(g,x);
  const surface=g.h.y;
  const at=(u,v)=>materialAt(g.grid,u,v,'front',g.map.baseAt);
  while (stockCount(g,ore)<count && g.h.y<=depth) {
    const y=g.h.y;
    assert.ok(g.h.grounded,JSON.stringify({x,y,hx:g.h.x,hp:g.h.hp,ore}));
    if(y>=surface+48) for(const row of [y-16,y]) for(const dir of [-1,1]) {
      for(const d of [16,32]) {
        const u=x+d*dir;
        if (at(u,row) && (d===16 || at(u,row)===ore)) act(g,u,row);
      }
    }
    if(stockCount(g,ore)>=count)break;
    act(g,x,y);
    assert.ok(g.h.y>y,JSON.stringify({x,y,hx:g.h.x,hy:g.h.y,hp:g.h.hp,ore}));
  }
  assert.ok(stockCount(g,ore)>=count,ore+' '+stockCount(g,ore));
  while (g.h.y>surface) {
    const y=g.h.y-16;
    act(g,x,y,'stone',true);
    assert.equal(g.h.y,y);
  }
  walk(g,264);
}

// Five copper bars, one tin bar, four handle logs and one fuel.
export function bronzePick(g) {
  shaft(g,g.mapSpec.generatorVersion===9?904:g.mapSpec.seed===156?312:408,'copperOre',10,608);
  if (!g.stations.some(s=>s.item==='furnace')) {
    run(g,1,{left:g.workbenches[0].x>g.h.x,right:g.workbenches[0].x<g.h.x});
    run(g,20);
    craft(g,'R003',true);
  }
  for(let i=0;i<5;i++)craft(g,'R012');
  craft(g,'R059');
  usePick(g,'gearR059');
  shaft(g,-712,'tinOre',2,608);
  walk(g,109);
  run(g,1,{press:true,use:true});run(g,90);
  assert.equal(g.h.hp,100);
  walk(g,264);
  craft(g,'R013');
  craft(g,'R019');
  craft(g,'R063');
  usePick(g,'gearR063');
}
