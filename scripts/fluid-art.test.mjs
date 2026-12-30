import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen, c } from '../game/art.js';
import { drawFluid, drawPlumbing } from '../game/fluid-art.js';

const kinds=['lava','honey','poison','dew'];
function fluid(type,exposed=true,t=0,x=16,y=16,offset=0) {
  const b=new Screen(48,48);b.offsetY=offset;
  drawFluid(b,x,y,type,exposed,t);
  return b;
}
function plumbing(decor,cam=0,offset=0,clock=0) {
  const b=new Screen(96,80);b.offsetY=offset;
  drawPlumbing(b,{decor,clock},cam);
  return b;
}
const pixel=(b,x,y)=>b.data[y*b.w+x];

test('four fluids use distinct opaque pixel palettes entirely within one cell',()=>{
  const images=new Set();
  for(const type of kinds) {
    const b=fluid(type),colors=new Set();
    let filled=0;
    for(let y=0;y<b.h;y++)for(let x=0;x<b.w;x++) {
      const color=pixel(b,x,y);
      if(x>=16&&x<32&&y>=16&&y<32) {
        assert.equal(color>>>24,255);
        colors.add(color);filled++;
      } else assert.equal(color,0);
    }
    assert.equal(filled,256);
    assert.ok(colors.size>=4&&colors.size<=7,type);
    images.add([...b.data].join(','));
  }
  assert.equal(images.size,4);
});

test('surface ripples move slowly in a four-phase loop and leave deeper cells static',()=>{
  for(const type of kinds) {
    const a=fluid(type,true,0),b=fluid(type,true,.4);
    assert.notDeepEqual(a.data,b.data,type);
    let changed=0;
    for(let i=0;i<a.data.length;i++)if(a.data[i]!==b.data[i]) {
      assert.ok(Math.floor(i/a.w)>=16&&Math.floor(i/a.w)<18);
      changed++;
    }
    assert.ok(changed>0&&changed<=20,'only a narrow liquid lip moves');
    assert.deepEqual(fluid(type,true,.1).data,a.data);
    assert.deepEqual(fluid(type,true,4/3).data,a.data);
    assert.deepEqual(fluid(type,false,0).data,fluid(type,false,100).data);
    assert.notDeepEqual(a.data,fluid(type,false,0).data);
    assert.deepEqual(fluid(type,true,NaN).data,a.data);
  }
});

test('fluid clipping and vertical offset match a translated cell; unknown liquids paint nothing',()=>{
  for(const type of kinds) {
    const reference=fluid(type);
    for(const [x,y,offset] of [[-5,3,-7],[40,40,0],[10,28,-12]]) {
      const b=fluid(type,true,0,x,y,offset);
      for(let py=0;py<48;py++)for(let px=0;px<48;px++) {
        const dx=px-x,dy=py-y-offset;
        assert.equal(pixel(b,px,py),dx>=0&&dx<16&&dy>=0&&dy<16?pixel(reference,dx+16,dy+16):0);
      }
    }
  }
  for(const id of [undefined,null,'water','unknown','toString'])assert.ok(fluid(id).data.every(pixel=>pixel===0));
});

test('pipe arms reflect exactly the four neighboring plumbing cells',()=>{
  const middle={item:'pipe',x:32,y:32};
  const neighbors=[[0,-16],[16,0],[0,16],[-16,0]];
  const ends=[[40,32],[47,40],[40,47],[32,40]];
  for(let mask=0;mask<16;mask++) {
    const decor=[middle,...neighbors.flatMap(([dx,dy],i)=>mask&(1<<i)?[{item:i%2?'pump':'tank',x:32+dx,y:32+dy}]:[])];
    const b=plumbing(decor);
    ends.forEach(([x,y],i)=>assert.equal(!!pixel(b,x,y),!!(mask&(1<<i)),`mask ${mask}, direction ${i}`));
    assert.ok(pixel(b,40,40));
  }
  const invalid=plumbing([middle,{item:'shelf',x:48,y:32},{item:'pipe',x:32,y:0}]);
  assert.equal(pixel(invalid,47,40),0,'decorative furniture does not connect');
  assert.equal(pixel(invalid,40,32),0,'a cell two steps away does not connect');
});

test('tank shows zero through eight units with five distinct liquid colors and a fixed glass frame',()=>{
  const base={item:'tank',x:32,y:32},images=new Set();
  const blank=plumbing([base]);
  for(const liquid of [...kinds,'water']) {
    let previous=0;
    for(let amount=0;amount<=8;amount++) {
      const b=plumbing([{...base,liquid,amount}]);
      const height=Math.floor(12*amount/8);
      let changed=0;
      for(let y=0;y<80;y++)for(let x=0;x<96;x++)if(pixel(b,x,y)!==pixel(blank,x,y)) {
        assert.ok(x>=34&&x<46&&y>=46-height&&y<46);
        changed++;
      }
      if(amount===0)assert.equal(changed,0);
      else {
        assert.ok(changed>previous);
        assert.notEqual(pixel(b,40,45),pixel(blank,40,45));
      }
      previous=changed;
      if(amount===8)images.add([...b.data].join(','));
    }
  }
  assert.equal(images.size,5);
  for(const amount of [-5,NaN])assert.deepEqual(plumbing([{...base,liquid:'lava',amount}]).data,blank.data);
  assert.deepEqual(plumbing([{...base,liquid:'lava',amount:99}]).data,plumbing([{...base,liquid:'lava',amount:8}]).data);
  assert.deepEqual(plumbing([{...base,liquid:'unknown',amount:8}]).data,blank.data);
});

test('pump status indicator and arrow independently show off/on and left/right flow',()=>{
  const base={item:'pump',x:32,y:32},images=new Set();
  for(const enabled of [false,true])for(const reverse of [false,true]) {
    const b=plumbing([{...base,enabled,reverse}]);
    assert.equal(pixel(b,37,36),c(enabled?'9edb8a':'af6466'));
    assert.equal(pixel(b,reverse?39:41,38),c('d5ac67'));
    assert.notEqual(pixel(b,reverse?41:39,38),c('d5ac67'));
    assert.ok(pixel(b,32,40)&&pixel(b,47,40),'horizontal ports stay visible');
    images.add([...b.data].join(','));
  }
  assert.equal(images.size,4);
  assert.deepEqual(plumbing([base]).data,plumbing([{...base,enabled:false,reverse:false}]).data);
});

test('plumbing follows both camera axes, retains offscreen connections, and never changes saved data',()=>{
  const decor=[{item:'tank',x:-16,y:32,liquid:'dew',amount:5},{item:'pipe',x:0,y:32},
    {item:'pump',x:16,y:32,enabled:true,reverse:true},{item:'pipe',x:32,y:32}];
  const before=structuredClone(decor),large=new Screen(160,128);
  large.offsetY=32;drawPlumbing(large,{decor,clock:.4},-32);
  for(const [cam,offset] of [[-16,0],[0,-36],[21,19],[38,-24]]) {
    const b=plumbing(decor,cam,offset,.4);
    for(let y=0;y<b.h;y++)for(let x=0;x<b.w;x++) {
      const rx=x+cam+32,ry=y-offset+32;
      assert.equal(pixel(b,x,y),rx>=0&&ry>=0&&rx<large.w&&ry<large.h?pixel(large,rx,ry):0);
    }
  }
  assert.deepEqual(decor,before);
  assert.deepEqual(plumbing(JSON.parse(JSON.stringify(decor))).data,plumbing(decor).data);
});

test('missing plumbing or malformed entries do not draw',()=>{
  const b=new Screen(32,32);
  for(const g of [{},{decor:[]},{decor:[null,{item:'unknown',x:0,y:0},{item:'pipe',x:NaN,y:0},{item:'tank',x:0,y:Infinity}]}])
    drawPlumbing(b,g,0);
  assert.ok(b.data.every(pixel=>pixel===0));
});

test('only transfer progress drives the pump piston, leaving its lamp and arrow intact', () => {
  const pump = {item:'pump',x:16,y:16,enabled:true};
  const idle = plumbing([pump]);
  assert.deepEqual(plumbing([pump],0,0,5).data,idle.data);
  assert.deepEqual(plumbing([{...pump,enabled:false,elapsed:.5}]).data,plumbing([{...pump,enabled:false}]).data);
  const moving = plumbing([{...pump,elapsed:.5}]);
  assert.notDeepEqual(moving.data,idle.data);
  for (let i = 0; i < idle.data.length; i++) if (moving.data[i] !== idle.data[i]) {
    const x = i % idle.w - 16, y = Math.floor(i / idle.w) - 16;
    assert.ok(x >= 8 && x <= 11 && y >= 3 && y <= 4);
  }
  assert.deepEqual(plumbing([{...pump,elapsed:.99}]).data,idle.data);
});

test('vertical pipes stop at a pump with horizontal ports only', () => {
  const b = plumbing([{item:'pump',x:32,y:32},{item:'pipe',x:32,y:16},{item:'pipe',x:32,y:48}]);
  assert.equal(pixel(b,40,31),0);
  assert.equal(pixel(b,40,48),0);
});

test('#540 · a pipe just inside each viewport edge keeps its offscreen neighbour',()=>{
  for(const [x,y,dx,dy] of [[0,32,-1,0],[80,32,1,0],[32,0,0,-1],[32,64,0,1]]){
    const pipe={item:'pipe',x,y}, other={item:'pipe',x:x+16*dx,y:y+16*dy};
    const connected=plumbing([pipe,other]),alone=plumbing([pipe]);
    assert.notDeepEqual(connected.data,alone.data);
    other.x+=16*dx;other.y+=16*dy;
    assert.deepEqual(plumbing([pipe,other]).data,alone.data);
    other.x-=16*dx;other.y-=16*dy;
    assert.deepEqual(plumbing([other,pipe]).data,connected.data);
  }
});
