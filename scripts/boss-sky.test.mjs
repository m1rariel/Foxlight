import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen, c } from '../game/art.js';
import { bossNames } from '../game/gates.js';
import { attackFrame, period } from '../game/boss-fight.js';
import { rememberDefeat } from '../game/boss-exit.js';
import { drawRealm } from '../game/boss-art.js';
import { drawBattleSky } from '../game/boss-sky.js';

const ids=Object.keys(bossNames);
function pose(arena,pattern=1,left=.18,phase=2){
  const m={arena,phase,intro:0,target:28,pattern,change:1,hp:100,mask:3,plant:true};
  return Object.freeze({...m,time:period(m)-left});
}
const scene=boss=>({portal:{biome:boss.arena},boss});
function sky(s,{t=7,flashes=true,particles='off',w=512,h=288,realm=false}={}){
  const b=new Screen(w,h);
  if(realm)drawRealm(b,s.portal.biome,t,s.boss?.phase??1,s);
  else b.data.fill(c('353544'));
  drawBattleSky(b,{t},s,Math.floor(w/2),Math.floor(h/2)+64,flashes,particles);
  return b.data;
}

test('#566 · eight animated skies differ by shape even with particles and flashes disabled',()=>{
  const masks=new Set();
  for(const id of ids){
    const s=scene(pose(id));
    const a=sky(s,{flashes:false});
    assert.notDeepEqual(a,sky(s,{flashes:false,t:8}),id);
    assert.deepEqual(a,sky(JSON.parse(JSON.stringify(s)),{flashes:false}),id);
    // Remove the flat tint of each row. This leaves only the actual drawing.
    const mask=new Uint8Array(512*170);
    for(let y=0;y<170;y++){
      const row=a.subarray(y*512,(y+1)*512);
      for(let x=1;x<row.length;x++)mask[y*512+x]=Number(row[x]!==row[x-1]);
    }
    assert.ok(mask.reduce((a,b)=>a+b)>150,id);
    masks.add(Buffer.from(mask).toString('base64'));
    assert.notDeepEqual(a,sky(s,{flashes:false,particles:'low'}));
    assert.notDeepEqual(sky(s,{particles:'low'}),sky(s,{particles:'high'}));
  }
  assert.equal(masks.size,8);
});

test('#566 · ordinary wind-up changes the room without a pulse, signatures illuminate sky and ground',()=>{
  for(const id of ids){
    const idle=sky(scene(pose(id,1,.91)));
    const wind=sky(scene(pose(id,1,.32)));
    assert.notEqual(idle[0],wind[0],id);
    assert.notEqual(idle.at(-1),wind.at(-1),id);
    assert.deepEqual(sky(scene(pose(id))),sky(scene(pose(id)),{flashes:false}),id);
    const m=pose(id,id==='mushroom'?5:3);
    assert.ok(attackFrame(m).signature,id);
    const lit=sky(scene(m)),calm=sky(scene(m),{flashes:false});
    for(const i of [0,511,lit.length-512,lit.length-1])assert.notEqual(lit[i],calm[i],id);
    assert.ok(!lit.includes(c('ffffff')),id);
    const quiet=scene({...m,mirror:{copy:{kind:'ice'}}});
    assert.deepEqual(sky(quiet),sky(quiet,{flashes:false}),id);
    if(id==='depths'){
      const stopped=scene({...m,interrupted:true});
      assert.deepEqual(sky(stopped),sky(stopped,{flashes:false}));
    }
  }
});

test('#566 · phase change and defeat keep their colour transitions with flashes off',()=>{
  for(const id of ids){
    const s=scene({...pose(id,1,.91),change:.5});
    assert.notDeepEqual(sky(s),sky(s,{flashes:false}),id);
    assert.notDeepEqual(sky(s,{flashes:false}),sky(scene({...s.boss,phase:1}),{flashes:false}),id);
    const last=scene(pose(id));
    const before=sky(last,{realm:true});
    rememberDefeat(last,last.boss,7);
    last.boss=null;
    assert.deepEqual(before,sky(last,{realm:true}),id);
    const during=sky(last,{realm:true,t:7.25,flashes:false});
    assert.notDeepEqual(during,sky(last,{realm:true,t:7.25}),id);
    assert.notDeepEqual(during,sky({portal:last.portal},{realm:true,t:7.25}),id);
    assert.deepEqual(sky(last,{realm:true,t:7.81}),sky({portal:last.portal},{realm:true,t:7.81}),id);
  }
});

test('#566 · eclipse and crystal facets start with the previous palette and finish at the authored night',()=>{
  for(const id of ['sky','crystal'])for(const [w,h] of [[319,241],[512,288],[640,360]]){
    const realm=(phase,change)=>{
      const b=new Screen(w,h);
      drawRealm(b,id,7,phase,change===undefined?undefined:scene({...pose(id),change}));
      return b.data;
    };
    const day=realm(1),night=realm(2),transition=realm(2,.25);
    assert.deepEqual(realm(2,0),day);
    assert.deepEqual(realm(2,1),night);
    assert.notDeepEqual(transition,day);
    assert.notDeepEqual(transition,night);
    assert.ok(transition.every(v=>v>>>24===255));
  }
});
