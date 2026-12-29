import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen, c } from '../game/art.js';
import { drawMiniBoss } from '../game/mini-boss-art.js';

const biomes=['valley','mushroom','desert','frost','jungle','crystal','depths','sky'];
const actor=(biome,extra={})=>({biome,x:48,y:92,phase:'idle',time:0,dir:1,hp:12,maxHp:12,...extra});
function frame(g,cam=0,top=0,w=96,h=112) {
  const b=new Screen(w,h);b.offsetY=-top;
  drawMiniBoss(b,g,cam);return b;
}
const bodyData=b=>[...b.data.slice(21*b.w,93*b.w)];

test('all eight mini-bosses have distinct original filled silhouettes and palettes at a common foot anchor',()=>{
  const silhouettes=new Set(),palettes=new Set();
  for(const biome of biomes) {
    const b=frame({miniBoss:actor(biome)}),data=bodyData(b),points=[];
    for(let y=21;y<93;y++)for(let x=0;x<b.w;x++)if(b.data[y*b.w+x])points.push([x,y]);
    assert.ok(points.length>560 && points.length<3300,biome+' pixel count '+points.length);
    const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
    assert.ok(Math.max(...xs)-Math.min(...xs)+1<=71,biome+' width');
    assert.ok(Math.max(...ys)-Math.min(...ys)+1<=72,biome+' height');
    assert.ok(Math.max(...ys)-Math.min(...ys)+1>=56,biome+' idle height');
    assert.ok(Math.max(...ys)<=92,biome+' feet');
    silhouettes.add(data.map(p=>p?1:0).join(''));
    palettes.add([...new Set(data)].filter(Boolean).sort().join(','));
  }
  assert.equal(silhouettes.size,8);assert.equal(palettes.size,8);
});

test('warning, attack and recovery poses differ from idle and each other for every biome',()=>{
  for(const biome of biomes) {
    const images=['idle','warning','attack','recover'].map(phase=>bodyData(frame({miniBoss:actor(biome,{phase})})).join(','));
    assert.equal(new Set(images).size,4,biome+' distinct combat poses');
  }
});

test('valley crouches, desert buries itself and sky folds its wings during warning',()=>{
  const extent=(biome,phase)=>{
    const b=frame({miniBoss:actor(biome,{phase})}),points=[];
    for(let y=21;y<93;y++)for(let x=0;x<96;x++)if(b.data[y*96+x])points.push([x,y]);
    return {top:Math.min(...points.map(p=>p[1])),width:Math.max(...points.map(p=>p[0]))-Math.min(...points.map(p=>p[0]))+1};
  };
  assert.ok(extent('valley','warning').top>extent('valley','idle').top);
  assert.ok(extent('desert','warning').top>extent('desert','idle').top);
  assert.ok(extent('sky','warning').width<extent('sky','idle').width);
});

test('body direction mirrors each pose exactly around the foot anchor',()=>{
  for(const biome of biomes)for(const phase of ['idle','warning','attack','recover']) {
    const right=frame({miniBoss:actor(biome,{phase,dir:1})}),left=frame({miniBoss:actor(biome,{phase,dir:-1})});
    for(let y=0;y<112;y++)for(let x=1;x<96;x++)
      assert.equal(left.data[y*96+x],right.data[y*96+96-x],`${biome} ${phase} pixel ${x},${y}`);
  }
});

test('eight summon markers carry different glyphs and are hidden after victory or during their active encounter',()=>{
  const glyphs=new Set();
  for(const biome of biomes) {
    const site={biome,x:48,y:56};
    const visible=frame({miniSites:[site],miniWins:new Set()});
    assert.ok(visible.data.some(Boolean));
    const glyphColors={valley:['e4b879','f6e2ac'],mushroom:['d9a9cc','a5e3d0'],desert:['efc88c','fff0b6'],frost:['c2dce2','edfff1'],jungle:['b6b376','e4d89c'],crystal:['c6c3e6','e7ffe8'],depths:['ec9563','ffe0a0'],sky:['c9d8da','fff0c6']}[biome].map(c);
    glyphs.add([...visible.data].map(p=>glyphColors.includes(p)?1:0).join(''));
    assert.ok(frame({miniSites:[site],miniWins:new Set([biome])}).data.every(p=>p===0));
    const boss=actor(biome);
    assert.deepEqual(frame({miniSites:[site],miniBoss:boss}).data,frame({miniBoss:boss}).data);
  }
  // Shared stone border is intentional; the bright glyph mask differs inside.
  const masks=new Set();
  for(const biome of biomes) {
    const b=frame({miniSites:[{biome,x:48,y:56}]}),colors=new Set();
    for(let y=36;y<49;y++)for(let x=42;x<55;x++)colors.add(b.data[y*96+x]);
    masks.add([...colors].sort().join(','));
  }
  assert.equal(glyphs.size,8);
  assert.equal(masks.size,8);
});

test('health bar represents remaining HP, clamps overflow and uses the default maximum of twelve',()=>{
  const full=frame({miniBoss:actor('valley')}),half=frame({miniBoss:actor('valley',{hp:6})});
  const light=c('e4b879');
  assert.equal([...full.data.slice(16*96+17,16*96+80)].filter(p=>p===light).length,63);
  assert.equal([...half.data.slice(16*96+17,16*96+80)].filter(p=>p===light).length,32);
  assert.deepEqual(frame({miniBoss:actor('valley',{hp:99})}).data,full.data);
  assert.deepEqual(frame({miniBoss:actor('valley',{maxHp:undefined})}).data,full.data);
  assert.ok(frame({miniBoss:actor('valley',{hp:0})}).data.every(p=>p===0));
});

test('world camera translation, negative coordinates and vertical offsets preserve every overlapping pixel',()=>{
  const g={miniBoss:actor('crystal',{x:-24,y:12,phase:'attack'}),miniSites:[{biome:'mushroom',x:10,y:14}]};
  const large=frame(g,-80,-48,160,120);
  for(const [cam,top]of [[-53,-29],[-31,-19],[-12,-7]]) {
    const crop=frame(g,cam,top,64,64);
    for(let y=0;y<64;y++)for(let x=0;x<64;x++)
      assert.equal(crop.data[y*64+x],large.data[(y+top+48)*160+x+cam+80],`camera ${cam},${top}, pixel ${x},${y}`);
  }
});

test('edge culling retains visible fragments; invalid entries and distant actors do not draw or mutate the model',()=>{
  for(const [x,y]of [[0,30],[95,30],[48,1],[48,170],[-35,92],[130,92]]) {
    assert.ok(frame({miniBoss:actor('sky',{x,y})}).data.some(Boolean));
  }
  for(const miniBoss of [actor('valley',{x:-100}),actor('sky',{y:200}),actor('unknown'),actor('frost',{x:NaN})])
    assert.ok(frame({miniBoss}).data.every(p=>p===0));
  const boss=Object.freeze(actor('jungle',{phase:'warning'})),site=Object.freeze({biome:'frost',x:10,y:30});
  const g=Object.freeze({miniBoss:boss,miniSites:Object.freeze([site]),miniWins:new Set()});
  const before=JSON.stringify(g);frame(g);assert.equal(JSON.stringify(g),before);
});
