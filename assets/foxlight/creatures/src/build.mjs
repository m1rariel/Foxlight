import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {deflateSync,crc32} from 'node:zlib';
import assert from 'node:assert/strict';
import {frame,width,height,anchor,count,clips} from './frame.mjs';
import {stridePixels} from './stride.mjs';
import {artists,ids,profile} from './motion.mjs';
import { biomeCreatures } from '../../../../game/biome-creatures.js';
import { names as biomeNames } from '../../../../game/biomes.js';
const root=new URL('../',import.meta.url);
const atlas=readFileSync(new URL('../../../docs/creatures/index.html',root),'utf8');
const titles=[...atlas.matchAll(/<h2>(.*?)<\/h2>/g)].map(m=>m[1]);
const names=[...atlas.matchAll(/<li><b>(.*?)<\/b>/g)].map(m=>m[1]);
assert.deepEqual([titles.length,names.length],[5,30]);
for(const [zone,rows] of Object.entries(biomeCreatures)){
  titles.push(biomeNames[zone]);
  names.push(...rows.map(([,name])=>name));
}
assert.equal(artists.length,ids.length);
assert.equal(ids.length,names.length);
const manifest={width,height,anchor,count,stridePixels,facing:'right',clips,biomes:titles,creatures:[]};
function uint(n) {
  const b=Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}
function chunk(type,payload) {
  const bytes=Buffer.concat([Buffer.from(type),payload]);
  return Buffer.concat([uint(payload.length),bytes,uint(crc32(bytes))]);
}
function sheet(draw) {
  const w=width*count,h=height*Object.keys(clips).length,stride=1+4*w;
  const raw=Buffer.alloc(h*stride);
  for(const [clip,{row}] of Object.entries(clips)) {
    const unique=new Set();
    for(let i=0;i<count;i++) {
      const b=frame(draw,clip,i);
      assert.equal(b.data.some(Boolean),!(clip==='death' && i===count-1),draw.name+' '+clip+' '+i);
      unique.add(crc32(b.bytes));
      for(let y=0;y<height;y++)
        raw.set(b.bytes.subarray(y*width*4,(y+1)*width*4),(row*height+y)*stride+1+i*width*4);
    }
    if(unique.size<4) console.warn(draw.name,clip,unique.size,'poses');
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([uint(w),uint(h),Buffer.from([8,6,0,0,0])])),
    chunk('IDAT',deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))]);
}
mkdirSync(new URL('sheets/',root),{recursive:true});
for(const [n,id] of ids.entries()) {
  const file='sheets/'+id+'.png';
  writeFileSync(new URL(file,root),sheet(artists[n]));
  manifest.creatures.push({id,name:names[n],tier:1+Math.floor(n/6),file,...profile(artists[n])});
}
const json=JSON.stringify(manifest,null,2);
writeFileSync(new URL('atlas.json',root),json+'\n');
const template=readFileSync(new URL('viewer.html',import.meta.url),'utf8');
writeFileSync(new URL('index.html',root),template.replace('/*ATLAS*/',json));
console.log('Exported',ids.length,'sheets,',ids.length*count*Object.keys(clips).length,'frames');
