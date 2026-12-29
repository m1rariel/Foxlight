import test from 'node:test';
import assert from 'node:assert/strict';
import { surface } from '../game/art.js';
import { drawBoss } from '../game/boss-art.js';
import { largeMiniPortrait } from '../game/mini-portrait.js';
import { arenaFloor, bossX } from '../game/boss-fight.js';
import { rememberDefeat } from '../game/boss-exit.js';
import { drawBossExit, drawMiniExit } from '../game/boss-exit-art.js';

const bosses=['valley','mushroom','desert','frost','jungle','depths','sky'];
const minis=[...bosses,'crystal'];
const start=2,cx=24,floor=196;
const arenaPose=phase=>({phase,time:1.81,hp:0,change:1,hurt:0});
const miniPose=(biome,dir)=>({biome,dir,x:112.6,y:98.6,hp:0,phase:'attack',time:.13,attack:{startX:101}});
const count=b=>b.data.filter(Boolean).length;

function arena(biome,phase) {
  const s={portal:{biome}};
  rememberDefeat(s,arenaPose(phase),start);
  return t=>surface(300,218,b=>drawBossExit(b,{t:start+t},s,cx,floor));
}
function mini(biome,dir,cam=33,top=13,w=161,h=110) {
  const g={};
  rememberDefeat(g,miniPose(biome,dir),start);
  return t=>surface(w,h,b=>{
    b.offsetY=-top;
    g.t=start+t;
    drawMiniExit(b,g,cam);
  });
}

test('exit starts exactly on the last arena pose, including both phases and the raised lava platform',()=>{
  for(const id of bosses)for(const phase of [1,2]) {
    const original=surface(300,218,b=>drawBoss(b,id,cx+bossX,floor+arenaFloor(id,bossX,phase),
      start,phase,1,false,false,arenaPose(phase)));
    assert.deepEqual(arena(id,phase)(0).data,original.data,id+' '+phase);
  }
});

test('mini exits keep the live sprite pivot, facing and camera through the last fragments',()=>{
  for(const id of minis) {
    const left=mini(id,-1),right=mini(id,1);
    const original=surface(161,110,b=>b.blit(largeMiniPortrait(miniPose(id,-1),start),80-35,86-71,true));
    assert.deepEqual(left(0).data,original.data,id);
    for(const t of [.08,.28,.47,.63]) {
      const a=left(t),b=right(t);
      for(let y=0;y<a.h;y++) {
        const row=y*a.w;
        assert.deepEqual(a.data.subarray(row,row+a.w),b.data.slice(row,row+b.w).reverse(),id+' '+t);
      }
      assert.equal(count({data:a.data.subarray(a.w*87)}),0,id+' below ground');
    }
  }
});

test('the coloured rim holds the silhouette, then fragments thin out and disappear without frame history',()=>{
  for(const [id,render] of [...bosses.map(id=>[id,arena(id,2)]),...minis.map(id=>[id,mini(id,1)])]) {
    const full=render(0),accent=render(.08),middle=render(.46),tail=render(.69);
    assert.equal(count(render(-.1)),0,id);
    assert.equal(count(accent),count(full),id);
    assert.notDeepEqual(accent.data,full.data,id);
    assert.ok(new Set(accent.data).size>8,id+' preserved pigment');
    assert.ok(count(full)>count(middle) && count(middle)>count(tail) && count(tail)>0,id);
    assert.equal(count(render(.81)),0,id);
    assert.deepEqual(render(.46).data,middle.data,id+' replay');
  }
});

test('cropping never shifts the scatter pattern or wraps fragments onto another row',()=>{
  for(const id of minis) {
    const full=mini(id,-1)(.41);
    for(const [dx,dy] of [[43,57],[78,69],[68,33]]) {
      const crop=mini(id,-1,33+dx,13+dy,34,31)(.41);
      for(let y=0;y<crop.h;y++) {
        const i=(y+dy)*full.w+dx;
        assert.deepEqual(crop.data.subarray(y*crop.w,(y+1)*crop.w),full.data.subarray(i,i+crop.w),id);
      }
    }
  }
});
