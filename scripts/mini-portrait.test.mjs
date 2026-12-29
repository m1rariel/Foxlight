import test from 'node:test';
import assert from 'node:assert/strict';
import { miniPortrait, largeMiniPortrait } from '../game/mini-portrait.js';
import { miniBossTimings } from '../game/mini-boss.js';
import { c } from '../game/art.js';

const biomes=['valley','mushroom','desert','frost','jungle','crystal','depths','sky'];
const phases=['idle','warning','attack','recover'];
function sample(biome,phase,t,extra={},now=10) {
  const actor=Object.freeze({biome,phase,time:miniBossTimings(biome)[phase]*t,
    x:104,attack:Object.freeze({startX:0}),...extra});
  return miniPortrait(actor,now).data;
}

test('each body animates throughout all four clips and shares the exact next key pose',()=>{
  for(const biome of biomes)for(const [i,phase] of phases.entries()) {
    const keys=new Set(),shapes=new Set();
    for(let j=0;j<=16;j++) {
      const frame=sample(biome,phase,j/16);
      keys.add(frame.join(','));
      shapes.add(frame.map(pixel=>+!!pixel).join(''));
      assert.ok(new Set(frame).size>=10,biome+' '+phase+' material shading');
    }
    assert.ok(keys.size>=9 && shapes.size>=6,biome+' '+phase+' moving silhouette');
    assert.deepEqual(sample(biome,phase,1),sample(biome,phases[(i+1)%4],0),
      biome+' '+phase+' boundary');
  }
});

test('hit recoil is sampled from real damage time and leaves the encounter pose intact',()=>{
  for(const biome of biomes) {
    const idle=sample(biome,'idle',.25);
    assert.notDeepEqual(sample(biome,'idle',.25,{hitAt:9.92}),idle,biome);
    assert.deepEqual(sample(biome,'idle',.25,{hitAt:9.8}),idle,biome);
    assert.deepEqual(sample(biome,'idle',.25,{hit:true}),idle,biome);
  }
});

test('planted near hind hoof holds its world pixel while the valley body travels',()=>{
  const hoof=c('be8d68');
  for(let x=48;x<=55;x++) {
    const frame=sample('valley','attack',x/112,{x});
    assert.equal(frame[33*35+61-x],hoof,'stride at '+x);
  }
});

test('light, ice and vine stay attached to the committed attack origin',()=>{
  for(const biome of ['crystal','frost','jungle'])for(let j=0;j<=24;j++) {
    const body=sample(biome,'attack',j/24);
    assert.ok(body[17+17*35],biome+' socket '+j);
  }
});

test('large poses duplicate source pixels around the centred foot anchor',()=>{
  for(const biome of biomes)for(const phase of phases) {
    const actor={biome,phase,time:miniBossTimings(biome)[phase]/2,x:0};
    const src=miniPortrait(actor,10),dst=largeMiniPortrait(actor,10);
    assert.deepEqual([dst.w,dst.h],[71,72]);
    for(let y=0;y<72;y++)for(let x=0;x<71;x++) {
      const u=Math.floor((x>35?x-1:x)/2);
      assert.equal(dst.data[y*71+x],src.data[Math.floor(y/2)*35+u],biome+' '+phase);
    }
  }
});

test('enlarged dash keeps the hind hoof planted and ranged attacks still originate inside the body',()=>{
  for(let x=96;x<=111;x++) {
    const frame=largeMiniPortrait({biome:'valley',phase:'attack',time:miniBossTimings('valley').attack*x/224,
      x,attack:{startX:0}},10);
    assert.equal(frame.data[66*71+123-x],c('be8d68'),'stride at '+x);
  }
  for(const biome of ['crystal','frost','jungle'])for(let j=0;j<=24;j++) {
    const body=largeMiniPortrait({biome,phase:'attack',time:miniBossTimings(biome).attack*j/24,x:104},10);
    assert.ok(body.data[35+(71-18)*71],biome+' socket '+j);
  }
});
