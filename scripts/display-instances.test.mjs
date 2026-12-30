import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, snapshot, STEP, tick} from '../game/world.js';
import {creature} from '../game/encounters.js';
import {nextFang, fangDescription} from '../game/fang.js';
import {editPack} from '../game/pack-controls.js';
import {expand, move} from '../game/backpack.js';
import {addStock, bindQuick} from '../game/inventory.js';
import {editBlock} from '../game/terrain.js';
import {putDisplay, takeDisplay} from '../game/display.js';
import {session} from '../game/session.js';
import {surface, c} from '../game/art.js';
import {text} from '../game/type.js';
import {hud} from '../game/ui.js';

function equip(g,slot,hand) {
  const app={packFilter:'equipment'};
  editPack(g,app,'cell:'+slot);
  assert.ok(editPack(g,app,'wear:'+hand));
  assert.equal(g.equippedFangId,g.pack.cells[slot].instanceId);
}

function home(g) {
  Object.assign(g.h,{x:264,y:208,grounded:true});
  addStock(g,'mannequin',1);
  assert.ok(editBlock(g,{x:288,y:192,material:'mannequin',place:true}));
  return g.decor[0];
}

test('a session can display and return one Mimic drop while keeping the other in the off hand',()=>{
  const g=createGame();
  g.used=true;
  for(let i=0;i<2;i++) {
    const mimic=creature('mimic',390,208,'desert',g);
    Object.assign(mimic,{awake:true,hp:1});
    g.slimes=[mimic];
    Object.assign(g.h,{x:348,y:208,face:1,grounded:true});
    g.combatSeed=1;
    for(let j=0;j<50 && mimic.hp;j++) tick(g,STEP,{slash:true});
    assert.equal(g.coinDrops[0]?.fang?.instanceId,'fang:'+i);
    g.h.x=390;
    for(let j=0;j<65;j++) tick(g,STEP);
  }
  home(g);
  const [a,b]=g.pack.cells.filter(s=>s?.item==='fangBlade');
  const first=g.pack.cells.indexOf(a), second=29;
  assert.notEqual(a.rarity,b.rarity);
  g.pack=move(g.pack,{slot:g.pack.cells.indexOf(b)},{slot:second});
  assert.ok(bindQuick(g,8,{slot:first}));
  assert.ok(bindQuick(g,9,{slot:second}));
  equip(g,first,'offHand');
  const key='foxlight.valley.v1',files=new Map([[key,JSON.stringify(snapshot(g))]]);
  const play=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},sound:{enable(){},play(){}}});
  let now=0;
  const frame=()=>play.frame(now+=20,512,288);
  const read=()=>{play.save();return createGame(JSON.parse(files.get(key)));};
  function click(x,y,right=false) {
    play.pointerDown(0,x,y,right,false);
    play.release(0);
    frame();
  }
  function open() {
    const loaded=read();
    click(296-Math.round(loaded.cam),200-Math.round(loaded.camY),true);
    assert.equal(play.status().mode,'decor');
  }
  function button(id) {
    for(let y=72;y<216;y+=4)for(let x=116;x<396;x+=4)if(play.point(x,y)?.id===id)return click(x,y);
    assert.fail('Missing '+id);
  }
  frame();
  open();
  button('decor-next');
  button('display:'+first);
  assert.equal(play.status().mode,'decor');
  assert.equal(read().decor[0].display,undefined);
  button('display:'+second);
  assert.equal(play.status().mode,'play');
  const shown=read();
  assert.ok(shown.used);
  assert.deepEqual(shown.decor[0].display,b);
  assert.equal(shown.pack.cells[second],null);
  assert.deepEqual(shown.pack.quick[8],{slot:first});
  assert.equal(shown.pack.quick[9],null);
  assert.deepEqual(shown.h.fang,a);
  assert.equal(shown.gear.offHand,'fangBlade');
  open();
  button('decor-take');
  const returned=read();
  assert.deepEqual(returned.pack.cells.filter(s=>s?.item==='fangBlade'),[a,b]);
  assert.deepEqual(returned.h.fang,a);
  assert.equal(returned.decor[0].display,undefined);
  const newSlot=returned.pack.cells.findIndex(s=>s?.instanceId===b.instanceId);
  assert.notEqual(newSlot,second);
  open();
  button('decor-next');
  button('display:'+newSlot);
  assert.deepEqual(read().decor[0].display,b);
});

test('same rarity in different cells remains identifiable on every page, including a worn blade and the last slot',()=>{
  const g=createGame(), decor=home(g);
  g.pack=expand(g.pack);
  for(let i=5;i<60;i++)g.pack.cells[i]=nextFang(g);
  equip(g,59,'mainHand');
  const worn=g.pack.cells[59],free=g.pack.cells.findIndex(s=>s?.rarity===worn.rarity);
  assert.notEqual(free,59);
  const before=snapshot(g);
  assert.equal(putDisplay(g,decor,59),false);
  assert.deepEqual(snapshot(g),before);
  for(const [w,h] of [[512,288],[641,361],[960,540]]) {
    const screen=surface(w,h), expected=surface(w,h);
    const slots=[];
    for(let page=0;;page++) {
      const app={mode:'decor',decor,decorPage:page,decorHint:'Сначала сними предмет'};
      hud(screen,g,0,app);
      for(const hit of app.hits) {
        const {id,x,y,w:width,h:height}=hit;
        assert.ok(x>=w/2-140 && x+width<=w/2+140 && y>=h/2-73 && y+height<=h/2+73);
        for(const other of app.hits)if(other!==hit)
          assert.ok(x+width<=other.x || x>=other.x+other.w || y+height<=other.y || y>=other.y+other.h,id+' vs '+other.id);
        if(!id.startsWith('display:'))continue;
        const slot=Number(id.slice(8)),stack=g.pack.cells[slot];
        slots.push(slot);
        if(stack.item!=='fangBlade')continue;
        expected.data.fill(0);
        const label='Яч. '+(slot+1)+' · Клинок · '+fangDescription(stack)[0]+(slot===59?' · в руке':'');
        text(expected,label,Math.floor(w/2),y+6,'fff1c8',.5);
        for(let row=y+6;row<y+13;row++)for(let col=x;col<x+width;col++) {
          const index=row*w+col;
          assert.equal(screen.data[index]===c('fff1c8'),expected.data[index]===c('fff1c8'),label);
        }
      }
      if(!app.hits.some(hit=>hit.id==='decor-next'))break;
    }
    assert.deepEqual(slots,[1,2,3,...Array.from({length:55},(_,i)=>5+i)]);
  }
  const original=g.pack.cells[free];
  original.enhancements={upgrade:2,sockets:0,enchantments:0};
  original.favorite=true;
  assert.ok(putDisplay(g,decor,free));
  assert.deepEqual(g.h.fang,worn);
  const shown=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assert.deepEqual(shown.decor[0].display,original);
  assert.ok(takeDisplay(shown,shown.decor[0]));
  const returned=createGame(JSON.parse(JSON.stringify(snapshot(shown))));
  assert.deepEqual(returned.h.fang,worn);
  assert.deepEqual(returned.pack.cells[free],original);
});
