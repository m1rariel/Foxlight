import test from 'node:test';
import { approach } from './resident-route.mjs';
import assert from 'node:assert/strict';
import { createGame, promptFor, snapshot } from '../game/world.js';
import { session } from '../game/session.js';
import { Screen, W, H } from '../game/art.js';
import { drawHero } from '../game/hero.js';
import { gearPanel } from '../game/gear-ui.js';
import { GENERATOR_VERSION } from '../game/generator.js';
import { addStock } from '../game/inventory.js';
import { armorPoints } from '../game/armor.js';
import { vitalLimit } from '../game/vitals.js';
import { run, walk } from './material-route.mjs';

function launch(data) {
  const key=data.version===2?'foxlight.world.v2':'foxlight.valley.v1';
  const files=new Map([[key,JSON.stringify(data)]]);
  const play=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},
    sound:{enable(){},play(){}}});
  let time=1;
  function frames(n=1) {for(let i=0;i<n;i++)play.frame(time+=60,W,H);}
  function press(k,n=1) {play.keyDown(k);play.release(k);frames(n);}
  function hit(id) {
    for(let y=2;y<H;y+=5) for(let x=2;x<W;x+=5) {
      const target=play.point(x,y);
      if(target?.id===id)return target;
    }
  }
  function click(id) {
    const target=hit(id);
    assert.ok(target,'Missing '+id);
    play.pointerDown(0,target.x+2,target.y+2,false,false);
    play.release(0);
    frames();
  }
  function read() {play.save();return JSON.parse(files.get(key));}
  frames();
  assert.equal(play.status().mode,'play');
  return {press,hit,click,read,play,frames};
}

function stats(g) {
  return {gear:g.gear, inventory:snapshot(g).inventory, coins:g.coins, armor:armorPoints(g),
    limits:['hp','mana','stamina'].map(id=>vitalLimit(g.h,id)),
    reserves:[g.h.hp,g.h.mana,g.h.stamina], boots:g.h.springBoots, glove:g.h.goldGlove};
}

test('small/42: reach the settlement, talk with E, choose one scarf and remove or wear it after reloading',()=>{
  const g=createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:GENERATOR_VERSION});
  walk(g,-145);
  for(let i=0;i<600;i++)run(g,1,{left:g.h.x>-236,slash:true});
  run(g,90);
  approach(g,g.recipeSites.tailor.x);
  assert.equal(promptFor(g)?.type,'tailor');
  assert.ok(addStock(g,'gearR080',1) && addStock(g,'heartRing',1));
  const p=launch({...snapshot(g),residentJournal:{tailor:{step:6}}});
  const starter=createGame(p.read());
  p.press('KeyB');
  for(const [item,slot] of [['sword','mainHand'],['gearR080','body'],['heartRing','ring1']]) {
    p.click('cell:'+starter.pack.cells.findIndex(c=>c?.item===item));
    p.click('wear:'+slot);
  }
  p.press('Escape');
  p.press('KeyE',12);
  p.click('talk-service');
  assert.ok(p.hit('property:scarf-claim:crimson') && p.hit('property:scarf-claim:green'));
  p.press('Escape');
  assert.equal(p.read().tailor,undefined);
  p.press('Escape');
  p.frames(16);
  p.press('KeyE',12);
  p.click('talk-service');
  const before=createGame(p.read());
  assert.deepEqual(before.gear,{mainHand:'sword',body:'gearR080',ring1:'heartRing'});
  assert.equal(armorPoints(before),3);
  assert.equal(vitalLimit(before.h,'hp'),105);
  p.click('property:scarf-claim:blue');
  const saved=p.read(), worn=createGame(saved);
  assert.deepEqual(saved.tailor,{gift:'blue',worn:true});
  assert.equal(worn.h.cosmeticScarf,'blue');
  assert.deepEqual(stats(worn),stats(before));
  p.press('Escape');

  assert.notEqual(worn.recipeSites.tailor.x,g.recipeSites.tailor.x);
  Object.assign(worn.h,worn.recipeSites.tailor);
  const again=launch(snapshot(worn));
  again.press('KeyE',12);
  again.click('talk-service');
  assert.equal(again.hit('property:scarf-claim:crimson'),undefined);
  again.click('property:scarf-toggle');
  const removedSave=again.read(),removed=createGame(removedSave);
  assert.deepEqual(removedSave.tailor,{gift:'blue',worn:false});
  assert.equal(removed.h.cosmeticScarf,undefined);
  assert.deepEqual(stats(removed),stats(worn));
  const reloaded=launch(removedSave);
  reloaded.press('KeyB');
  reloaded.click('property:scarf');
  reloaded.click('property:scarf-toggle');
  assert.deepEqual(reloaded.read().tailor,saved.tailor);
});

test('all heroes show each color, then recover exactly the equipped appearance',()=>{
  for (const species of ['fox','wolf','raccoon','rabbit','cat']) {
    const g=createGame(undefined,species);
    Object.assign(g.h,{grounded:true,vx:0,face:1,stride:0,tool:0,springBoots:true,goldGlove:true});
    function draw() {
      const world=new Screen(120,110),portrait=new Screen(178,170);
      drawHero(world,g.h,60,75,0);
      gearPanel(portrait,g,{},()=>false,0,0);
      return [world,portrait].map(b=>Buffer.from(b.data.buffer));
    }
    const original=draw(), colors=new Set();
    for(const color of ['crimson','blue','green']) {
      g.h.cosmeticScarf=color;
      const [world,portrait]=draw();
      assert.notDeepEqual(world,original[0]);
      assert.notDeepEqual(portrait,original[1]);
      colors.add(world.toString('base64'));
    }
    assert.equal(colors.size,3);
    delete g.h.cosmeticScarf;
    assert.deepEqual(draw(),original);
  }
});

test('legacy saves show the tailor, reject invalid saved colors and offer no gift at a distance',()=>{
  const g=createGame();
  const p=launch({...snapshot(g),tailor:{gift:'__proto__',worn:true}});
  p.press('KeyE',12);
  assert.equal(p.play.status().mode,'play');
  p.press('KeyB');
  assert.equal(p.hit('property:scarf'),undefined);
  assert.equal(p.read().tailor,undefined);
  Object.assign(g.h,g.recipeSites.tailor);
  const near=launch(snapshot(g));
  near.press('KeyE',12);
  near.click('talk-service');
  assert.equal(near.play.needsTimedFrame(),false);
  near.click('property:scarf-claim:green');
  assert.deepEqual(near.read().tailor,{gift:'green',worn:true});
});
