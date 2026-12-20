import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen } from '../game/art.js';
import { characters } from '../game/characters.js';
import { expand } from '../game/backpack.js';
import { gearSlots } from '../game/gear.js';
import { gearPanel } from '../game/gear-ui.js';
import { hud } from '../game/ui.js';
import { session } from '../game/session.js';
import { createGame, snapshot } from '../game/world.js';

const hands = ['mainHand','offHand'];
const center = hit => [hit.x+hit.w/2,hit.y+hit.h/2];
function launch(data) {
  const key = data.version===1 ? 'foxlight.valley.v1' : 'foxlight.world.v2';
  const files = new Map([[key,JSON.stringify(data)],['foxlight.active',key]]);
  const play = session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},
    sound:{enable(){},play(){}}});
  let now=1;
  const frame=()=>play.frame(now+=60);
  frame();
  function target(id) {
    for(let y=2;y<288;y+=4) for(let x=2;x<512;x+=4) {
      const hit=play.point(x,y);
      if(hit?.id===id) return center(hit);
    }
    assert.fail('Missing hit '+id);
  }
  function click(id) {
    play.pointerDown(0,...target(id),false,false);
    play.release(0);
    frame();
  }
  function begin(source,destination,intermediate=false) {
    const from=target(source), to=target(destination);
    play.pointerDown(0,...from,false,false);
    if(intermediate) frame();
    assert.equal(play.point(...to)?.id,destination);
    if(intermediate) frame();
  }
  function drag(source,destination,intermediate=false) {
    begin(source,destination,intermediate);
    play.release(0);
    frame();
  }
  function read() { play.save(); return JSON.parse(files.get(key)); }
  click('pack');
  return {play,frame,click,begin,drag,read,target};
}
function ownership(saved) {
  const g=createGame(saved);
  const instances=g.pack.cells.filter(cell=>cell?.instanceId).map(cell=>cell.instanceId).sort();
  assert.equal(new Set(instances).size,instances.length,'Tool instances occur once in storage');
  assert.equal(new Set(Object.values(g.gear)).size,Object.keys(g.gear).length,'Hands reference distinct tools');
  for(const item of Object.values(g.gear)) assert.equal(g.pack.cells.filter(cell=>cell?.item===item).length,1);
  return {instances,cells:g.pack.cells,quick:g.pack.quick,gear:g.gear};
}

for(const version of [1,2]) for(const intermediate of [false,true]) {
  test(`A1a drag assigns and moves one tool, v${version}, intermediate frame=${intermediate}`,()=>{
    const spec=version===2?{seed:147,size:'small',generatorVersion:7}:undefined;
    const initial=snapshot(createGame(undefined,'fox',spec));
    const p=launch(initial), baseline=ownership(p.read());
    const slot=baseline.cells.findIndex(cell=>cell?.item==='pickaxe');
    for(const hand of hands) {
      p.drag('cell:'+slot,'wear:'+hand,intermediate);
      const saved=p.read(), after=ownership(saved);
      assert.deepEqual(after.gear,{[hand]:'pickaxe'});
      assert.deepEqual(after.cells,baseline.cells);
      assert.deepEqual(after.quick,baseline.quick);
      assert.deepEqual(after.instances,baseline.instances);
    }
    p.click('sort');
    const sorted=p.read();
    assert.deepEqual(ownership(sorted).gear,{offHand:'pickaxe'});
    assert.deepEqual(ownership(sorted).instances,baseline.instances);
    const reloaded=launch(sorted);
    assert.deepEqual(ownership(reloaded.read()),ownership(sorted));
  });
}

test('A1a uses mouse-up coordinates even when the last drag event was elsewhere',()=>{
  const p=launch(snapshot(createGame()));
  const baseline=ownership(p.read());
  const tool=baseline.cells.findIndex(cell=>cell?.item==='axe');
  const from=p.target('cell:'+tool), to=p.target('wear:offHand');
  p.begin('cell:'+tool,'wear:mainHand');
  p.play.release(0,-1,-1);
  assert.deepEqual(ownership(p.read()),baseline);
  p.play.blur();
  p.frame();
  p.play.pointerDown(0,...from,false,false);
  p.play.release(0,...to);
  assert.deepEqual(ownership(p.read()).gear,{offHand:'axe'});
});

test('A1a blur cancels a pending hand drop and incompatible drops preserve ownership',()=>{
  const p=launch(snapshot(createGame()));
  const baseline=ownership(p.read());
  const tool=baseline.cells.findIndex(cell=>cell?.item==='axe');
  p.begin('cell:'+tool,'wear:mainHand',true);
  p.play.blur();
  p.play.release(0);
  p.frame();
  p.click('wear:offHand');
  assert.deepEqual(ownership(p.read()),baseline,'Blur clears both drag and cursor reservation');
  p.drag('cell:'+tool,'wear:mainHand');
  const equipped=ownership(p.read());
  const sword=equipped.cells.findIndex(cell=>cell?.item==='sword');
  p.drag('cell:'+sword,'wear:ring1',true);
  assert.deepEqual(ownership(p.read()),equipped,'Incompatible slot cannot replace or consume a tool');
  p.play.blur();
  p.play.release(0);
  p.frame();
  assert.deepEqual(ownership(launch(p.read()).read()),equipped);
});

function constellation(hits,w,h) {
  const slots=hits.filter(hit=>hit.id.startsWith('wear:'));
  assert.deepEqual(slots.map(hit=>hit.id.slice(5)).sort(),gearSlots.map(slot=>slot.id).sort());
  for(const [i,a] of slots.entries()) {
    assert.ok(a.x>=0&&a.y>=0&&a.x+a.w<=w&&a.y+a.h<=h,a.id);
    for(const b of slots.slice(i+1)) assert.ok(
      a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y,a.id+' overlaps '+b.id);
  }
  const ring=slots.filter(hit=>!hands.includes(hit.id.slice(5)));
  assert.equal(ring.length,14);
  const centers=ring.map(center);
  const cx=centers.reduce((sum,[x])=>sum+x,0)/14, cy=centers.reduce((sum,[,y])=>sum+y,0)/14;
  const rx=Math.max(...centers.map(([x])=>Math.abs(x-cx)));
  const ry=Math.max(...centers.map(([,y])=>Math.abs(y-cy)));
  for(const [x,y] of centers) {
    const radius=((x-cx)/rx)**2+((y-cy)/ry)**2;
    assert.ok(radius>0.8&&radius<1.2,'All fourteen slots follow the same orbit');
  }
  for(const hand of slots.filter(hit=>hands.includes(hit.id.slice(5))))
    assert.ok(hand.y>=Math.max(...ring.map(hit=>hit.y+hit.h)),'Hands sit below the orbit');
}

function panel(g) {
  const screen=new Screen(196,180), hits=[];
  gearPanel(screen,g,{},(b,app,id,x,y,w,h)=>{hits.push({id,x,y,w,h});return 'fff1c8';},8,4);
  return {screen,hits};
}

test('A1a draws five species and live reserves with sixteen visible constellation targets at both capacities',()=>{
  const portraits=[];
  for(const {id} of characters) {
    const g=createGame(undefined,id);
    const direct=panel(g);
    constellation(direct.hits,direct.screen.w,direct.screen.h);
    portraits.push(Array.from(direct.screen.data).join(','));
    for(const pool of ['hp','mana','stamina']) {
      const before=panel(g).screen.data;
      g.h[pool]--;
      assert.notDeepEqual(panel(g).screen.data,before,pool+' is displayed from the current hero');
      g.h[pool]++;
    }
    for(const capacity of [30,60]) {
      if(capacity===60) g.pack=expand(g.pack);
      for(const [w,h] of [[512,288],[699,320],[1024,384]]) {
        const app={mode:'pack'};
        hud(new Screen(w,h),g,0,app);
        constellation(app.hits,w,h);
        assert.equal(app.hits.filter(hit=>hit.id.startsWith('cell:')).length,capacity);
      }
    }
  }
  assert.equal(new Set(portraits).size,5,'Each selected species has its own rendered portrait');
});
