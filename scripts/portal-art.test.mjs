import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen, c } from '../game/art.js';
import { drawGreenPortal, drawStoneCave } from '../game/portal-art.js';

const dark=c('111827');
function portal(x=80,y=100,t=0,offset=0,w=160,h=128) {
  const b=new Screen(w,h);b.data.fill(dark);b.offsetY=offset;
  drawGreenPortal(b,x,y,t);return b;
}
function cave(t=0,claimed=false,w=512,h=288) {
  const b=new Screen(w,h);drawStoneCave(b,t,claimed);return b;
}
const pixel=(b,x,y)=>b.data[y*b.w+x];

test('#498 · resizing the cave never registers a permanent native layer',t=>{
  const upload=globalThis.nativeUpload;
  t.after(()=>{if(upload===undefined)delete globalThis.nativeUpload;else globalThis.nativeUpload=upload;});
  globalThis.nativeUpload=()=>assert.fail('resizable cave uploaded as a permanent layer');
  const first=cave(.5);
  for(const [w,h] of [[513,288],[512,409],[710,288],[512,288]]) {
    const b=cave(.5,false,w,h);
    assert.ok(b.data.every(p=>(p>>>24)===255));
    if(w===512 && h===288)assert.deepEqual(b.data,first.data);
  }
});

test('green portal has a stone arch, visible green core and animated interior at its floor anchor',()=>{
  const a=portal(),b=portal(80,100,.65);
  assert.equal(pixel(a,80,50),c('292a3c'));
  assert.equal(pixel(a,80,53),c('c7efbd'));
  assert.equal(pixel(a,80,100),pixel(portal(80,100,0),80,100));
  assert.ok((pixel(a,80,75)>>>8&255)>(pixel(a,80,75)&255),'the oval reads green');
  assert.ok(pixel(a,62,96)!==dark&&pixel(a,98,96)!==dark,'both stone feet touch the floor');
  assert.notDeepEqual(a.data,b.data,'portal reflections move');
  assert.deepEqual(portal(80,100,NaN).data,a.data);
  assert.equal(pixel(a,8,8),dark,'glow remains local');
});

test('portal respects vertical offsets and clips under translation on both axes',()=>{
  const large=portal(128,128,.4,0,256,256);
  for(const [x,y,offset] of [[10,40,-18],[90,60,7],[-5,15,0],[150,130,-30]]) {
    const b=portal(x,y,.4,offset);
    for(let py=0;py<b.h;py++)for(let px=0;px<b.w;px++) {
      const rx=px-x+128,ry=py-y-offset+128;
      assert.equal(pixel(b,px,py),rx>=0&&ry>=0&&rx<256&&ry<256?pixel(large,rx,ry):dark);
    }
  }
});

test('stone cave fills the screen and leaves a level play floor, left exit and right chest at their specified anchors',()=>{
  for(const [w,h] of [[512,288],[640,360]]) {
    const b=cave(0,false,w,h),center=Math.floor(w/2),floor=Math.floor(h/2)+64;
    assert.ok(b.data.every(color=>color>>>24===255));
    assert.ok(new Set(b.data).size>25,'stone relief has multiple stepped palettes');
    for(let x=center-100;x<center+100;x++)assert.equal(pixel(b,x,floor),c('a39a91'));
    assert.equal(pixel(b,center-176,floor-47),c('c7efbd'),'exit portal keystone');
    assert.equal(pixel(b,center+168,floor-12),c('603b38'),'closed chest lock');
    assert.ok(pixel(b,center,floor-20)!==pixel(b,center,floor+20),'walkway remains above solid stone');
    assert.notEqual(pixel(b,center-232,20),pixel(b,center,20),'sidewalls enclose the reserved play width');
  }
});

test('claimed chest opens its lid, keeping the rest of the cave identical',()=>{
  const closed=cave(),open=cave(0,true),x=424,y=208;
  assert.notDeepEqual(closed.data,open.data);
  let changed=0;
  for(let py=0;py<closed.h;py++)for(let px=0;px<closed.w;px++)
    if(pixel(closed,px,py)!==pixel(open,px,py)) {
      assert.ok(px>=x-14&&px<=x+14&&py>=y-29&&py<y,`${px},${py}`);
      changed++;
    }
  assert.ok(changed>100);
  assert.equal(pixel(open,x,y-14),c('211f30'),'empty chest interior');
  assert.notEqual(pixel(open,x,y-25),pixel(closed,x,y-25),'raised lid');
});

test('cave stays deterministic across cache reuse and dimension changes; only its portal moves',()=>{
  const a=cave(),before=a.data.slice();
  cave(0,false,640,360);
  assert.deepEqual(cave().data,before);
  const b=cave(.75);
  let changed=0;
  for(let y=0;y<a.h;y++)for(let x=0;x<a.w;x++)if(pixel(a,x,y)!==pixel(b,x,y)) {
    assert.ok(x>=30&&x<=130&&y>=133&&y<=233,'only the portal and local glow animate');
    changed++;
  }
  assert.ok(changed>0);
  assert.deepEqual(a.data,before,'rendering another frame does not change an earlier frame');
});
