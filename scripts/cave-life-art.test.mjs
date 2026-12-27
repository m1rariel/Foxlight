import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen } from '../game/art.js';
import { drawCaveLife } from '../game/cave-life-art.js';

const ids=['shade','eater','moth','watcher'];
const creature=(id,extra={})=>({id,x:24,y:24,dir:1,lit:false,mode:'approach',...extra});
function frame(caveLife,time=0,cam=0,top=0,w=48,h=48) {
  const b=new Screen(w,h); b.offsetY=-top;
  b.glow=()=>assert.fail('creatures must never emit light');
  drawCaveLife(b,{caveLife,t:time},cam);
  return b;
}
function bounds(b) {
  const xs=[],ys=[];
  for(let y=0;y<b.h;y++)for(let x=0;x<b.w;x++)if(b.data[y*b.w+x]) {xs.push(x);ys.push(y);}
  return {count:xs.length,width:Math.max(...xs)-Math.min(...xs)+1,height:Math.max(...ys)-Math.min(...ys)+1};
}

test('four original small creatures have distinct filled silhouettes and color palettes',()=>{
  const masks=new Set(),colors=new Set();
  for(const id of ids) {
    const b=frame([creature(id)]), {count,width,height}=bounds(b);
    assert.ok(count>=50 && count<=150,id+' opaque pixel count');
    assert.ok(width>=9 && width<=17,id+' width '+width);
    assert.ok(height>=8 && height<=15,id+' height '+height);
    masks.add([...b.data].map(p=>p?1:0).join(''));
    colors.add([...new Set(b.data)].filter(Boolean).sort().join(','));
  }
  assert.equal(masks.size,4);
  assert.equal(colors.size,4);
});

test('moving creatures animate while the illuminated still watcher remains pixel-identical',()=>{
  for(const id of ids) {
    const moving=creature(id,{mode:id==='watcher'?'move':'approach'});
    const images=[0,.18,.37].map(t=>[...frame([moving],t).data].join(','));
    assert.ok(new Set(images).size>1,id+' must animate');
  }
  const still=creature('watcher',{mode:'still',lit:true});
  const first=frame([still],0);
  for(const t of [.18,.37,10,1000]) assert.deepEqual(frame([still],t).data,first.data);
});

test('light retreat visibly changes the shade and the eater has a distinct dousing pose',()=>{
  assert.notDeepEqual(frame([creature('shade')]).data,frame([creature('shade',{lit:true,mode:'retreat'})]).data);
  assert.notDeepEqual(frame([creature('eater')],.18).data,frame([creature('eater',{mode:'extinguish'})],.18).data);
});

test('direction mirrors every creature around its world center without shifting its anchor',()=>{
  for(const id of ids) for(const time of [0,.18]) {
    const right=frame([creature(id)],time), left=frame([creature(id,{dir:-1})],time);
    for(let y=0;y<48;y++)for(let x=1;x<48;x++)
      assert.equal(left.data[y*48+x],right.data[y*48+48-x],`${id} ${time} pixel ${x},${y}`);
  }
});

test('negative world positions and vertical camera offset preserve overlapping pixels',()=>{
  const actors=ids.map((id,i)=>creature(id,{x:-30+i*20,y:-10+i*8,mode:'move'}));
  const large=frame(actors,.18,-64,-32,128,96);
  for(const [cam,top] of [[-43,-17],[-31,-5],[-9,1]]) {
    const crop=frame(actors,.18,cam,top,48,40);
    for(let y=0;y<crop.h;y++)for(let x=0;x<crop.w;x++)
      assert.equal(crop.data[y*crop.w+x],large.data[(y+top+32)*large.w+x+cam+64],`camera ${cam},${top}, pixel ${x},${y}`);
  }
});

test('culling retains partially visible creatures at every edge and skips distant actors',()=>{
  for(const id of ids) {
    for(const [x,y] of [[0,24],[47,24],[24,0],[24,47]])
      assert.ok(frame([creature(id,{x,y})]).data.some(Boolean),`${id} edge ${x},${y}`);
    for(const [x,y] of [[-100,24],[100,24],[24,-100],[24,100]])
      assert.ok(frame([creature(id,{x,y})]).data.every(p=>p===0));
  }
});

test('drawing neither mutates actors nor produces light; malformed or unknown entries are ignored',()=>{
  const actors=ids.map(id=>Object.freeze(creature(id,{mode:'move'})));
  Object.freeze(actors);
  const before=JSON.stringify(actors);
  frame(actors,.18);
  assert.equal(JSON.stringify(actors),before);
  for(const entries of [undefined,null,{},[null,{},creature('unknown'),creature('shade',{x:NaN}),creature('moth',{y:Infinity})]])
    assert.ok(frame(entries).data.every(p=>p===0));
});
