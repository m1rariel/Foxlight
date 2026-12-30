import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen } from '../game/art.js';
import { RECIPES } from '../game/craft.js';
import { chapters, guideLesson } from '../game/guide-pages.js';
import { guideAction } from '../game/guide-ui.js';
import { createGuide, guideModes, guideRecipe } from '../game/guide.js';
import { width } from '../game/type.js';
import { hud, includes } from '../game/ui.js';
import { interfaceLayer } from '../game/ui-scale.js';
import { createGame, snapshot } from '../game/world.js';
import { renderer } from '../game/render.js';
import { session } from '../game/session.js';

const pages=chapters.flatMap(([,ids])=>ids);
const world=()=>{
  const g=createGame(null,'fox',{size:'small',seed:42,generatorVersion:9});
  g.guide=createGuide();
  return g;
};

test('#628 · all 41 lessons fit in four lines, including context changes',()=>{
  const g=world();
  assert.equal(new Set(pages).size,41);
  function check(id) {
    const lesson=guideLesson(g,id);
    assert.ok(width(lesson.title)<=114,id);
    const lines=lesson.body.split('\n');
    assert.ok(lines.length<=4,id);
    for (const line of lines) assert.ok(width(line)<=309,id+' '+line);
  }
  pages.forEach(check);
  g.keeperNoteRead=true;
  check('note');
  for (const axe of ['R064','R068','R072']) {
    g.guide.axe=axe;
    check('tree');
  }
  // A refusal at any station can select its recipe as the current lesson.
  for(const {id} of RECIPES) {
    assert.ok(width(guideRecipe(g,id).hint)<=309,id);
    g.knownRecipes.add(id);
    assert.ok(width(guideRecipe(g,id).hint)<=309,id);
  }
});

test('#628 · chapters, lessons, materials and modes have distinct hits at both UI scale limits',()=>{
  const g=world(),b=new Screen(),paint=interfaceLayer();
  g.lit=true;
  g.guide.tracked='R001';
  for (const scale of [80,100]) for (const fontHeight of [7,9]) {
    const app={mode:'guide',scale,fontHeight};
    const draw=()=>{
      paint(b,app,layer=>hud(layer,g,0,app));
      for (const hit of app.hits) {
        assert.ok(hit.x>=0 && hit.y>=0 && hit.x+hit.w<=b.w && hit.y+hit.h<=b.h,hit.id);
        const x=hit.x+Math.floor(hit.w/2),y=hit.y+Math.floor(hit.h/2);
        assert.equal(app.hits.filter(h=>includes(h,x,y)).length,1,hit.id);
      }
    };
    function press(id) {
      const hit=app.hits.find(h=>h.id==='guide:'+id);
      assert.ok(hit,id);
      assert.ok(guideAction(g,app,hit.id));
      draw();
    }
    draw();
    for (const [i,[,ids]] of chapters.entries()) {
      press('chapter:'+i);
      for (const id of ids) {
        press('page:'+id);
        assert.equal(app.guidePage,id);
        assert.ok(app.hits.some(h=>h.id==='guide:again'));
        if (i===4) assert.ok(app.hits.some(h=>h.id==='guide:path:'+id));
      }
    }
    press('tracked');
    assert.ok(!app.hits.some(h=>h.id==='guide:again'));
    for (const mode of Object.keys(guideModes)) {
      press('mode:'+mode);
      assert.equal(g.guide.mode,mode);
      assert.equal(app.hits.some(h=>h.id==='guide:track:R001'),mode!=='off');
    }
    press('mode:novice');
  }
});

test('#628 · arrow navigation wraps and exits material tracking without losing the recipe',()=>{
  const g=world(),app={mode:'guide',guidePage:'note',guideTracking:true,guideMessage:'test'};
  g.guide.tracked='R001';
  const navigate=dir=>assert.ok(guideAction(g,app,'guide:nav:Arrow'+dir));
  navigate('Up');
  assert.equal(app.guidePage,'cast');
  assert.equal(app.guideTracking,false);
  assert.equal(app.guideMessage,'');
  navigate('Down');
  assert.equal(app.guidePage,'note');
  navigate('Left');
  assert.equal(app.guidePage,'workshop');
  navigate('Right');
  assert.equal(app.guidePage,'note');
  assert.equal(g.guide.tracked,'R001');
});

test('#628 · the in-game guide accepts keyboard and pointer input at 80% and 100% with tall text',()=>{
  for (const scale of [80,100]) {
    const files=new Map([['foxlight.world.v2',JSON.stringify(snapshot(world()))]]);
    const render=renderer();
    let app,clock=0;
    const play=session({
      storage:{probe(){},getItem:key=>files.get(key),setItem:(key,value)=>files.set(key,value)},
      sound:{play(){},enable(){}},
      draw(g,state,w,h) {
        app=state;
        Object.assign(app,{scale,fontHeight:9});
        return render(g,app,w,h);
      },
    });
    const frame=()=>play.frame(clock+=20,512,288);
    const key=k=>{play.keyDown(k);play.release(k);frame();};
    frame();
    key('KeyQ');
    key('KeyG');
    assert.equal(app.mode,'guide');
    key('ArrowRight');
    assert.equal(app.guidePage,'move');
    key('ArrowDown');
    assert.equal(app.guidePage,'equip');
    const hit=app.hits.find(h=>h.id==='guide:page:fight');
    const x=Math.floor(hit.x+hit.w/2),y=Math.floor(hit.y+hit.h/2);
    assert.equal(play.point(x,y).id,hit.id);
    play.pointerDown('mouse',x,y,false,false);
    play.release('mouse');
    frame();
    assert.equal(app.guidePage,'fight');
    key('Escape');
    assert.equal(app.mode,'quest');
  }
});
