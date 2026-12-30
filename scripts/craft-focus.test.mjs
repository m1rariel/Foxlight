import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen, c } from '../game/art.js';
import { nextFang, fangDescription } from '../game/fang.js';
import { upgradeDescription } from '../game/gear-limits.js';
import { editPack } from '../game/pack-controls.js';
import { recipePageEntries, searchBook } from '../game/recipe-book.js';
import { recipeHint } from '../game/recipe-discovery.js';
import { text } from '../game/type.js';
import { hud, includes } from '../game/ui.js';
import { interfaceLayer } from '../game/ui-scale.js';
import { createGame } from '../game/world.js';

function view(scale, fontHeight) {
  const g = createGame(), screen = new Screen(), overlay = interfaceLayer();
  const app = {mode:'pack', scale, fontHeight, px:-1, py:-1};
  function draw() {
    screen.data.fill(0);
    overlay(screen, app, b => hud(b,g,0,app));
  }
  function hit(id) {
    const button = app.hits.find(h => h.id === id);
    assert.ok(button, id);
    const {x,y,w,h} = button;
    assert.ok(x>=0 && y>=0 && x+w<=screen.w && y+h<=screen.h, id);
    assert.deepEqual(app.hits.filter(a=>includes(a,x+w/2,y+h/2)),[button]);
    return button;
  }
  function click(id, secondary=false) {
    hit(id);
    editPack(g,app,id,secondary);
    draw();
  }
  function visible(label, dx, dy, ink, align=0) {
    const expected = new Screen();
    overlay(expected,{scale,fontHeight,hits:[]},b=>{
      text(b,label,Math.floor((b.w-496)/2)+dx,Math.floor((b.h-272)/2)+dy,ink,align);
    });
    let count=0;
    for(let i=0;i<expected.data.length;i++) if(expected.data[i]===c(ink)) {
      assert.equal(screen.data[i],expected.data[i],label+' '+scale+'% '+fontHeight+'px');
      count++;
    }
    assert.ok(count>0,label);
  }
  return {g,app,screen,draw,hit,click,visible};
}

test('#629 · short clues occupy one line and still open the full locked recipe',()=>{
  for(const scale of [80,100]) for(const fontHeight of [7,9]) {
    const {app,screen,draw,hit,click,visible} = view(scale,fontHeight);
    draw();
    click('craft');
    const {x,y,w,h} = hit('recipe:R030');
    const rows = new Set();
    for(let j=y;j<y+h;j++) for(let i=x;i<x+w;i++) {
      if(screen.data[j*screen.w+i]===c('d8b7a0')) rows.add(j);
    }
    assert.ok(rows.size>=5 && rows.size<=fontHeight);
    click('recipe:R030');
    visible(recipeHint('R030'),338,184,'fff1c8',.5);
    assert.ok(!app.hits.some(a=>/^(link:|make|place)/.test(a.id)));
  }
});

test('#629 · split a stack, search, see both sources and craft from them on a 512×288 screen',()=>{
  for(const scale of [80,85,90,95,100]) for(const fontHeight of [7,8,9]) {
    const {g,app,draw,click,visible} = view(scale,fontHeight);
    const slots = Array(40).fill(null);
    slots[39]={item:'wood',count:5};
    g.chests=[{id:1,x:g.h.x+16,y:g.h.y,slots}];
    draw();
    click('chests');
    click('take:39',true);
    click('deposit::29');
    assert.deepEqual(g.pack.cells[29],{item:'wood',count:1});
    click('chestCraft');
    click('recipes:search');
    searchBook(g,app,'верстак');
    draw();
    click('recipe:R001');
    assert.ok(recipePageEntries(g,app).current.ready);
    visible('Рюкзак 1 · Сундуки 4',216,164,'d8b7a0');
    click('recipes:bag');
    visible('Рюкзак 1 · Сундуки 4',286,164,'d8b7a0');
    click('makeWorkbench');
    assert.equal(g.chests[0].slots[39].count,1);
    assert.ok(g.pack.cells.some(stack=>stack?.item==='workbench'));
  }
});

test('#629 · tall comparison keeps each blade line intact above the filters',()=>{
  for(const scale of [80,85,90,95,100]) for(const fontHeight of [8,9]) {
    const {g,app,screen,draw,hit,click} = view(scale,fontHeight);
    for(let i=0;i<7;i++) g.pack.cells[10+i]=nextFang(g);
    const cell=tier=>'cell:'+g.pack.cells.findIndex(s=>s?.item==='fangBlade' && s.rarity===tier);
    draw();
    click(cell(4));
    click('wear:mainHand');
    const filter=hit('filter:all');
    const filterRows=()=>screen.data.slice(filter.y*screen.w,(filter.y+filter.h)*screen.w);
    const before=filterRows();
    app.focus=cell(6);
    draw();
    assert.deepEqual(filterRows(),before);
    const [name,extra,power]=fangDescription(g.h.fang);
    const ancient=g.pack.cells.find(s=>s?.rarity===6);
    const lines=['Надето · '+name+' · '+upgradeDescription(g.h.fang),extra,power,fangDescription(ancient)[2]];
    // Draw each line in isolation so that later rows cannot hide missing pixels in the reference.
    const overlay=interfaceLayer(),expected=new Screen();
    for(const [i,label] of lines.entries()) {
      const ink=i<2?'ffad59':'fff1c8';
      overlay(expected,{scale,fontHeight,hits:[]},b=>{
        b.data.fill(0);
        text(b,label,Math.floor((b.w-476)/2)+25,Math.floor((b.h-265)/2)+3+i*10,ink,0,1,0);
      },false);
      let count=0;
      for(let p=0;p<expected.data.length;p++) if(expected.data[p]===c(ink)) {
        assert.equal(screen.data[p],expected.data[p],label+' '+scale+'% '+fontHeight+'px');
        count++;
      }
      assert.ok(count>0);
    }
  }
});
