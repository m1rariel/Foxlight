import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen } from '../game/art.js';
import { plan,prepare,active,draw } from '../game/mini-grove.js';

const read={turn:2,last:'native',vx:0,still:0,air:0,pressure:0,miss:false};
const cases=[
  ['valley','tusk',26,0,-18,0],
  ['valley','furrow',88,0,88,24],
  ['mushroom','seed',80,0,43,0],
  ['mushroom','gills',64,24,64,0],
  ['jungle','briar',60,0,79,0],
  ['jungle','snare',56,0,56,28],
  ['crystal','halo',30,0,62,0],
  ['crystal','split',78,0,78,38],
];
// Isolate move selection and geometry from the controller. A full-height
// obstacle cuts a segment at the first face, independent of direction.
const tools={
  clamp:(v,a,b)=>Math.max(a,Math.min(v,b)),
  floorAt:()=>144,
  trace(g,p,dx,dy) {
    const wall=Number.isFinite(g.wall)&&(p.x-g.wall)*(p.x+dx-g.wall)<=0;
    const t=wall?(g.wall-p.x)/(dx||1):1;
    return {wall,end:{x:p.x+dx*t,y:p.y+dy*t}};
  },
  sight(g,x,y,h) {return !this.trace(g,{x,y},h.x-x,h.y-16-y).wall;},
  lineHits(h,p,q,r) {
    const n=Math.max(1,Math.ceil(Math.hypot(q.x-p.x,q.y-p.y)));
    for(let i=0;i<=n;i++) {
      const x=p.x+(q.x-p.x)*i/n,y=p.y+(q.y-p.y)*i/n;
      if(Math.abs(x-h.x)<=6+r&&y>=h.y-32-r&&y<=h.y+r)return true;
    }
    return false;
  },
};
function actor(biome,dir=1) {
  return {x:160,y:144,dir,biome,arena:{left:8,right:312}};
}
for(const [biome,kind,d,up,escape,jump] of cases) {
  test(kind+': committed tell, strike, counter, new cover and both directions',()=>{
    for(const dir of [-1,1]) {
      const m=actor(biome,dir),h={x:m.x+dir*d,y:m.y-up},g={h};
      const a={kind,startX:m.x,startY:m.y,targetX:h.x,targetY:m.y,points:[]};
      prepare(g,m,a,read,tools);
      assert.ok(a.name&&a.hint&&a.name.length+a.hint.length<=50);
      assert.ok(a.warning>=.46&&a.warning<=1&&a.active>=.18&&a.active<=1&&a.recovery>=.4&&a.recovery<=1);
      const frozen=JSON.stringify(a);
      function picture(live,t=.5) {
        const b=new Screen(320,180);
        draw(b,m,a,0,live,t,g,tools);
        return b.data;
      }
      const warning=picture(false),strike=picture(true);
      assert.ok(warning.some(Boolean)&&strike.some(Boolean));
      assert.notDeepEqual(warning,strike);
      const hit=()=>{
        const shot=structuredClone(a);
        return Array.from({length:121},(_,i)=>active(g,m,shot,i/120,a.active/120,tools)).some(Boolean);
      };
      assert.ok(hit(),'hero inside committed strike');
      g.wall=m.x+dir*13;
      assert.equal(hit(),false,'no hit through new cover');
      assert.deepEqual(picture(false),warning);
      delete g.wall;
      h.x=m.x+dir*escape;h.y=m.y-jump;
      assert.equal(hit(),false,'counter avoids whole strike');
      assert.deepEqual(picture(false),warning);
      assert.equal(JSON.stringify(a),frozen);
    }
  });
}

for(const [biome,kind] of [['valley','furrow'],['mushroom','seed']])
  test(kind+': placing or removing a wall behind the projectile cannot change its fate',()=>{
    for(const early of [false,true]) {
      const m=actor(biome),g={h:{x:256,y:144}};
      const a={kind,targetX:256,targetY:144,points:[]};
      prepare(g,m,a,read,tools);
      let hit=false;
      for(let i=0;i<=120;i++) {
        g.wall=(i<60)===early?192:null;
        if(active(g,m,a,i/120,a.active/120,tools))hit=true;
      }
      assert.equal(hit,!early);
      assert.equal(!!a.stopped,early);
    }
  });

test('grove tactics react to habits, respect arena edges and never repeat',()=>{
  for(const biome of ['valley','mushroom','jungle','crystal']) {
    const m=actor(biome),seen=new Set(),h={x:180,y:144};
    assert.equal(plan(m,h,{...read,turn:0}).kind,'native');
    for(const x of [8,100,180,236,312]) for(const vx of [-120,0,120])
      for(const air of [0,.9])for(const pressure of [0,.5]) {
        h.x=x;
        let last='native';
        for(let turn=1;turn<=4;turn++) {
          const p=plan(m,h,{...read,turn,last,vx,air,pressure,miss:turn%2===0});
          assert.ok(p.goal>=8&&p.goal<=312&&p.speed>0);
          assert.notEqual(p.kind,last);
          seen.add(p.kind);last=p.kind;
        }
      }
    assert.deepEqual(seen,new Set(['native',...cases.filter(c=>c[0]===biome).map(c=>c[1])]));
  }
});

test('a predicted spore landing stops at the arena edge even after a miss',()=>{
  const m=actor('mushroom'),h={x:302,y:144};
  const a={kind:'seed',targetX:h.x,targetY:h.y,points:[]};
  prepare({h},m,a,{...read,vx:130,miss:true},tools);
  assert.equal(a.points.at(-1).x,m.arena.right);
  assert.ok(a.points.every(p=>p.x<=m.arena.right));
});

test('pressure near the tusk threshold leads to one approach and a retreat, without jitter',()=>{
  for(const d of [48.5,49,49.5])for(const dir of [-1,1]) {
    const m=actor('valley',dir),h={x:m.x+dir*d,y:144};
    for(const [last,distance] of [['native',26],['tusk',72]]) {
      for(let i=0;i<120;i++) {
        const {goal,speed}=plan(m,h,{...read,last,pressure:.5});
        assert.equal(goal,h.x-dir*distance);
        m.x+=tools.clamp(goal-m.x,-speed/120,speed/120);
      }
      assert.equal(m.x,h.x-dir*distance);
    }
  }
});
