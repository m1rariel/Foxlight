import { syncRingBonuses, manaLimit, staminaLimit } from '../game/vitals.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { c, Screen } from '../game/art.js';
import { interfaceLayer } from '../game/ui-scale.js';
import { text, width } from '../game/type.js';
import { hud } from '../game/ui.js';
import { session } from '../game/session.js';
import { createGame, snapshot } from '../game/world.js';
import { rates } from '../game/encounter-rates.js';
import { huntTable, mobNames } from '../game/hunt-loot.js';
import { huntGear } from '../game/hunt-gear.js';
import { addStock, itemName } from '../game/inventory.js';
import { workshopRecipes } from '../game/workshop.js';
import { browseHunt } from '../game/hunt-book.js';
import './hunt-table.mjs';

test('#568 · every page and row has distinct content and non-overlapping controls at the three Mac scales',()=>{
  const g=createGame(), before=snapshot(g);
  for (const scale of [100,90,80]) {
    const b=new Screen(512,288), layer=interfaceLayer(), app={mode:'hunt',px:-1,py:-1,scale};
    for (const [huntPage,[zone,{weights}]] of Object.entries(rates).entries()) {
      const craft=workshopRecipes.find(r=>r.output.item==='hunt-'+zone);
      const [key,...other]=craft.inputs;
      const source=Object.keys(weights).find(m=>huntTable(m).some(e=>e.item===key.item));
      assert.ok(width(itemName(key.item)+' · '+mobNames[source])<282,zone);
      assert.ok(width(other.map(p=>itemName(p.item)+' ×'+p.count).join(' + '))<282,zone);
      for (const [huntRow,id] of Object.keys(weights).entries()) {
        assert.equal(app.huntPage??0,huntPage);
        assert.equal(app.huntRow??0,huntRow);
        assert.ok(width(mobNames[id])<164);
        b.data.fill(0);
        layer(b,app,canvas=>hud(canvas,g,0,app));
        assert.equal(app.hits.length,12);
        assert.ok(app.hits.some(h=>h.id==='hunt-fishing'));
        assert.ok(app.hits.some(h=>h.id==='hunt-treasures'));
        assert.ok(app.hits.some(h=>h.id==='hunt-toggle'));
        assert.ok(app.hits.some(h=>h.id==='hunt-row-'+huntRow));
        for (const [i,a] of app.hits.entries()) {
          assert.ok(a.x>=0 && a.y>=0 && a.x+a.w<=b.w && a.y+a.h<=b.h);
          for (const c of app.hits.slice(i+1)) {
            assert.ok(a.x+a.w<=c.x || c.x+c.w<=a.x || a.y+a.h<=c.y || c.y+c.h<=a.y);
          }
        }
        if (scale===100 && id!=='mimic') {
          const [rare]=huntTable(id);
          const expected=new Screen(512,288);
          text(expected,itemName(rare.item),235,123,'95cdff');
          text(expected,rare.percent+'%',487,123,'ffcb62',1);
          text(expected,huntGear[rare.item].effect,215,141,'fff1c8');
          for (let i=122*512;i<150*512;i++) if (expected.data[i]) assert.equal(b.data[i],expected.data[i],id);
        }
        browseHunt(app,'hunt-down');
      }
      browseHunt(app,'hunt-next');
    }
    assert.equal(app.huntPage,0);
    assert.equal(app.huntRow,0);
  }
  assert.deepEqual(snapshot(g),before);
});

test('#568 · pause button, mouse, keys, wheel and back work without advancing the world',()=>{
  const key='foxlight.valley.v1',files=new Map([[key,JSON.stringify(snapshot(createGame()))]]);
  const play=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},sound:{enable(){},play(){}}});
  let time=0;
  const frame=()=>play.frame(time+=40,512,288).slice();
  function press(k) {
    play.keyDown(k);
    play.release(k);
    return frame();
  }
  function click(x,y,id) {
    assert.equal(play.point(x,y)?.id,id);
    play.pointerDown(0,x,y,false,false);
    play.release(0);
    return frame();
  }
  frame();press('Escape');
  const before=files.get(key);
  click(156,275,'hunt');
  assert.equal(play.status().mode,'hunt');
  assert.equal(play.needsTimedFrame(),false);
  play.point(-1,-1);
  const first=frame();
  click(95,154,'hunt-row-3');
  play.point(-1,-1);
  assert.notDeepEqual(frame(),first);
  press('ArrowUp');press('ArrowUp');
  assert.deepEqual(press('ArrowUp'),first);
  const next=press('ArrowRight');
  assert.notDeepEqual(next,first);
  play.wheel(-1);
  assert.deepEqual(frame(),first);
  click(356,21,'hunt-next');
  play.point(-1,-1);
  assert.deepEqual(frame(),next);
  click(455,24,'hunt-back');
  assert.equal(play.status().mode,'help');
  press('KeyL');
  assert.equal(play.status().mode,'hunt');
  press('Escape');
  assert.equal(play.status().mode,'help');
  press('Escape');
  assert.equal(play.status().mode,'play');
  assert.equal(files.get(key),before);
});


test('#568 · six worn jewels keep both large reserves legible inside the HUD, including while slowed',()=>{
  const slots=['ring1','ring2','accessory1','accessory2','accessory3','amulet'];
  for (const [stat,limit,capacity,color,items] of [
    ['mana',manaLimit,31,'a495ff',['bat','floating-eye','moon-phantom','crystal-crab','prism-moth','abyss-eye']],
    ['stamina',staminaLimit,28,'8bdd83',['cursed-knight','hunt-sky','cloud-drake','mantis','leopard','star-deer']],
  ]) {
    const g=createGame();
    for (const [i,id] of items.entries()) {
      const item=id==='hunt-sky'?id:'trophy-'+id;
      assert.equal(addStock(g,item,1),1);
      g.gear[slots[i]]=item;
    }
    syncRingBonuses(g);
    assert.equal(limit(g.h),capacity);
    for (const active of [false,true]) for(const value of [0,5,capacity-1,capacity]) {
      g.h[stat]=value;
      g.h.conditions=active?{slow:{remaining:1}}:null;
      const y=stat==='mana'?(active?36:33):(active?46:44);
      const b=new Screen(512,288), label=new Screen(512,288);
      hud(b,g,0,{mode:'play',px:-1,py:-1});
      text(label,value+'/'+capacity,117,y,color,.5);
      let fill=0;
      for(let row=y;row<=y+8;row++)for(let x=94;x<=260;x++) {
        const i=row*b.w+x;
        if(label.data[i]) assert.equal(b.data[i],label.data[i]);
        if(b.data[i]!==c(color)) continue;
        assert.ok(x<141,stat+' at '+x);
        if(row===y+8)fill++;
      }
      assert.equal(fill,Math.round(46*value/capacity));
      for(const scale of [80,90,100]) {
        const screen=new Screen(512,288), app={mode:'play',scale,px:-1,py:-1};
        interfaceLayer()(screen,app,layer=>hud(layer,g,0,app));
        const w=Math.round(51200/scale), height=Math.round(28800/scale);
        const row=Math.floor((y+8.5)*288/height);
        let visible=0;
        for(let x=0;x<512;x++) {
          const u=Math.floor((x+.5)*w/512);
          if(u<94 || u>=140) continue;
          const filled=u<94+fill;
          assert.equal(screen.data[row*512+x],c(filled?color:'64485a'),[stat,active,scale,value,x].join('/'));
          visible++;
        }
        assert.ok(visible>=36);
      }
    }
  }
});
