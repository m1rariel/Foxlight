import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import {Screen} from '../game/art.js';
import {drawCreature,moveOffset} from '../game/creature-art.js';
import {drawEliteCreature} from '../game/elite-art.js';
import {attackLayer} from '../game/scorpion-tail.js';
import {drawVenom} from '../game/desert-venom.js';
import {mobPose} from '../game/mob-ai.js';

const root=new URL('../assets/foxlight/creatures/',import.meta.url);
const atlas=JSON.parse(readFileSync(new URL('atlas.json',root)));
// Decode shipped PNGs rather than invoking the production sprite generator.
function sheet(file) {
  const png=readFileSync(new URL(file,root)), parts=[];
  assert.equal(png.readUInt32BE(16),atlas.width*atlas.count);
  assert.equal(png.readUInt32BE(20),atlas.height*6);
  assert.equal(png[24],8);
  assert.equal(png[25],6);
  for(let p=8;p<png.length;) {
    const n=png.readUInt32BE(p),kind=png.toString('ascii',p+4,p+8);
    if(kind==='IDAT') parts.push(png.subarray(p+8,p+8+n));
    p+=12+n;
  }
  const raw=inflateSync(Buffer.concat(parts)), stride=atlas.width*atlas.count*4+1;
  assert.equal(raw.length,stride*atlas.height*6);
  for(let y=0;y<atlas.height*6;y++) assert.equal(raw[y*stride],0,'unfiltered atlas rows');
  return (row,index)=>{
    const out=new Screen(atlas.width,atlas.height);
    for(let y=0;y<atlas.height;y++) out.bytes.set(raw.subarray((row*atlas.height+y)*stride+1+index*atlas.width*4,(row*atlas.height+y)*stride+1+(index+1)*atlas.width*4),y*atlas.width*4);
    return out;
  };
}
const sheets=new Map(atlas.creatures.map(a=>[a.id,sheet(a.file)]));
const clipFor=(a,state)=>({...atlas.clips[state],...a.overrides[state]});
function expectedFrame(a,state,index,dir=1,physical=false,x=100,y=100,offsetY=0,w=220,h=200) {
  const out=new Screen(w,h),src=sheets.get(a.id)(atlas.clips[state].row,index);
  const height=state==='move'?a.moveHeight:state==='attack'?a.attackHeight:0;
  const lift=physical?Math.round(height*Math.max(0,1-((index-5)/4)**2)):0;
  for(let v=0;v<atlas.height;v++) for(let u=0;u<atlas.width;u++) {
    const value=src.data[u+v*atlas.width];
    if(!value) continue;
    const xx=x-atlas.anchor[0]+(dir===1?u:atlas.width-1-u),yy=y+v-atlas.anchor[1]+lift+offsetY;
    if(xx>=0&&xx<w&&yy>=0&&yy<h) out.data[xx+yy*w]=value;
  }
  return out;
}
function compare(a,state,index,dir=1,physical=false,options={}) {
  const {x=100,y=100,offsetY=0,w=220,h=200}=options;
  const b=new Screen(w,h); b.offsetY=offsetY;
  const clip=clipFor(a,state), seconds=(index+.125)/clip.fps;
  const result=drawCreature(b,a.id,state,seconds,x,y,dir,physical);
  const label=`${a.id} ${state} ${index} dir=${dir} physical=${physical}`;
  assert.equal(result.index,index,label);
  assert.equal(result.contact,state==='attack'&&index===clip.contact,label+' contact');
  assert.deepEqual(b.data,expectedFrame(a,state,index,dir,physical,x,y,offsetY,w,h).data,label);
}

test('48 creatures × 6 states × 12 frames match every PNG pixel in both directions',()=>{
  assert.equal(atlas.creatures.length,48);
  for(const a of atlas.creatures) for(const state of Object.keys(atlas.clips)) for(let i=0;i<atlas.count;i++) {
    compare(a,state,i,1);
    compare(a,state,i,-1);
  }
});

test('transparent padding preserves the scene; offset and viewport clipping remain correct',()=>{
  for(const a of atlas.creatures) {
    const b=new Screen(220,200); b.data.fill(0xff987654);
    drawCreature(b,a.id,'idle',0,100,100);
    const expected=expectedFrame(a,'idle',0);
    for(let i=0;i<b.data.length;i++) assert.equal(b.data[i],expected.data[i]||0xff987654,a.id+' transparent compositing');
    for(const dir of [-1,1]) for(const state of ['attack','death']) {
      compare(a,state,3,dir,false,{x:2,y:4,offsetY:3,w:60,h:40});
      compare(a,state,11,dir,false,{x:58,y:38,offsetY:-4,w:60,h:40});
    }
  }
});

test('clip timing loops or clamps, and contact follows individual overrides',()=>{
  for(const a of atlas.creatures) for(const state of Object.keys(atlas.clips)) {
    const clip=clipFor(a,state);
    for(const tick of [0,1,11,12,13,35,120]) {
      const b=new Screen(220,200),index=clip.loop?tick%12:Math.min(tick,11);
      const result=drawCreature(b,a.id,state,(tick+.01)/clip.fps,100,100);
      assert.equal(result.index,index,`${a.id} ${state} tick ${tick}`);
      assert.equal(result.contact,state==='attack'&&index===clip.contact);
      assert.deepEqual(b.data,expectedFrame(a,state,index).data);
    }
  }
  const mimic=atlas.creatures.find(a=>a.id==='mimic');
  assert.equal(12/clipFor(mimic,'move').fps,.4);
  assert.equal(12/clipFor(mimic,'tell').fps+12/clipFor(mimic,'attack').fps,.6);
  assert.ok(Math.abs(12/clipFor(mimic,'tell').fps+clipFor(mimic,'attack').contact/clipFor(mimic,'attack').fps-.45)<1e-12);
  for(const [seconds,contact] of [[.149,false],[.15,true],[.174,true],[.175,false]])
    assert.equal(drawCreature(new Screen(), 'mimic','attack',seconds,100,100).contact,contact);
});

test('jump compensation removes exactly one embedded arc; airborne bounds and landing',()=>{
  assert.equal(atlas.creatures.filter(a=>a.attackHeight>0).length,5);
  assert.equal(atlas.creatures.filter(a=>a.motion==='fly').length,17);
  for(const a of atlas.creatures) for(const state of ['move','attack']) {
    const clearance=[];
    for(let i=0;i<12;i++) {
      for(const dir of [-1,1]) compare(a,state,i,dir,true);
      const src=sheets.get(a.id)(atlas.clips[state].row,i);
      const bottom=Math.floor(src.data.findLastIndex(Boolean)/atlas.width);
      assert.ok(bottom<=atlas.anchor[1],a.id+' below support');
      clearance.push(atlas.anchor[1]-bottom);
    }
    const height=state==='move'?a.moveHeight:a.attackHeight;
    if(height) {
      assert.ok(clearance[0]<=2&&clearance[11]<=2,a.id+' grounded endpoints');
      assert.ok(clearance[5]>=height-1,a.id+' apex');
      if(state==='attack') assert.equal(clipFor(a,state).contact,6);
    }
    if(a.motion==='fly'&&state==='move') {
      assert.ok(Math.min(...clearance)>=4,a.id+' flight clearance');
      assert.ok(Math.max(...clearance)-Math.min(...clearance)>=3,a.id+' flight motion');
    }
  }
});

test('ground stride advances continuously in either direction, including cycle boundaries',()=>{
  for(const a of atlas.creatures) for(let tick=0;tick<=48;tick++) for(const dir of [-1,1]) {
    const seconds=(tick+.01)/clipFor(a,'move').fps;
    const expected=a.motion==='ground'?dir*Math.round(tick*atlas.stridePixels/12):0;
    assert.equal(moveOffset(a.id,seconds,dir),expected,`${a.id} tick=${tick} dir=${dir}`);
  }
});

test('the native sheet, a claw strike and the two tail actions never share a cached base',()=>{
  const original=globalThis.nativeCreatureSheet;
  let reads=0;
  globalThis.nativeCreatureSheet=(id,pixels)=>{
    reads++;
    assert.equal(id,'scorpion');
    for(const {row} of Object.values(atlas.clips)) for(let i=0;i<atlas.count;i++) {
      const frame=sheets.get(id)(row,i);
      for(let y=0;y<frame.h;y++) pixels.set(frame.data.subarray(y*frame.w,(y+1)*frame.w),
        ((row*frame.h+y)*atlas.count+i)*frame.w);
    }
    return true;
  };
  try {
    const actor=atlas.creatures.find(a=>a.id==='scorpion');
    const x=100,y=100;
    for(const dir of [-1,1]) for(const warning of [false,true]) for(let i=0;i<12;i++) {
      const state=warning?'tell':'attack',aiState=warning?'warning':'attack';
      const idle=expectedFrame(actor,'idle',i,dir);
      const full=()=>compare(actor,state,i,dir);
      full();
      let tailBase;
      for(const move of ['claw','arc','sting','claw']) {
        const duration=move==='claw'?.25:move==='arc'?.2:.28;
        const time=i===3 && move==='claw' && !warning?.07:(i+.1)*(warning?1:duration)/12;
        const ai={dir,state:aiState,venomMove:move,time,windup:1,duration};
        const m={id:'scorpion',hp:3,dir,warning,attacking:!warning,ai};
        const b=new Screen(220,200);
        drawEliteCreature(b,m,mobPose(m,0),x,y,0,attackLayer(m));
        const claw=move==='claw';
        // The resting appendage must match the PNG. The attacking appendage
        // is absent from this base and will be supplied by drawVenom.
        for(let v=y-58;v<y;v++) for(let u=-34;u<=40;u++) {
          if(v>=y-32 && u<16) continue;
          const j=v*b.w+x+dir*u-(dir<0?1:0);
          const resting=claw?v<y-32:u>=16;
          assert.equal(b.data[j],resting?idle.data[j]:0,`${move} ${state} ${i} at ${u},${v-y}`);
        }
        if(move==='arc') tailBase=b.data.slice();
        if(move==='sting') assert.deepEqual(b.data,tailBase);
        drawVenom(b,m,x,y);
        if(!warning && claw) assert.ok(b.data[(y-10)*b.w+x+dir*40]);
        if(!warning && move==='sting') assert.ok(b.data[(y-12)*b.w+x+dir*80]);
        full();
      }
    }
    assert.equal(reads,1);
  } finally {
    if(original) globalThis.nativeCreatureSheet=original;
    else delete globalThis.nativeCreatureSheet;
  }
});

test('#123: ordinary creatures have distinct silhouettes without colour',()=>{
  const seen=new Map();
  for(const [id,frame] of sheets){
    const mask=Array.from(frame(atlas.clips.idle.row,0).data,p=>p?'1':'0').join('');
    assert.ok(!seen.has(mask),id+' matches '+seen.get(mask));
    seen.set(mask,id);
  }
});

test('#310 · native poses reuse rows across facings and refresh after clip changes',async()=>{
  const {drawCreature:draw}=await import('../game/creature-art.js?pose-reuse');
  const previous=globalThis.nativeCreatureSheet;
  let reads=0,copies=0;
  globalThis.nativeCreatureSheet=(id,pixels)=>{
    reads++;
    for(const {row} of Object.values(atlas.clips))for(let i=0;i<atlas.count;i++){
      const tile=sheets.get(id)(row,i);
      for(let y=0;y<tile.h;y++)pixels.set(tile.data.subarray(y*tile.w,(y+1)*tile.w),
        ((row*tile.h+y)*atlas.count+i)*tile.w);
    }
    const subarray=pixels.subarray.bind(pixels);
    pixels.subarray=(...args)=>{copies++;return subarray(...args);};
    return true;
  };
  try {
    const actors=atlas.creatures.slice(0,4);
    let poses=0;
    for(const state of ['idle','move','tell','attack','idle'])for(const i of [0,5,11]){
      for(const dir of [1,-1])for(const actor of actors){
        const b=new Screen(220,200);
        const t=(i+.125)/clipFor(actor,state).fps;
        draw(b,actor.id,state,t,100,100,dir);
        assert.deepEqual(b.data,expectedFrame(actor,state,i,dir).data);
        if(dir===1)poses++;
        assert.equal(copies,poses*atlas.height);
        const faded=new Screen(220,200);
        draw(faded,actor.id,state,t,100,100,dir,false,false,.35);
        const expected=new Screen(220,200);
        const png=sheets.get(actor.id)(atlas.clips[state].row,i);
        for(let j=0;j<png.data.length;j++)if(png.data[j]>>>24)
          png.data[j]=(png.data[j]&0xffffff)|(Math.round(.35*255)<<24);
        expected.blit(png,100-atlas.anchor[0],100-atlas.anchor[1],dir<0);
        assert.deepEqual(faded.data,expected.data);
        assert.equal(copies,poses*atlas.height);
      }
    }
    assert.equal(reads,actors.length);
  } finally {
    if(previous===undefined)delete globalThis.nativeCreatureSheet;
    else globalThis.nativeCreatureSheet=previous;
  }
});
