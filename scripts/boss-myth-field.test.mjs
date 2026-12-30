import test from 'node:test';
import assert from 'node:assert/strict';
import { fieldFloor, fieldHit, stepField, validMythField } from '../game/boss-myth-field.js';

const dt=1/120;
const boss=(arena,phase=1)=>({arena,phase,change:1,hp:850,maxHp:1000,field:{x:130,y:0,age:0}});
const hero=(x,y=0)=>({x,y,grounded:true});
function advance(m,s,ticks,h={}) {
  let hits=0;
  for(let i=0;i<ticks;i++){
    m.field.age+=dt;
    if(stepField(m,s,h,dt))hits++;
  }
  return hits;
}

test('#569 · the titan carries the rider, only the marked plate can be shattered',()=>{
  const m=boss('depths'),s=hero(91,-86);
  assert.equal(fieldFloor(m,91,-85),Infinity);
  assert.equal(fieldFloor(m,91,-86),-86);
  advance(m,s,90);
  assert.ok(s.x>100);
  assert.ok(Math.abs((m.field.x-s.x)-39)<1e-8);
  assert.equal(fieldHit(m,hero(m.field.x+32,-116),{},40),0);
  assert.equal(fieldHit(m,s,{},40,'periodic'),0);
  assert.equal(fieldHit(m,s,{},40),40);
  assert.equal(m.field.armor,1);
  assert.equal(fieldHit(m,s,{},40),0);
  const resumed=JSON.parse(JSON.stringify(m));
  Object.assign(s,{x:resumed.field.x+32,y:-116});
  assert.equal(fieldFloor(resumed,s.x,s.y),s.y);
  assert.equal(fieldHit(resumed,s,{},40),40);
  assert.equal(resumed.field.armor,2);
  assert.equal(fieldHit(resumed,hero(s.x,-56),{},40),40);
  resumed.field.x=195;
  assert.equal(fieldFloor(resumed,218,-130),-116);
});

test('#569 · cloud ledge gives way after warning, returns after two seconds, high passes require pursuit',()=>{
  const m=boss('sky'),s=hero(58,-40);
  advance(m,s,115);
  assert.ok(m.field.collapse>2 && s.grounded);
  assert.equal(fieldFloor(m,58,-40),-40);
  advance(m,s,12);
  assert.equal(s.grounded,false);
  assert.equal(fieldFloor(m,58,-40),Infinity);
  assert.equal(fieldFloor(m,116,-74),-74);
  advance(m,s,155);
  assert.ok(m.field.y<-28);
  assert.equal(fieldHit(m,hero(58),{},40),0);
  assert.equal(fieldHit(m,s,{},40),40);
  advance(m,s,90);
  assert.equal(fieldFloor(m,58,-40),-40);
  assert.equal(m.field.crack,0);
});

test('#569 · either prism redirects the low beam, materialises a bridge and exposes the serpent',()=>{
  for(const x of [-96,96]){
    const m=boss('crystal'),s=hero(x,-38);
    assert.equal(fieldFloor(m,x,-39),-38);
    assert.equal(fieldFloor(m,0,-70),Infinity);
    m.field.age=4.5;
    advance(m,s,1);
    assert.equal(m.field.prism,Math.sign(x));
    assert.equal(fieldFloor(m,0,-70),-64);
    assert.equal(fieldFloor(m,0,-63),Infinity);
    assert.equal(fieldHit(m,s,{},40),60);
    assert.equal(advance(m,hero(0),100),0);
    const rider=hero(0,-64);
    advance(m,rider,390);
    assert.equal(rider.grounded,false);
    assert.equal(fieldFloor(m,0,-70),Infinity);
    assert.equal(fieldHit(m,s,{},40),40);
  }
  assert.equal(advance(boss('crystal'),hero(0),660),1);
  assert.equal(advance(boss('crystal'),hero(0,-25),660),0);
  assert.equal(advance(boss('crystal'),hero(100),660),0);
});

test('#569 · burrow locks the exit, pulls only on the ground, erupts once and can be jumped',()=>{
  const m=boss('desert'),s=hero(-90);
  assert.equal(advance(m,s,475),0);
  assert.equal(m.field.burrow,0);
  advance(m,s,10);
  assert.equal(m.field.pit,-90);
  assert.equal(fieldHit(m,s,{},40),0);
  s.x=-60;
  advance(m,s,20,{dash:.1});
  assert.equal(s.x,-60);
  advance(m,s,20);
  assert.ok(s.x<-60 && m.field.pit===-90);
  const jumped=structuredClone(m),away=structuredClone(m);
  assert.equal(advance(jumped,{x:-90,y:-36,grounded:false},180),0);
  assert.equal(advance(away,hero(50),180),0);
  assert.equal(advance(m,s,180),1);
  assert.equal(m.field.burrow,0);
  assert.equal(fieldHit(m,s,{},40),40);
});

test('#569 · both phases move within arena bounds and resume the same geometry after JSON reload',()=>{
  for(const id of ['depths','sky','crystal','desert'])for(const phase of [1,2]) {
    const m=boss(id,phase),s=hero(-96,id==='crystal'?-38:0);
    const xs=new Set();
    for(let i=0;i<12;i++){
      const loaded=JSON.parse(JSON.stringify(m)),player={...s};
      assert.equal(advance(m,s,60),advance(loaded,player,60));
      assert.deepEqual(m,loaded);
      assert.deepEqual(s,player);
      const {x,y}=m.field;
      assert.ok(x>=(id==='depths'?80:-190) && x<=190 && y<=0 && y>=-62);
      assert.ok(Object.values(m.field).every(Number.isFinite));
      assert.ok(validMythField(id,m.field));
      xs.add(Math.round(x));
    }
    assert.ok(xs.size>=6,id+' moving in phase '+phase);
  }
});

test('#569 · malformed actor-specific state cannot address unknown platforms or beam endpoints',()=>{
  for(const [id,invalid] of [['sky',{crack:8,collapse:1}],['sky',{crack:1}],['depths',{armor:3}],
    ['desert',{burrow:1}],['desert',{pit:-900}],['crystal',{prism:1e7,refract:3}],['crystal',{refract:1}]])
    assert.equal(validMythField(id,invalid),false);
});
