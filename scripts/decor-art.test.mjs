import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen, surface } from '../game/art.js';
import { packItem } from '../game/item-art.js';
import { drawDecor, drawFinish } from '../game/decor-art.js';
import { gearItems } from '../game/gear.js';
import { compatibleDisplay } from '../game/display.js';

const sizes = {table:[32,16], shelf:[16,16], sign:[16,16], rack:[16,32],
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

for (const item of ['rack','mannequin']) {
  test(`${item} matches storage rules for all equipment, including previews without IDs`,()=>{
    const base={item,x:32,y:40},blank=render([base]);
    const ids=Object.keys(gearItems);
    assert.equal(ids.length,95);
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
    assert.equal(images.size,item==='rack'?3:95);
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
