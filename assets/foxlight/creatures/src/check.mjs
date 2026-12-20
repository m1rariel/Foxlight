import {checkStride} from './check-stride.mjs';
import {readFileSync} from 'node:fs';
import {inflateSync,crc32} from 'node:zlib';
import assert from 'node:assert/strict';
import {frame,clips,width,height,anchor,count} from './frame.mjs';
import {profile} from './motion.mjs';
import low from './low.mjs';
import forest from './forest.mjs';
import high from './high.mjs';

const read=file=>readFileSync(new URL('../'+file,import.meta.url));
const manifest=JSON.parse(read('atlas.json'));
checkStride(manifest);
const artists=[...low,...forest,...high];
assert.deepEqual(manifest.clips,clips);
assert.deepEqual(manifest.anchor,anchor);
assert.deepEqual([manifest.width,manifest.height,manifest.count],[width,height,count]);
assert.ok(read('index.html').includes(read('atlas.json').toString().trim()));
assert.equal(new Set(manifest.creatures.map(a=>a.file)).size,30);
assert.equal(new Set(manifest.creatures.map(a=>a.name)).size,30);
let total=0;
for(const [n,{file,id,tier}] of manifest.creatures.entries()) {
  assert.equal(tier,1+Math.floor(n/6));
  const actor=manifest.creatures[n];
  const {motion,overrides,attackHeight,moveHeight}=actor;
  assert.deepEqual({motion,overrides,attackHeight,moveHeight},profile(artists[n]));
  if(id==='mimic'){
    assert.equal(motion,'hop');
    assert.equal(overrides.move.fps,30);
    assert.equal(count/overrides.tell.fps+count/overrides.attack.fps,.6);
  }
  const png=read(file);
  const stride=1+4*width*count;
  assert.equal(png.readUInt32BE(16),width*count);
  assert.equal(png.readUInt32BE(20),height*6);
  assert.equal(png[25],6);
  // build.mjs writes one IDAT with unfiltered rows.
  const bytes=inflateSync(png.subarray(41,41+png.readUInt32BE(33)));
  assert.equal(bytes.length,stride*height*6);
  for(const [clip,{row}] of Object.entries(clips)) {
    const poses=new Set(),clearance=[];
    const jump=clip==='move'?moveHeight:clip==='attack'?attackHeight:0;
    for(let i=0;i<count;i++) {
      const expected=frame(artists[n],clip,i);
      const label=[id,clip,i].join(' ');
      for(let y=0;y<height;y++) {
        const pos=(row*height+y)*stride+1+i*width*4;
        assert.ok(bytes.subarray(pos,pos+width*4).equals(Buffer.from(expected.bytes.buffer).subarray(y*width*4,(y+1)*width*4)),label);
      }
      const bottom=Math.floor(expected.data.findLastIndex(Boolean)/width);
      clearance.push(anchor[1]-bottom);
      assert.ok(bottom<=anchor[1],label+' below pivot');
      assert.equal(bottom<0,clip==='death'&&i===count-1,label);
      poses.add(crc32(expected.bytes));
      total++;
    }
    if(clip==='move' && motion==='fly'){
      assert.ok(Math.min(...clearance)>=4,id+' touches ground in flight');
      assert.ok(Math.max(...clearance)-Math.min(...clearance)>=3,id+' static flight');
    }
    if(jump){
      assert.ok(clearance[0]<=2 && clearance[11]<=2,id+' missing takeoff or landing');
      assert.ok(clearance[5]>=jump-1,id+' low apex');
      if(clip==='attack'){
        assert.equal(overrides.attack.contact,6);
        assert.ok(clearance[overrides.attack.contact]>=jump-2,id+' grounded attack');
      }
    }
    assert.ok(poses.size>=5,id+' '+clip+' too few poses');
  }
}
assert.equal(total,2160);
console.log(total,'frames match source, bounds and timing OK');
