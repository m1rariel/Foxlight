import test from 'node:test';
import assert from 'node:assert/strict';
import { tankCapacity, transferBucket, tickPumps, restorePlumbing } from '../game/plumbing.js';

const tank = (x,y,liquid=null,amount=0) => ({item:'tank',x,y,liquid,amount});
const pipe = (x,y) => ({item:'pipe',x,y});
function line(liquid='water',amount=tankCapacity) {
  const source=tank(0,0,liquid,amount), target=tank(64,0), pump={item:'pump',x:32,y:0,enabled:true,reverse:false,elapsed:0};
  return {g:{decor:[source,pipe(16,0),pump,pipe(48,0),target],bucket:null},source,target,pump};
}
const total = g => g.decor.filter(d=>d.item==='tank').reduce((n,t)=>n+t.amount,0)+(g.bucket?1:0);

for (const liquid of ['water','lava','honey','poison','dew']) test(liquid+': bucket and pump conserve finite volume without a generator', () => {
  const {g,source,target}=line(liquid);
  assert.equal(transferBucket(g,source),true);
  assert.equal(source.amount,7); assert.equal(g.bucket,liquid);
  assert.equal(transferBucket(g,target),true);
  assert.equal(g.bucket,null); assert.equal(target.amount,1);
  tickPumps(g,10);
  assert.deepEqual([source.liquid,source.amount,target.liquid,target.amount],[null,0,liquid,8]);
  assert.equal(total(g),8);
  tickPumps(g,1000);
  assert.equal(total(g),8);
});

test('rate is stable over frame partitions and reverse swaps source and destination', () => {
  const a=line(),b=line();
  tickPumps(a.g,3);
  for(let i=0;i<180;i++) tickPumps(b.g,1/60);
  assert.deepEqual([a.source.amount,a.target.amount],[5,3]);
  assert.deepEqual([b.source.amount,b.target.amount],[5,3]);
  a.pump.reverse=true;
  tickPumps(a.g,2);
  assert.deepEqual([a.source.amount,a.target.amount],[7,1]);
  assert.equal(total(a.g),8);
});

test('pump accepts bent pipes only through its side ports', () => {
  const {g,source,target,pump}=line();
  source.x=0; source.y=32;
  target.x=64; target.y=-32;
  g.decor=[source,pipe(0,16),pipe(0,0),pipe(16,0),pump,pipe(48,0),pipe(64,0),pipe(64,-16),target];
  tickPumps(g,2);
  assert.equal(target.amount,2);
  const wrong=line();
  wrong.source.x=32; wrong.source.y=-48;
  wrong.g.decor=[wrong.source,pipe(32,-32),pipe(32,-16),wrong.pump,pipe(48,0),wrong.target];
  tickPumps(wrong.g,4);
  assert.equal(wrong.target.amount,0,'top pump port is not an inlet');
});

test('disabling and breaking pipes stop flow immediately and do not bank elapsed time', () => {
  const {g,source,target,pump}=line();
  tickPumps(g,.5); assert.equal(target.amount,0);
  pump.enabled=false; tickPumps(g,20);
  assert.equal(pump.elapsed,0); assert.equal(target.amount,0);
  pump.enabled=true; tickPumps(g,.5);
  assert.equal(target.amount,0);
  const cut=g.decor.splice(1,1)[0]; tickPumps(g,20);
  assert.equal(target.amount,0); assert.equal(pump.elapsed,0);
  g.decor.push(cut); tickPumps(g,.5);
  assert.equal(target.amount,0);
  tickPumps(g,.5); assert.equal(target.amount,1);
  assert.equal(source.amount,7);
});

test('no mixing, overflow, empty source, self-transfer, diagonal connection or pipe-free route', () => {
  const mismatch=line();
  Object.assign(mismatch.target,{liquid:'lava',amount:2});
  tickPumps(mismatch.g,100);
  assert.deepEqual([mismatch.source.amount,mismatch.target.amount],[8,2]);
  const full=line(); Object.assign(full.target,{liquid:'water',amount:8}); tickPumps(full.g,10);
  assert.deepEqual([full.source.amount,full.target.amount],[8,8]);
  const empty=line('water',1); empty.source.amount=0; empty.source.liquid=null; tickPumps(empty.g,10);
  assert.equal(empty.target.amount,0);
  const direct=line(); direct.source.x=16; direct.target.x=48;
  direct.g.decor=[direct.source,direct.pump,direct.target]; tickPumps(direct.g,10);
  assert.equal(direct.target.amount,0);
  const diagonal=line(); diagonal.g.decor.find(d=>d.item==='pipe').y=16; tickPumps(diagonal.g,10);
  assert.equal(diagonal.target.amount,0);
  const self=line(); self.g.decor=[self.source,pipe(16,0),self.pump,pipe(48,0),pipe(48,16),pipe(32,16),pipe(16,16),pipe(0,16)];
  tickPumps(self.g,10); assert.equal(self.source.amount,8);
});

test('branches, shared pipe loops and overlapping components do not choose an arbitrary reservoir', () => {
  const branched=line(); branched.g.decor.push(tank(16,-16)); tickPumps(branched.g,10);
  assert.equal(branched.target.amount,0);
  const loop=line(); loop.g.decor.push(pipe(16,16),pipe(32,16),pipe(48,16)); tickPumps(loop.g,10);
  assert.equal(loop.target.amount,0);
  const overlap=line(); overlap.g.decor.push(pipe(16,0)); tickPumps(overlap.g,10);
  assert.equal(overlap.target.amount,0);
});

test('bucket refuses incompatible liquid, full or empty tanks, foreign tanks and malformed state atomically', () => {
  const {g,source,target}=line();
  for(const [bucket,d] of [[null,target],['water',source],['lava',source],['unknown',target],[null,tank(0,0,'water',1)]]) {
    g.bucket=bucket; const before=JSON.stringify(g);
    assert.equal(transferBucket(g,d),false);
    assert.equal(JSON.stringify(g),before);
  }
  g.bucket=null; source.amount=1;
  assert.equal(transferBucket(g,source),true);
  assert.deepEqual([source.amount,source.liquid,g.bucket],[0,null,'water']);
  assert.equal(transferBucket(g,source),true);
  assert.deepEqual([source.amount,source.liquid,g.bucket],[1,'water',null]);
  source.amount=NaN; const before=g.bucket;
  assert.equal(transferBucket(g,source),false); assert.equal(g.bucket,before);
});

test('JSON reload preserves connections, liquid, direction, enabled state and fractional progress', () => {
  const {g,target,pump}=line('dew');
  tickPumps(g,.6);
  const restored=JSON.parse(JSON.stringify(g));
  for(const entry of restored.decor) restorePlumbing(entry,entry);
  tickPumps(restored,.4);
  assert.equal(restored.decor.find(d=>d.x===64).amount,1);
  assert.equal(target.amount,0);
  pump.enabled=false; pump.reverse=true;
  const stopped=JSON.parse(JSON.stringify(g));
  for(const entry of stopped.decor) restorePlumbing(entry,entry);
  tickPumps(stopped,100);
  assert.equal(stopped.decor.find(d=>d.item==='pump').enabled,false);
  assert.equal(stopped.decor.find(d=>d.item==='pump').reverse,true);
  assert.equal(stopped.decor.find(d=>d.x===0).amount,8);
});

test('restoration rejects invalid amounts and liquid types without inventing volume', () => {
  for(const raw of [null,{}, {liquid:'water',amount:-1},{liquid:'water',amount:9},{liquid:'water',amount:1.5},{liquid:'unknown',amount:2},{liquid:'lava',amount:0}]) {
    const t=tank(0,0,'honey',8); restorePlumbing(t,raw);
    assert.deepEqual([t.amount,t.liquid],[0,null]);
  }
  const p={item:'pump',x:0,y:0}; restorePlumbing(p,{enabled:'yes',reverse:1,elapsed:Infinity});
  assert.deepEqual(p,{item:'pump',x:0,y:0,enabled:false,reverse:false,elapsed:0});
  restorePlumbing(p,{enabled:true,reverse:true,elapsed:.25});
  assert.deepEqual([p.enabled,p.reverse,p.elapsed],[true,true,.25]);
});

test('invalid time steps cannot mutate volumes or accumulate progress', () => {
  const {g}=line();
  const before=JSON.stringify(g);
  for(const dt of [0,-1,NaN,Infinity,'1',null]) tickPumps(g,dt);
  assert.equal(JSON.stringify(g),before);
});

test('pump routes follow in-place edits, replaced objects and live tank contents',()=>{
  const {g,pump,source,target}=line();
  tickPumps(g,.75);
  const old=g.decor[1];
  old.y=16;
  tickPumps(g,.25);
  assert.equal(pump.elapsed,0);
  old.y=0;
  tickPumps(g,.5);
  old.item='torch';
  tickPumps(g,.5);
  assert.equal(target.amount,0);
  old.item='pipe';
  const next={...target};
  g.decor[4]=next;
  tickPumps(g,1);
  assert.deepEqual([source.amount,next.amount,target.amount],[7,1,0]);
  next.liquid='lava';
  tickPumps(g,1);
  assert.equal(source.amount,7);
  next.liquid='water';
  pump.reverse=true;
  tickPumps(g,1);
  assert.deepEqual([source.amount,next.amount],[8,0]);
  g.decor.push(pipe(16,0));
  pump.reverse=false;
  tickPumps(g,2);
  assert.equal(next.amount,0);
  g.decor.pop();
  tickPumps(g,1);
  assert.equal(next.amount,1);
});

test('connected pumps use the current contents of a shared tank in decor order',()=>{
  const {g,source,target,pump}=line();
  const last=tank(128,0),second={...pump,x:96};
  g.decor.push(pipe(80,0),second,pipe(112,0),last);
  tickPumps(g,1);
  assert.deepEqual([source.amount,target.amount,last.amount],[7,0,1]);
  tickPumps(g,1);
  assert.deepEqual([source.amount,target.amount,last.amount],[6,0,2]);
  g.decor.reverse();
  tickPumps(g,1);
  assert.deepEqual([source.amount,target.amount,last.amount],[5,1,2]);
});

test('#534 · furniture positions do not affect a route but changing a chair into a pipe does',()=>{
  const {g,source,target,pump}=line();
  let reads=0;
  const chair={item:'chair',get x(){reads++;return 16;},y:0};
  g.decor.push(chair);
  tickPumps(g,.25);
  reads=0;
  tickPumps(g,.25);
  assert.equal(reads,0);
  assert.equal(pump.elapsed,.5);
  chair.item='pipe';
  tickPumps(g,.5);
  assert.equal(pump.elapsed,0);
  assert.equal(target.amount,0);
  chair.item='chair';
  tickPumps(g,1);
  assert.equal(target.amount,1);
  assert.equal(source.amount,7);
});
