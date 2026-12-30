import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen } from '../game/art.js';
import { createGame, snapshot } from '../game/world.js';
import { createGuide, guideEvent } from '../game/guide.js';
import { session } from '../game/session.js';
import { renderer } from '../game/render.js';
import { hud } from '../game/ui.js';

function world() {
  const g=createGame(null,'fox',{size:'small',seed:42,generatorVersion:9});
  g.guide=createGuide();
  return g;
}

test('#627 · a visible tool lesson replaces only the same refusal, with a fallback when hidden',()=>{
  const g=world();
  guideEvent(g,'tree',{entity:{style:'green'}});
  g.clock=2;
  g.toastTime=1;
  g.recipeNotice=2;
  g.newRecipes=new Set(['R001']);
  function notice(toast) {
    g.toast=toast;
    const b=new Screen();
    hud(b,g,0,{mode:'play',viewTop:0});
    return Array.from({length:42},(_,i)=>b.data.slice((37+i)*512+196,(37+i)*512+312).some(Boolean)).some(Boolean);
  }
  assert.equal(notice('Нужен медный топор'),false);
  assert.equal(notice('Нет места'),true);
  for(const patch of [{collapsed:true},{collapsed:false,quiet:true},{quiet:false,mode:'off'}]) {
    Object.assign(g.guide,patch);
    assert.equal(notice('Нужен медный топор'),true);
  }
});

for(const scale of [80,100]) test('#627 · pause and profession navigation at '+scale+'% with tall text',()=>{
  const files=new Map([['foxlight.world.v2',JSON.stringify(snapshot(world()))]]);
  const render=renderer();
  let app,clock=0,writes=0;
  const play=session({
    storage:{probe(){},getItem:key=>files.get(key),setItem(key,value){writes++;files.set(key,value);}},
    sound:{play(){},enable(){}},
    draw(g,state,w,h) {
      app=state;
      Object.assign(app,{scale,fontHeight:9});
      return render(g,app,w,h);
    },
  });
  const frame=()=>play.frame(clock+=20,512,288);
  const key=k=>{play.keyDown(k);play.release(k);frame();};
  function click(id) {
    const h=app.hits.find(hit=>hit.id===id);
    assert.ok(h,id);
    play.pointerDown('mouse',h.x+h.w/2,h.y+h.h/2,false,false);
    play.release('mouse');
    frame();
  }
  frame();
  key('Escape');
  assert.equal(app.helpTab,0);
  assert.ok(!app.hits.some(h=>h.id==='pack'));
  key('ArrowLeft');
  assert.equal(app.helpTab,2);
  click('help:1');
  assert.equal(app.helpTab,1);
  click('quest');
  assert.equal(app.skillsOpen,false);
  click('skills');
  assert.equal(app.skillsOpen,true);
  key('Tab');
  assert.equal(app.skillsOpen,false);
  key('KeyG');
  assert.equal(app.mode,'guide');
  const before=writes;
  for(let i=0;i<20;i++)key('ArrowDown');
  click('guide:chapter:1');
  click('guide:page:fight');
  assert.equal(writes,before);
  click('guide:mode:off');
  assert.ok(writes>before);
  key('Escape');
  assert.equal(app.mode,'quest');
  click('help');
  assert.equal(app.helpTab,0);
  click('resume');
  assert.equal(app.mode,'play');
});

test('#627 · reading the lens leaves the entire message and the pack button visible',async()=>{
  const {readKeeperNote}=await import('../game/story.js');
  const {interfaceLayer}=await import('../game/ui-scale.js');
  const g=world();
  g.h.x=251;
  g.h.y=g.map.ground(251);
  g.toast=readKeeperNote(g);
  assert.match(g.toast,/древесина и искра/);
  for(const scale of [80,100]) for(const fontHeight of [7,9]) {
    const paint=(mode,time)=>{
      g.guide.mode=mode;
      g.toastTime=time;
      const b=new Screen(),app={mode:'play',scale,fontHeight,viewTop:0,px:-1,py:-1};
      interfaceLayer()(b,app,layer=>hud(layer,g,0,app));
      return {b,app};
    };
    const {b,app}=paint('novice',7);
    const baseline=paint('off',7).b;
    const plain=paint('off',0).b;
    const pack=app.hits.find(h=>h.id==='pack');
    for(let y=pack.y;y<pack.y+pack.h;y++) for(let x=pack.x;x<pack.x+pack.w;x++)
      assert.equal(b.data[y*b.w+x],plain.data[y*b.w+x]);
    for(let y=Math.ceil(42*scale/100);y<Math.floor(86*scale/100);y++)
      assert.deepEqual(b.data.slice(y*b.w,(y+1)*b.w),baseline.data.slice(y*b.w,(y+1)*b.w));
  }
});

test('#627 · the lens message keeps wolf and cat abilities visible',async()=>{
  const {readKeeperNote}=await import('../game/story.js');
  const {interfaceLayer}=await import('../game/ui-scale.js');
  for(const species of ['wolf','cat']) {
    const g=createGame(null,species,{size:'small',seed:42,generatorVersion:9});
    g.guide=createGuide();
    g.h.x=251;
    g.h.y=g.map.ground(251);
    if(species==='cat') g.h.shadow=3;
    g.toast=readKeeperNote(g);
    for(const scale of [80,85,90,95,100]) for(const fontHeight of [7,8,9]) {
      const paint=time=>{
        g.toastTime=time;
        const b=new Screen(),app={mode:'play',scale,fontHeight,viewTop:0,px:-1,py:-1};
        interfaceLayer()(b,app,layer=>hud(layer,g,0,app));
        return b;
      };
      const b=paint(7),plain=paint(0);
      for(let y=Math.round(42*scale/100);y<Math.round(66*scale/100);y++) {
        const end=(y+1)*b.w,start=end-Math.round(135*scale/100);
        assert.deepEqual(b.data.slice(start,end),plain.data.slice(start,end),species+' '+scale+' '+fontHeight);
      }
    }
  }
});
