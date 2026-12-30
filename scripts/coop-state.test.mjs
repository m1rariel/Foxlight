import test from 'node:test';
import assert from 'node:assert/strict';
import {W,H} from '../game/art.js';
import {createGame,STEP,tick} from '../game/world.js';
import {guestView} from '../game/coop-player.js';
import {clientView,hostView,stateDecoder,stateEncoder} from '../game/coop-state.js';
import {encodeFrame} from '../game/coop-frame.js';
import {renderer} from '../game/render.js';
import {mine,place} from '../game/grid.js';
import {rareEvents} from '../game/rare-event.js';

const app=()=>({mode:'play',px:-1,py:-1,hits:[],persistence:true});
const generated={seed:42,size:'small',generatorVersion:9};

function room(spec,species='cat') {
  const host=createGame(null,'wolf',spec);
  host.used=true;
  const g=guestView(host,species);
  host.party=[host.h,g.h];
  host.guests=new Set([g]);
  return {g,host};
}

// Compare pixels directly, including camera rounding and overlay hit boxes.
// Keep a separate FOX1 baseline across both gameplay and menus.
function compare(g) {
  const view=hostView(),receive=clientView(),draw=renderer();
  const previous=new Uint32Array(W*H);
  const totals={fox1:0,fox2:0};
  function frame(options={},kind='S') {
    const ui={...app(),...options},reference={...ui};
    const expected=draw(g,reference);
    view.draw(g,ui);
    const packet=view.packet('jump');
    assert.ok(packet.startsWith(kind+'jump:'),packet.slice(0,45));
    const screen=receive(kind,packet.slice(6));
    assert.equal(screen.data.findIndex((pixel,i)=>pixel!==expected.data[i]),-1,'first differing pixel');
    assert.deepEqual(ui.hits,reference.hits);
    assert.equal(ui.cam,reference.cam);
    assert.equal(ui.viewTop,reference.viewTop);
    totals.fox1+=6+encodeFrame(expected.data,previous).length;
    totals.fox2+=Buffer.byteLength(packet);
    previous.set(expected.data);
    return packet;
  }
  return {view,frame,totals};
}

for(const spec of [null,generated])test('#618 · '+(spec?'v9':'legacy')+' guest renders the same moving world with less traffic',t=>{
  const {g,host}=room(spec),{frame,totals}=compare(g);
  for(let i=0;i<16;i++) {
    for(let j=0;j<4;j++) {
      tick(host,STEP);
      tick(g,STEP,{right:true});
    }
    frame();
  }
  t.diagnostic('16 frames including initial sync, bytes '+JSON.stringify(totals));
  assert.ok(totals.fox2<totals.fox1/2);
  const y=g.map.ground(320);
  assert.ok(mine(g.grid,320,y,'front',g.map.baseAt));
  frame({scale:90,px:219,py:170});
  assert.ok(place(g.grid,320,y,'stone','front',g.map.baseAt));
  frame({scale:80,px:128,py:65});
  g.rareCall={...rareEvents.shower,id:'shower',begins:0,ends:60,day:0};
  g.rareShower={day:0,landedAt:g.clock+.3,shards:[{x:320,y}]};
  frame();
  delete g.rareShower;
  delete g.rareCall;
  frame();
});

test('#618 · movement of one mob does not retransmit the pack or private records',()=>{
  const {g,host}=room(),{frame}=compare(g);
  const secret='not-a-public-pose';
  host.coopProfiles={[secret]:{inventory:host.pack}};
  host.coopId=secret;
  host.h.privateData=secret;
  host.h.action={tool:0,t:.1,target:{name:secret}};
  host.chests.push({id:1,x:184,y:208,slots:[{item:secret,count:1}]});
  const first=frame();
  assert.ok(!first.includes(secret));
  assert.equal(JSON.parse(first.slice(6))[1].party.length,1);
  host.slimes[2].x+=4;
  const patch=frame();
  assert.ok(patch.length<100);
  assert.ok(!patch.includes('home'));
  host.slimes.splice(0,1);
  host.party=[g.h];
  frame();
});

test('#618 · grab identity and rabbit senses survive sparse changes',()=>{
  const {g}=room(null,'rabbit'),{frame}=compare(g);
  const mob=g.slimes[2];
  g.h.grab={mob,remaining:1,jumps:1,hits:0};
  g.rabbitEffect={x:275,y:208,gravity:true,age:.25};
  g.rabbitPreview={cells:[{x:272,y:192}]};
  g.rabbitHeard=new Map([[mob,{angle:1,left:1}]]);
  frame();
  mob.x-=2;
  g.h.grab.jumps++;
  frame();
  g.h.grab=null;
  g.rabbitHeard=null;
  frame();
});

test('#618 · panels, cyclic references, oversized states and skipped draws keep independent baselines',()=>{
  const {g}=room(),{view,frame}=compare(g);
  frame();
  frame({mode:'pause'},'F');
  g.h.x+=14;
  view.draw(g,app()); // dropped for back pressure
  g.h.x+=15;
  frame();
  frame({mode:'pause'},'F');
  g.effects.push({id:'hit',x:260,y:205,t:.1});
  g.effects[0].owner=g.effects[0];
  frame({},'F');
  g.effects=[];
  g.fishingLog='z'.repeat(300001);
  frame({},'F');
  delete g.fishingLog;
  g.h.x-=20;
  frame();
});

test('#618 · malformed, out-of-order and oversized states cannot change the baseline',()=>{
  const {g}=room(),encode=stateEncoder(),decode=stateDecoder();
  const first=encode(g,app());
  decode(first);
  const bad=['{}',first,' '.repeat(300001),'[1,{"__proto__":{"leak":true}},[]]',
    '[1,{"cam":1e999},[]]','[1,{"t":2,"h":{"$d":{"constructor":{}}}},[]]',
    '[1,{"fishing":{"x":"1e100","y":0}},[]]'];
  for(const [patch,removed=[]] of [
    [{mapSpec:generated}],[{},['mapSpec']],[{},['h']],[{coopProfiles:{}}],[{ui:{scale:.001}}],
    [{party:Array(4).fill(g.h)}],[{party:[{}]}],[{grid:[]}],[{slimes:{$d:{99999:{}}}}],
    [{slimes:{$d:{length:0}}}],[{slimes:{$d:[]}}],[{h:{$d:{x:999999}}}],
    [{gear:{$map:['bad']}}],[{gear:{$set:1}}],[{gear:{$map:[],$set:[]}}]
  ])bad.push(JSON.stringify([1,patch,removed]));
  for(const line of bad)assert.throws(()=>decode(line),line.slice(0,65));
  assert.equal({}.leak,undefined);
  decode(encode(g,app()));
});

test('#617 · guest receives only their own remote chest bindings',async()=>{
  const {assignPersonal}=await import('../game/raccoon-talents.js');
  const host=createGame(null,'raccoon');
  const g=guestView(host,'raccoon');
  host.chests=[1,2].map(id=>({id,x:100*id,y:200,slots:[]}));
  assignPersonal(host,host.chests[0]);
  assignPersonal(g,host.chests[1]);
  const [,patch]=JSON.parse(stateEncoder()(g,app()));
  assert.deepEqual(patch.chests.map(c=>!!c.personal),[false,true]);
  assert.equal(host.chests[0].personal,true);
});

test('#621 · a guest sees all active guide buttons, then returns to state frames',()=>{
  const {g}=room(generated),{frame}=compare(g);
  frame();
  for(const mode of ['novice','standard']){
    g.guide.mode=mode;
    frame({scale:85,fontHeight:9},'F');
  }
  g.guide.mode='off';
  g.guide.marker={target:g.nodes[0],remaining:4};
  frame({},'F');
  g.guide.marker=null;
  frame();
});
