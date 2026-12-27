import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen, c } from '../game/art.js';
import { drawVenom } from '../game/desert-venom.js';
import { drawShots, shoot } from '../game/jungle-shots.js';
import { mobPose } from '../game/mob-ai.js';
import { drawMimic } from '../game/desert-mimic.js';
import { drawGrab, drawHowl } from '../game/mob-attack-art.js';
import { drawArmor } from '../game/jungle-armor.js';
import { drawEliteCreature } from '../game/elite-art.js';
import { attackLayer } from '../game/scorpion-tail.js';

const x=96,feet=80;

for(const dir of [-1,1]) for(const giant of [false,true]) {
  const size=giant?1.5:1,modifiers=giant?['giant']:[];
  test(`cobra mouth and ballistic origin, size ${size}, facing ${dir}`,()=>{
    for(const move of ['feint','lunge','spit']) {
      const ai={dir,state:'warning',venomMove:move,windup:.85};
      const m={id:'cobra',x,y:feet,hp:3,maxHp:3,dir,modifiers,ai,warning:true};
      let distance=Infinity;
      for(let i=0;i<12;i++) {
        const t=(i+.5)/12;
        ai.time=t*ai.windup;
        const body=paint(b=>drawEliteCreature(b,m,mobPose(m,0),x,feet,0,attackLayer(m)));
        const roots=[];
        drawVenom({line:(u,v)=>roots.push([u,v]),oval:(u,v)=>roots.push([u,v]),r(){}},m,x,feet);
        if(move==='spit') {
          const remaining=Math.hypot(roots[0][0]-x,roots[0][1]-feet+14);
          if(t>.65) assert.ok(remaining<distance,'drop approaches release on frame '+i);
          distance=remaining;
          if(t>.65) continue;
        }
        // Read the jaw from the composited sprite, including the mirror,
        // enlarged pixels and the short tongue in the first four PNG frames.
        const [u,v]=roots[0];
        const touchesJaw=(u,v)=>[-1,0,1].some(dx=>[-1,0,1].some(dy=>body[(v+dy)*192+u+dx]===c('ffd685')));
        assert.ok(touchesJaw(u,v),`${move} frame ${i} at ${u},${v}`);
        if(move==='lunge') assert.ok(roots.some(([a,b])=>Math.abs(a-u)>=4 && b===v && touchesJaw(a,b)));
      }
      if(move==='spit') {
        ai.time=ai.windup-1/120;
        const charged=paint(b=>drawVenom(b,m,x,feet));
        const g={};
        shoot(g,m,'venom',x+dir*90,feet-16);
        assert.deepEqual([g.enemyShots[0].x,g.enemyShots[0].y],[x,feet-14]);
        assert.deepEqual(charged,paint(b=>drawShots(b,g,0)));
      }
    }
  });

  test(`mimic mouth follows the cast and hold without moving the target, size ${size}, facing ${dir}`,()=>{
    const ai={dir,state:'attack',mimicMove:'tongue',duration:.2};
    const m={id:'mimic',awake:true,hp:15,maxHp:15,dir,modifiers,ai,attacking:true};
    const b=new Screen(320,100),center=160;
    const roots=[],ends=[];
    b.line=(u,v,a,z,color)=>{if(color==='391e39') roots.push([u,v]);};
    b.oval=(u,v,rx,ry,color)=>{if(color==='8e3856') ends.push([u,v]);};
    for(let i=0;i<12;i++) {
      roots.length=0;ends.length=0;
      ai.time=(i+.5)*ai.duration/12;
      drawMimic(b,m,center,feet,0);
      assert.deepEqual(ends[0],[center+dir*Math.round(112*Math.min(1,ai.time/.12)),feet-10]);
      const full=paint(b=>drawEliteCreature(b,m,mobPose(m,0),x,feet,0,false));
      const y=roots[0][1],u=x-(dir<0?1:0);
      if(i<8) assert.ok([-1,0,1].some(dy=>full[(y+dy)*192+u]===c('c73761')),'cast frame '+i);
      else assert.ok(y<=feet-12*size,'closing lid');
    }
    roots.length=0;ends.length=0;
    m.attacking=false;ai.state='recover';
    drawGrab(b,center,feet,center+dir*45,feet-23,.2,m);
    assert.deepEqual(roots[0],[center,feet-14*size]);
    assert.deepEqual(ends[0],[center+dir*45,feet-23]);
  });

  test(`mimic bar clears the open lid through camera offsets, size ${size}, facing ${dir}`,()=>{
    const ai={dir,state:'attack',mimicMove:'tongue',duration:.2};
    const m={id:'mimic',awake:true,hp:12,maxHp:15,dir,modifiers,ai,attacking:true};
    const body=new Screen(192,128),overlay=new Screen(192,128);
    for(const offset of [-8,11]) for(let i=0;i<12;i++) {
      ai.time=(i+.5)*ai.duration/12;
      body.data.fill(0);overlay.data.fill(0);
      body.offsetY=overlay.offsetY=offset;
      drawEliteCreature(body,m,mobPose(m,0),x,100,0,attackLayer(m));
      drawMimic(overlay,m,x,100,0);
      const top=Math.floor(overlay.data.indexOf(c('351e32'))/overlay.w);
      assert.equal(top,100+offset-54*size);
      const head=Math.floor(body.data.findIndex(Boolean)/body.w);
      assert.ok(top+6<head,'bar leaves a gap above the lid at frame '+i);
    }
  });
}
function paint(draw) {
  const b=new Screen(192,96);
  draw(b);
  return b.data;
}
function connected(b,root) {
  assert.ok(b[root]);
  const seen=new Set([root]);
  for(const j of seen) for(const offset of [-193,-192,-191,-1,1,191,192,193]) {
    if(b[j+offset]) seen.add(j+offset);
  }
  return seen;
}

for(const d of [-1,1]) {
  test('scorpion keeps a continuous armoured silhouette between keys, facing '+d,()=>{
    for(const [move,heavy] of [['sting',false],['sting',true],['arc',false]]) {
      for(const state of ['warning','attack','recover']) {
        const end=state==='recover'?(heavy?1.3:.36):1;
        for(let i=0;i<24;i++) {
          const ai={venomMove:move,venomHeavy:heavy,dir:d,time:end*i/24,state,windup:1,duration:1,
            tailReleased:true,stuck:heavy && state==='recover'};
          const m={id:'scorpion',hp:4,warning:state==='warning',attacking:state==='attack',ai};
          const b=paint(b=>drawVenom(b,m,x,feet));
          const root=x-12*d+(feet-13)*192;
          const seen=connected(b,root);
          const tip=b.indexOf(c(move==='arc' && m.warning && b.includes(c('b4ea39'))?'b4ea39':'fff6d8'));
          assert.ok(b[root] && seen.has(tip),[move,heavy,state,i].join('/'));
        }
      }
    }
  });

  test('pincers reach the active edge and a successful grab draws only the attached claw, facing '+d,()=>{
    const m={id:'crab',hp:3,attacking:true,ai:{dir:d,move:'grab',time:.1,duration:.32}};
    const draw=grab=>paint(b=>drawArmor(b,m,x,feet,0,{h:{grab}}));
    for(const [move,reach] of [['claw',42],['grab',25]]) {
      m.ai.move=move;
      const active=draw(null);
      const offsets=[...active.keys()].filter(i=>active[i]).map(i=>(i%192-x)*d);
      assert.equal(Math.max(...offsets),reach);
    }
    assert.ok(!draw({mob:m}).some(Boolean));
    const scorpion=paint(b=>drawVenom(b,{...m,id:'scorpion',ai:{...m.ai,venomMove:'claw'}},x,feet));
    for(const side of [-1,1]) {
      const arm=connected(scorpion,x+7*d+(feet-14+side*3)*192);
      assert.ok(arm.has(x+40*d+(feet-15+side*5)*192));
    }
  });

  test('venom beads follow the previous ballistic positions only after launch, facing '+d,()=>{
    for(const gravity of [0,520]) {
      const p={kind:gravity?'venomArc':'venom',x:420,y:50,vx:160*d,vy:-80,gravity,life:gravity?1.4:3};
      const draw=()=>paint(b=>drawShots(b,{enemyShots:[p]},420-x));
      const start=draw();
      assert.ok(start.includes(c('ffffb2')));
      for(let i=0;i<start.length;i++) if(start[i]) assert.ok(Math.abs(i%192-x)<=4);
      p.life-=.15;
      const before={...p},trail=draw();
      for(const dt of [.032,.064,.096]) {
        const u=x-Math.round(p.vx*dt),v=Math.round(50-p.vy*dt+gravity*dt*dt/2);
        assert.ok(trail[v*192+u]);
      }
      assert.ok(!trail.includes(c('6d9436')));
      assert.deepEqual(p,before);
      assert.deepEqual(draw(),trail);
    }
  });

  test('sand, pincer, cobra and grabs retain distinct silhouettes, facing '+d,()=>{
    const venom=(id,move,hiddenSand=false)=>paint(b=>drawVenom(b,{
      id,hp:3,warning:true,ai:{dir:d,hiddenSand,venomMove:move,windup:1,time:.6}
    },x,feet));
    const buried=venom('scorpion','sting',true),claw=venom('scorpion','claw');
    assert.ok(buried.includes(c('167270')) && buried.includes(c('fff6d8')));
    assert.ok(claw.includes(c('ffd276')) && !claw.includes(c('e5b851')));
    assert.ok(venom('cobra','lunge').includes(c('fff6d8')));
    assert.ok(venom('cobra','feint').includes(c('ff8a88')));
    assert.ok(venom('cobra','spit').includes(c('b4ea39')));
    for(const [id,color] of [['crab','ffd276'],['mimic','eb7887'],['leech','57bbaa']]) {
      const u=x+d*64,v=feet-24;
      const link=paint(b=>drawGrab(b,x,feet,u,v,.1,{id}));
      assert.ok(link.includes(c(color)) && link[v*192+u]);
    }
  });
}

test('a howl travels outwards and clears at the end of its timer',()=>{
  const draw=t=>paint(b=>drawHowl(b,x,feet,t,.8));
  assert.notDeepEqual(draw(.05),draw(.16));
  assert.ok(draw(.79).some(Boolean));
  assert.ok(!draw(.8).some(Boolean));
});

test('a moving tongue or claw replaces its sprite counterpart only during the matching action',()=>{
  for(const [id,ai,state,seconds,ink] of [
    ['cobra',{venomMove:'feint'},'tell',0,'fd5575'],
    ['mimic',{mimicMove:'tongue'},'attack',.125,'e94766'],
    ['crab',{move:'grab'},'attack',.125,null],
  ]) {
    const m={id,hp:3,dir:1,ai,warning:state==='tell',attacking:state==='attack'};
    const pose={state,seconds};
    const sprite=layer=>paint(b=>drawEliteCreature(b,m,pose,x,feet,0,layer));
    const layer=attackLayer(m),full=sprite(false),split=sprite(layer);
    assert.notDeepEqual(full,split,id);
    if(ink) assert.ok(full.includes(c(ink)) && !split.includes(c(ink)),id);
    else assert.ok(full.some((pixel,i)=>pixel && i%192>x+25) && !split.some((pixel,i)=>pixel && i%192>x+25));
    for(const key of ['stun','freeze','respawn']) assert.equal(attackLayer({...m,[key]:1}),false);
    m.attacking=m.warning=false;
    assert.equal(attackLayer(m),false);
    if(id!=='cobra') assert.equal(attackLayer(m,m),layer);
    assert.deepEqual(sprite(attackLayer(m)),full);
  }
});
