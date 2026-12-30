import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen } from '../game/art.js';
import { drawHero } from '../game/hero.js';
import { regaliaRows } from '../game/regalia-table.js';
import { regalia } from '../game/regalia.js';

const heroes=['fox','cat','wolf','raccoon','rabbit'];
const render=h=>{
  const b=new Screen(170,170);
  drawHero(b,h,85,100,.46);
  return b.data;
};
const stamp=data=>data.reduce((v,p)=>Math.imul(v^p,65599)>>>0,0);

test('#570 · each suit visibly changes each hero at rest, running and in the air, in both directions',()=>{
  for(const species of heroes)for(const face of [-1,1])for(const [vx,vy] of [[0,0],[90,0],[30,100]]){
    const base={species,face,vx,vy,grounded:!vy,stride:.13,tool:0};
    const plain=render(base);
    const armor=new Set(),weapons=new Set();
    for(const row of regaliaRows){
      const regaliaArmor={[regalia[row.armor].kind]:row.armor};
      const clad=render({...base,regaliaArmor});
      const armed=render({...base,seriesWeapon:regalia[row.weapon]});
      assert.notDeepEqual(plain,clad,row.armor);
      assert.notDeepEqual(plain,armed,row.weapon);
      assert.deepEqual(render({...base,seriesWeapon:regalia[row.weapon],offHandTool:'sword'}),plain);
      armor.add(stamp(clad));weapons.add(stamp(armed));
    }
    assert.equal(armor.size,16);
    assert.equal(weapons.size,16);
  }
});

test('#570 · combo, overhead and falling swings fit the hero canvas without clipping',()=>{
  const guard={blit({data,w,h}) {
    for(let i=0;i<w;i++)assert.ok(!data[i] && !data[i+(h-1)*w]);
    for(let y=0;y<h;y++)assert.ok(!data[y*w] && !data[y*w+w-1]);
  }};
  for(const row of regaliaRows) {
    const h={species:'wolf',tool:0,face:1,grounded:true,vx:0,vy:0,stride:0,seriesWeapon:regalia[row.weapon],
      regaliaArmor:{[regalia[row.armor].kind]:row.armor}};
    for(const a of [{},{index:2},{strong:true},{down:true}]){
      for(let i=0;i<39;i++) {
        h.action={...a,t:i/60,tool:0};
        drawHero(guard,h,0,0,i/60);
      }
    }
  }
});
