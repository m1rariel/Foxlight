import test from 'node:test';
import assert from 'node:assert/strict';
import { renderer } from '../game/render.js';
import { createGame, promptFor } from '../game/world.js';
import { Screen, surface } from '../game/art.js';
import { packItem } from '../game/item-art.js';
import { drawDecor, drawFinish } from '../game/decor-art.js';
import { huntGear } from '../game/hunt-gear.js';
import { regalia } from '../game/regalia.js';
import { treasureGear } from '../game/treasure-table.js';
import { anglerGear } from '../game/angler-table.js';
import { gearItems } from '../game/gear.js';
import { compatibleDisplay } from '../game/display.js';

const sizes = {table:[32,22], shelf:[16,16], sign:[16,16], rack:[16,32],
  mannequin:[16,32], bed:[32,16], teleporter:[16,16]};
function render(decor, cam = 0, offset = 0) {
  const b = new Screen(96, 80);
  b.offsetY = offset;
  drawDecor(b, {decor}, cam);
  return b;
}

test('all seven furnishings have distinct original pixel silhouettes within their declared footprints', () => {
  const images = new Set();
  for (const [item, [w,h]] of Object.entries(sizes)) {
    const b = render([{item, x:32, y:40}]);
    let painted = 0;
    const colors = new Set();
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
      const color = b.data[y * b.w + x];
      if (!color) continue;
      assert.ok(x >= 32 && x < 32 + w && y >= 56 - h && y < 56, `${item} at ${x},${y}`);
      assert.equal(color >>> 24, 255);
      painted++;
      colors.add(color);
    }
    assert.ok(painted > 45 && painted < w * h, item);
    if (item==='table') {
      assert.ok(painted >= 450);
      for (const y of [56-h,55]) for (const x of [36,58])
        assert.ok(b.data[y*b.w+x], 'both halves of the high tabletop and both feet stay visible');
    }
    assert.ok(colors.size >= 4, item);
    images.add([...b.data].join(','));
    assert.ok(b.data.some((color, i) => color && i % b.w >= 32 + (w === 32 ? 16 : 0)), 'rightward footprint');
    if (h === 32) assert.ok(b.data.some((color, i) => color && Math.floor(i / b.w) < 40), 'upper cell is painted');
  }
  assert.equal(images.size, 7);
});

test('the sign inscription changes with text without painting beyond the sign', () => {
  const base = {item:'sign', x:32, y:40};
  const blank = render([base]), a = render([{...base,text:'ЛИС'}]), b = render([{...base,text:'ДОМ'}]);
  assert.notDeepEqual(a.data, blank.data);
  assert.notDeepEqual(a.data, b.data);
  assert.deepEqual(render([{...base,text:'ЛИС'.repeat(1000)}]).data, a.data);
  for (let i = 0; i < a.data.length; i++) if (a.data[i] !== blank.data[i]) {
    const x = i % a.w, y = Math.floor(i / a.w);
    assert.ok(x >= 34 && x < 46 && y >= 42 && y < 49);
  }
});

test('each ancient weapon icon fits the display tile and follows mannequin and rack rules', () => {
  const mannequin = {item:'mannequin',x:32,y:40}, rack = {...mannequin,item:'rack'};
  const icons = new Set();
  for (const item of ['yesterdayLight','dawnThread','hollowStar']) {
    const display = {item,count:1,instanceId:'test-'+item,rarity:6};
    const art = surface(48,64,b=>packItem(b,23,31,item));
    const expected = render([mannequin]);
    let pixels = 0;
    for (let y=0;y<art.h;y++) for (let x=0;x<art.w;x++) {
      if (!art.data[y*art.w+x]) continue;
      assert.ok(x>=16 && x<32 && y>=16 && y<48, `${item} clipped at ${x-16},${y-16}`);
      pixels++;
    }
    assert.ok(pixels>0,item);
    icons.add(art.data.join(','));
    expected.blit(art,16,8);
    assert.equal(compatibleDisplay(mannequin.item,display),true,item);
    assert.deepEqual(render([{...mannequin,display}]).data,expected.data,item);
    assert.equal(compatibleDisplay(rack.item,display),false,item);
    assert.deepEqual(render([{...rack,display}]).data,render([rack]).data,item);
  }
  assert.equal(icons.size,3);
});

for (const item of ['rack','mannequin']) {
  test(`${item} matches storage rules for all equipment, including previews without IDs`,()=>{
    const base={item,x:32,y:40},blank=render([base]);
    const ids=Object.keys(gearItems);
    assert.equal(ids.filter(id => !Object.hasOwn(huntGear,id) && !Object.hasOwn(regalia,id) &&
      !Object.hasOwn(treasureGear,id) && !Object.hasOwn(anglerGear,id)).length,98);
    assert.equal(Object.keys(anglerGear).length,8);
    for (const id of Object.keys(anglerGear)) assert.ok(ids.includes(id),id);
    assert.equal(Object.keys(treasureGear).length,25);
    for (const id of Object.keys(treasureGear)) assert.ok(ids.includes(id),id);
    assert.equal(Object.keys(regalia).length,32);
    for (const id of Object.keys(regalia)) assert.ok(ids.includes(id),id);
    for (const id of Object.keys(huntGear)) assert.ok(ids.includes(id),id);
    const images=new Set();
    for(const id of ids) {
      const stack={item:id,count:1,instanceId:'test-'+id};
      const supported=item==='mannequin'||['sword','pickaxe','axe'].includes(id);
      assert.equal(compatibleDisplay(item,stack),supported);
      const expected=render([base]);
      if(supported) expected.blit(surface(16,32,b=>packItem(b,7,15,id)),32,24);
      for(const display of [stack,{item:id,count:1}]) {
        const actual=render([{...base,display}]);
        assert.deepEqual(actual.data,expected.data,id);
        if(supported) assert.notDeepEqual(actual.data,blank.data,id);
      }
      if(supported) images.add(expected.data.join(','));
    }
    assert.equal(images.size,item==='rack'?3:ids.length);
  });
  test(`${item} exhibits each supported tool using the existing packItem art, without changing the stack`, () => {
    const base = {item,x:32,y:40};
    const images = new Set();
    for (const tool of ['sword','axe','pickaxe']) {
      const entry = {...base,display:{item:tool,count:1}}, before = structuredClone(entry);
      const actual = render([entry]), expected = render([base]);
      const icon = surface(16,32,b => packItem(b,7,15,tool));
      expected.blit(icon,32,24);
      assert.deepEqual(actual.data, expected.data);
      assert.notDeepEqual(actual.data, render([base]).data);
      assert.deepEqual(entry,before);
      assert.deepEqual(render(JSON.parse(JSON.stringify([entry]))).data,actual.data);
      images.add([...actual.data].join(','));
    }
    assert.equal(images.size,3);
    for (const display of [undefined,{item:'wood',count:1},{item:'sword',count:0}])
      assert.deepEqual(render([{...base,display}]).data,render([base]).data);
  });
}

test('camera offsets translate decorations and clip at every screen edge without changing world data', () => {
  const decor = Object.keys(sizes).map((item,i) => ({item,x:-16+i*40,y:32,text:'ДА',display:{item:'sword',count:1}}));
  const before = structuredClone(decor);
  const large = new Screen(400,128);
  large.offsetY = 32;
  drawDecor(large,{decor},-32);
  for (const [cam,offset] of [[-24,0],[17,-32],[72,-8],[117,25],[220,-40]]) {
    const b = render(decor,cam,offset);
    for (let y=0;y<b.h;y++) for(let x=0;x<b.w;x++) {
      const rx=x+cam+32,ry=y-offset+32;
      assert.equal(b.data[y*b.w+x],large.data[ry*large.w+rx] ?? 0,`${cam}/${offset}: ${x},${y}`);
    }
  }
  assert.deepEqual(decor,before);
  assert.deepEqual(render(JSON.parse(JSON.stringify(decor))).data,render(decor).data);
});

test('missing collections, unknown furnishings and invalid coordinates draw nothing', () => {
  const b = new Screen(32,32);
  for (const g of [{},{decor:[]},{decor:[null,{item:'unknown',x:0,y:0},{item:'toString',x:0,y:0},
    {item:'sign',x:Infinity,y:0},{item:'sign',x:0,y:NaN}]}]) drawDecor(b,g,0);
  assert.ok(b.data.every(pixel=>pixel===0));
});

function finished(finish, base='524553', x=24, y=24, offset=0) {
  const b = new Screen(64,64);
  b.r(0,0,b.w,b.h,base);
  // Existing surface details must survive tinting beneath either pattern.
  b.r(25,25,2,2,'b09a84');
  b.offsetY=offset;
  drawFinish(b,x,y,finish);
  return b;
}
test('all six finishes tint only the requested cell and retain the underlying surface', () => {
  const images = new Set();
  for(const color of ['teal','red','gold']) for(const texture of ['brick','boards']) {
    const finish={color,texture}, b=finished(finish), blank=finished(null), other=finished(finish,'7a6559');
    const before=structuredClone(finish);
    let changed=0;
    for(let y=0;y<b.h;y++) for(let x=0;x<b.w;x++) {
      const i=y*b.w+x;
      if(x>=24&&x<40&&y>=24&&y<40) {
        assert.notEqual(b.data[i],blank.data[i]);
        changed++;
      } else assert.equal(b.data[i],blank.data[i]);
    }
    assert.equal(changed,256);
    assert.notEqual(b.data[30*b.w+30],other.data[30*other.w+30], 'tint preserves original color');
    const flat=new Screen(64,64);
    flat.r(0,0,64,64,'524553');
    drawFinish(flat,24,24,finish);
    assert.notEqual(b.data[25*b.w+25],flat.data[25*flat.w+25], 'existing local detail remains visible');
    assert.deepEqual(finish,before);
    images.add([...b.data].join(','));
  }
  assert.equal(images.size,6);
});

test('finishes respect vertical camera offsets and clip without touching adjacent cells', () => {
  const finish={color:'teal',texture:'brick'};
  const a=finished(finish,'524553',24,24,-5),b=finished(finish,'524553',24,19);
  assert.deepEqual(a.data,b.data);
  const clipped=finished(finish,'524553',-8,-8),blank=finished(null);
  for(let y=0;y<64;y++)for(let x=0;x<64;x++)
    if(x>=8||y>=8)assert.equal(clipped.data[y*64+x],blank.data[y*64+x]);
});

test('invalid finish choices leave a surface unchanged', () => {
  for(const finish of [undefined,null,{}, {color:'blue',texture:'boards'}, {color:'red',texture:'unknown'},
    {color:'toString',texture:'brick'}])
    assert.deepEqual(finished(finish).data,finished(null).data);
});

test('teleporter glint loops on the inlay without painting the opening or moving the base', () => {
  const frame = t => {
    const b = new Screen(16,16);
    drawDecor(b,{decor:[{item:'teleporter',x:0,y:0}],t},0);
    return b.data;
  };
  const base = frame(0);
  assert.deepEqual(frame(2),base);
  assert.notDeepEqual(frame(.5),frame(1.5));
  for (let i=1; i<24; i++) {
    const data = frame(i/12);
    for (let p=0; p<256; p++) assert.equal(!!data[p],!!base[p]);
    assert.deepEqual(data.slice(15*16), base.slice(15*16));
  }
});

test('#541 · editing one sign, clearing it and reusing an old inscription never leaves stale ink',()=>{
  const entry={item:'sign',x:32,y:40,text:'ЛИС'};
  const initial=render([entry]);
  entry.text='ДОМ';
  assert.notDeepEqual(render([entry]).data,initial.data);
  entry.text='';
  assert.deepEqual(render([entry]).data,render([{...entry,text:undefined}]).data);
  const alphabet='АБВГДЕЖЗИКЛМНОПР';
  for(const a of alphabet)for(const b of alphabet){
    entry.text=a+b;
    render([entry]);
  }
  entry.text='  ЛИС  ';
  assert.deepEqual(render([entry]).data,initial.data);
});

test('#543 · distant furniture skips sprite lookup, but visible last rows and columns still draw',()=>{
  let lookups=0;
  const entry={x:-32,y:16,get item(){lookups++;return 'table';}};
  render([entry]);
  assert.equal(lookups,0);
  entry.x++;
  assert.ok(render([entry]).data.some(Boolean));
  const rack={item:'rack',x:32,y:94};
  // Its first row is transparent, the second has two solid supports.
  assert.ok(render([rack]).data.some(Boolean));
  assert.ok(!render([{...rack,y:96}]).data.some(Boolean));
});

test('#544 · sign, pump and tank captions follow the hovered cell up to its last pixel',()=>{
  const draw=renderer(),g=createGame(),state={mode:'play',px:-1,py:-1};
  draw(g,state);
  const x=128+state.cam,y=128-state.viewTop;
  const label=(px,py)=>draw(g,{mode:'play',px,py}).data.slice(110*512,124*512);
  for(const entry of [{item:'tank',amount:3,liquid:'water'},{item:'sign',text:'Дом'},{item:'pump'}]){
    g.decor=[{x,y,...entry}];
    const off=label(-1,-1),on=label(128,128);
    assert.notDeepEqual(on,off);
    assert.deepEqual(label(143,143),on);
    for(const [u,v] of [[127,128],[128,127],[144,143],[143,144]])assert.deepEqual(label(u,v),off);
  }
  g.decor=[{item:'sign',x,y,text:''}];
  assert.deepEqual(label(128,128),label(-1,-1));
});

test('#545 · nearby actions avoid hovered names and controls without shifting for distant furniture',()=>{
  const draw=renderer();
  for(const spec of [undefined,{size:'small',generatorVersion:9,seed:42}]){
    const g=createGame(undefined,'fox',spec);
    g.h.x=304;g.h.y=g.map.ground(304);
    assert.equal(promptFor(g).label,'Согреться');
    for(const scale of [80,90,100]){
      const app={mode:'play',scale,px:-1,py:-1};
      draw(g,app);
      const x=304,y=g.h.y-48,top=y+app.viewTop-15;
      app.px=x+8-app.cam;app.py=y+8+app.viewTop;
      const frame=()=>draw(g,{...app}).data.slice();
      for(const item of ['sign','pump','tank','chest']){
        g.decor=item==='chest'?[]:[{x,y,item,text:'Мой дом'}];
        g.chests=item==='chest'?[{x:x+8,y:y+16,name:'Домашний склад',slots:[]}]:[];
        g.h.grounded=false;
        const label=frame();
        g.h.grounded=true;
        const both=frame();
        const strip=pixels=>pixels.slice((top-2)*512,(top+10)*512);
        assert.deepEqual(strip(both),strip(label));
        const action=pixels=>pixels.slice((top-28)*512,(top-3)*512);
        assert.notDeepEqual(action(both),action(label));
      }
      g.chests=[];
      g.decor=[{x:x+176,y,item:'sign',text:'Дом'}];
      const center=()=>frame().filter((_,i)=>Math.abs(i%512-(x-app.cam))<50);
      app.px=-1;
      const base=center();
      app.px=x+184-app.cam;
      assert.deepEqual(center(),base);
    }
  }
});
