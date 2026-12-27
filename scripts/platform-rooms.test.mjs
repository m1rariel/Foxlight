import test from 'node:test';
import assert from 'node:assert/strict';
import { tickPlatformRoom, drawPlatformRoom, platformPrompt, platformWater } from '../game/platform-rooms.js';
import { Screen } from '../game/art.js';

const dt=1/120;
function scene(room) {
  const s={x:-176,y:0,vy:0,portal:{room}};
  const g={t:0,h:{hp:100,face:1,airSeconds:12}};
  const step=(input={},n=1)=>{for(let i=0;i<n;i++){g.t+=dt;tickPlatformRoom(s,input,dt,g);}};
  step({},2);return {s,g,step};
}
function go(q,x,{up=false,down=false,jump=true,limit=1600}={}) {
  for(let i=0;i<limit && Math.abs(q.s.x-x)>3;i++) {
    const leap=jump&&(q.s.grounded || q.s.portal.room===130&&q.s.y<5&&up);
    q.step({right:q.s.x<x,left:q.s.x>x,up,down,jump:leap});
  }
  assert.ok(Math.abs(q.s.x-x)<=3,JSON.stringify(q.s));
}
function settle(q,n=180){q.step({},n);}
function examine(q) {
  q.step({press:true,use:true});assert.equal(q.s.roomSeen,true,JSON.stringify(q.s));
}

test('130: swim under the vault, emerge at the sanctuary and return through the same flooded passage',()=>{
  const q=scene(130);
  go(q,-96,{down:true,jump:false});
  go(q,96,{down:true,jump:false});
  assert.ok(q.s.y>=56,'the ceiling requires an underwater crossing');
  q.step({up:true},100);
  go(q,184,{up:true});settle(q);
  assert.equal(q.s.y,-24);examine(q);
  go(q,96,{down:true,jump:false});go(q,-96,{down:true,jump:false});
  q.step({up:true},100);
  go(q,-176,{up:true});settle(q);
  assert.equal(q.s.y,0);assert.equal(q.g.h.hp,100);
});

test('130: turning inside the flooded passage restores access to the original portal',()=>{
  const q=scene(130);
  go(q,-96,{down:true,jump:false});go(q,0,{down:true,jump:false});
  go(q,-96,{down:true,jump:false});q.step({up:true},100);
  go(q,-176,{up:true});settle(q);
  assert.equal(q.s.y,0);
});

test('134: reach the observation instrument through the breach, descend and return',()=>{
  const q=scene(134);
  go(q,-100);settle(q,10);
  go(q,-44);settle(q,180);
  go(q,48);settle(q,180);
  // The opening allows an upward jump; shift onto its right edge while airborne.
  q.step({jump:true},1);q.step({right:true},72);q.step({},60);
  go(q,176);settle(q);
  assert.equal(q.s.y,-88);examine(q);
  go(q,48,{jump:false});q.step({},90);
  assert.ok(q.s.y>-88);
  go(q,-176);settle(q);assert.equal(q.s.y,0);
});

test('135: jump upward through a cloud, stand on it, reach the neighbouring quarter and drop to the lower tier',()=>{
  const q=scene(135);
  go(q,-80);settle(q,180);assert.equal(q.s.y,-28);
  go(q,0);settle(q,180);assert.equal(q.s.y,-56);
  go(q,80);settle(q,180);assert.equal(q.s.y,-84);
  go(q,176);settle(q,180);assert.equal(q.s.y,-92);examine(q);
  go(q,80,{jump:false});q.step({down:true},160);
  assert.equal(q.s.y,0);
  go(q,-176,{jump:false});assert.equal(q.s.y,0);
});

test('137: cross the lava on ledges, inspect the chamber and return without damage',()=>{
  const q=scene(137);
  for(const x of [-80,-4,72,184]) {go(q,x);settle(q,180);}
  assert.equal(q.s.y,-8);examine(q);
  for(const x of [72,-4,-80,-176]) {go(q,x);settle(q,180);}
  assert.equal(q.s.y,0);assert.equal(q.g.h.hp,100);
});

test('137: lava uses immediate five HP contact and half-second repeats; jumping back to a ledge ends damage',()=>{
  const q=scene(137);
  // Place at a midair point reachable by stepping from the first ledge.
  q.s.x=-40;q.s.y=16;q.s.vy=0;q.s.grounded=false;
  for(let i=0;i<120&&q.g.h.hp===100;i++)q.step();
  assert.equal(q.g.h.hp,95);
  q.step({},61);assert.equal(q.g.h.hp,90);
  go(q,-80);settle(q,90);
  assert.equal(q.s.y,0);
  const hp=q.g.h.hp;q.step({},120);assert.equal(q.g.h.hp,hp);
});

test('room state serializes, all four rooms draw art, bounded input cannot walk beyond the walls',()=>{
  for(const room of [130,134,135,137]) {
    const q=scene(room),b=new Screen();
    drawPlatformRoom(b,q.s,1);
    assert.ok(b.data.some(v=>v!==0));
    assert.equal(typeof platformPrompt(q.s),'string');
    assert.deepEqual(JSON.parse(JSON.stringify(q.s)),q.s);
    q.step({left:true},600);assert.ok(q.s.x>=-218);
    assert.equal(q.g.h.hp,100);
  }
  assert.equal(platformPrompt({portal:{room:999}}),null);
});

test('temple water uses the world grid and shared air capacity with fourfold recovery in air',()=>{
  const q=scene(130),w=platformWater(q.s);
  assert.equal(w.cells.get('0,32')?.[0],0);
  assert.equal(w.cells.has('-128,0'),false);
  q.s.x=0;q.s.y=64;q.s.vy=0;
  q.step({},120);assert.ok(Math.abs(q.g.h.airSeconds-11)<1e-6);
  q.s.x=-176;q.s.y=0;q.s.vy=0;q.step({},30);
  assert.equal(q.g.h.airSeconds,12);
  assert.equal(platformWater({portal:{room:137}}).cells.size,0);
});

test('130: one W press followed by held up swims out onto the right bank',()=>{
  const q=scene(130);
  go(q,-96,{down:true,jump:false});go(q,96,{down:true,jump:false});
  q.step({up:true,jump:true},1);
  for(let i=0;i<150 && q.s.y>0;i++)q.step({up:true});
  for(let i=0;i<180&&q.s.x<180;i++)q.step({up:true,right:true});
  settle(q);
  assert.ok(q.s.x>=178);assert.equal(q.s.y,-24);
});

test('all platform prompts fit 48 characters and lava respects the existing fractional barrier',()=>{
  for(const room of [130,134,135,137]) {
    const {s}=scene(room);
    assert.ok(platformPrompt(s).length<=48);
  }
  const q=scene(137);q.g.h.barrier=1;
  q.s.x=-40;q.s.y=48;q.s.vy=0;
  q.step();assert.equal(q.g.h.hp,98);
  q.step({},60);assert.equal(q.g.h.hp,95);
});

test('entering each room replaces the entire previous frame',()=>{
  for(const room of [130,134,135,137])for(const [w,h] of [[512,288],[720,405]]){
    const screens=[0xffff00ff,0xff00ffff].map(color=>{
      const b=new Screen(w,h);
      b.data.fill(color);
      drawPlatformRoom(b,scene(room).s,0);
      return b;
    });
    assert.deepEqual(screens[0].data,screens[1].data);
  }
});
