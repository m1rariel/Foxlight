import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen } from '../game/art.js';
import { copySpots, drawField, fieldHit, fieldHint, stepField } from '../game/boss-wild-field.js';

const dt=1/120;
const scene=(arena,phase=1)=>({arena,phase,field:{x:130,y:0,age:0},
  mask:arena==='mushroom' && phase===2?3:0,plant:arena==='jungle'});
function step(m,x,y=0) {
  m.field.age+=dt;
  return stepField(m,{x,y},{},dt);
}
function until(m,x,done) {
  for(let i=0;i<1800;i++)if(done(m.field))return;else step(m,x);
  assert.fail('Timed out: '+JSON.stringify(m));
}
function surface(m) {
  const b=new Screen();
  drawField(b,m,256,208);
  return b.data;
}

test('Корневой исполин вырывает конкретное дерево, фиксирует замах, оставляет яму и открывается',()=>{
  const m=scene('valley');
  until(m,-5,f=>f.lift>=2.2);
  const x=m.field.x;
  assert.ok(x<84 && x>-5);
  assert.match(fieldHint(m,{x:-5}),/Прыгай/);
  until(m,180,f=>f.lift+dt>=3.1);
  assert.equal(m.field.x,x);
  assert.equal(step(structuredClone(m),x+10),false,'за спиной');
  assert.equal(step(structuredClone(m),x-30,-35),false,'над стволом');
  assert.equal(step(m,x-30),true);
  assert.equal(step(m,x-30),false);
  assert.equal(fieldHit(m,{},{},20),30);
  until(m,180,f=>f.tree===1);
  assert.equal(fieldHit(m,{},{},20),20);
  const pit=scene('valley');
  until(pit,120,f=>f.lift+dt>=3.1);
  assert.match(fieldHint(pit,{x:92}),/укрыт/);
  assert.equal(step(structuredClone(pit),120),true);
  assert.equal(step(pit,92),false);
});

test('Матерь заражает отмеченный участок, задевает один раз, обменивается местами только с живой копией',()=>{
  const m=scene('mushroom');
  until(m,23,f=>f.bloom>=1.8);
  until(m,127,f=>f.bloom>=2.55);
  assert.equal(m.field.spot,23);
  assert.equal(step(m,23,-22),false);
  assert.equal(step(m,23),true);
  assert.equal(step(m,23),false);
  m.phase=2;m.mask=3;
  const x=m.field.x;
  for(let i=0;i<95;i++)step(m,113);
  assert.deepEqual(copySpots(m),[-24,62]);
  assert.equal(m.field.x,x);
  until(m,113,f=>f.x===-24);
  assert.deepEqual(copySpots(m),[x,62]);
  m.mask=1;
  until(m,113,f=>f.x===x);
  assert.deepEqual(copySpots(m),[-24,62]);
  m.mask=0;
  until(m,13,f=>f.x===13);
  for(let i=0;i<450;i++)step(m,13);
  assert.equal(m.field.x,13);
});

test('Пожиратель не может мгновенно развернуться, проносится до стены и открывается на время раскола',()=>{
  const m=scene('frost',2);
  until(m,-215,f=>f.vx<-90);
  const before=m.field.x;
  step(m,215);
  assert.ok(m.field.x<before);
  until(m,-215,f=>f.skate>=1.85);
  assert.equal(m.field.dir,-1);
  assert.match(fieldHint(m,{}),/Перепрыгни/);
  let hits=0;
  const air=structuredClone(m);
  for(let i=0;i<300 && !m.field.crash;i++) {
    hits+=Number(step(m,m.field.x));
    assert.equal(step(air,air.field.x,-44),false);
  }
  assert.equal(hits,1);
  assert.equal(m.field.x,-178);
  assert.ok(m.field.crash>1);
  assert.equal(fieldHit(m,{},{},20),30);
  assert.equal(fieldHit(m,{},{},20,'periodic'),20);
  until(m,215,f=>!f.crash);
  assert.equal(fieldHit(m,{},{},20),20);
  step(m,215);
  assert.ok(m.field.x>-178);
});

test('Срубленный цветок роняет Сердце, следующий захват лозой можно сорвать ударом или перепрыгнуть',()=>{
  const m=scene('jungle');
  until(m,26,f=>f.y<-6);
  m.plant=false;
  const drop=m.field.x;
  until(m,26,f=>f.cut>=.5);
  assert.equal(m.field.x,drop);
  assert.equal(m.field.y,0);
  assert.equal(fieldHit(m,{},{},20),30);
  until(m,-110,f=>f.coil>=1.3);
  assert.equal(m.field.anchor,-110);
  const severed=structuredClone(m);
  assert.equal(fieldHit(severed,{},{},20),30);
  assert.equal(severed.field.coil,0);
  until(m,53,f=>f.coil+dt>=2.85);
  assert.equal(step(structuredClone(m),-110,-25),false);
  assert.equal(step(m,-110),true);
  assert.equal(m.field.x,-110);
  assert.equal(m.field.y,0);
});

for(const arena of ['valley','mushroom','frost','jungle'])for(const phase of [1,2]) {
  test(arena+' · фаза '+phase+' · 40 с движения, рисования и восстановления по JSON',()=>{
    const m=scene(arena,phase);
    let lo=130,hi=130,hits=0,painted=false;
    const initial=surface(m);
    for(let i=0;i<4800;i++) {
      if(arena==='jungle' && i===530)m.plant=false;
      const x=Math.round(218*Math.cos(i*.006));
      if(i%127===0) {
        const restored=JSON.parse(JSON.stringify(m));
        assert.deepEqual(surface(m),surface(restored));
        const original=structuredClone(m);
        assert.equal(step(original,x),step(restored,x));
        assert.deepEqual(original,restored);
        if(!painted)painted=surface(m).some((p,index)=>p!==initial[index]);
      }
      if(step(m,x))hits++;
      const f=m.field;
      assert.ok(Object.values(f).every(Number.isFinite));
      assert.ok(Math.abs(f.x)<=190 && f.y>=-44 && f.y<=0);
      assert.ok((f.arc??0)<Math.PI*2 && (f.cut??0)<=3 && (f.skate??0)<=4.1);
      if(f.dir!=null)assert.equal(Math.abs(f.dir),1);
      lo=Math.min(lo,f.x);hi=Math.max(hi,f.x);
    }
    assert.ok(hi-lo>45);
    assert.ok(painted);
    assert.ok(hits<=14);
  });
}
