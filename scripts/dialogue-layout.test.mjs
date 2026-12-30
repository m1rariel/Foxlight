import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen } from '../game/art.js';
import { hud, includes } from '../game/ui.js';
import { interfaceLayer } from '../game/ui-scale.js';
import { createGame } from '../game/world.js';
import { chapters, roles } from '../game/resident-journal.js';
import { dialogueView } from '../game/dialogue.js';

const create=()=>createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:9});
const scales=[80,90,100];
const sizes=[[512,288],[513,291]];

function expectedTargets(view,book) {
  const ids=['talk-close'];
  if(book) {
    if(view.count>1)ids.push('talk-prev','talk-next');
  } else {
    if(view.service)ids.push('talk-service');
    if(view.choices)ids.push(...view.choices.map((_,i)=>'talk-answer:'+i));
    else if(view.primary)ids.push('talk-main');
  }
  return ids.sort();
}
function render(g,mode,extra,scale,w,h) {
  const b=new Screen(w,h),app={mode,scale,px:-1,py:-1,...extra};
  interfaceLayer()(b,app,layer=>hud(layer,g,0,app));
  return {b,app};
}
function targets(g,mode,extra,context) {
  const view=dialogueView(g,{mode,...extra});
  const ids=expectedTargets(view,mode==='resident-book');
  for(const scale of scales)for(const [w,h] of sizes) {
    const {b,app}=render(g,mode,extra,scale,w,h);
    const label=`${context}, ${mode}, ${scale}%, ${w}x${h}`;
    assert.deepEqual(app.hits.map(hit=>hit.id).sort(),ids,label+' preserves action ids');
    for(const [i,hit] of app.hits.entries()) {
      assert.ok([hit.x,hit.y,hit.w,hit.h].every(Number.isInteger),label+' integer target '+hit.id);
      assert.ok(hit.w>0 && hit.h>0,label+' nonempty target '+hit.id);
      assert.ok(hit.x>=0 && hit.y>=0 && hit.x+hit.w<=w && hit.y+hit.h<=h,
        label+' target in bounds '+hit.id);
      if(mode==='dialogue' && (hit.id==='talk-main' || hit.id.startsWith('talk-answer:')))
        assert.ok(hit.y>=h/2,label+' main action stays in the lower conversation panel');
      const x=Math.floor(hit.x+hit.w/2),y=Math.floor(hit.y+hit.h/2);
      assert.equal(app.hits.find(candidate=>includes(candidate,x,y))?.id,hit.id,
        label+' independently clickable '+hit.id);
      for(const other of app.hits.slice(i+1))
        assert.ok(hit.x+hit.w<=other.x || other.x+other.w<=hit.x ||
          hit.y+hit.h<=other.y || other.y+other.h<=hit.y,
        label+' overlapping targets '+hit.id+' / '+other.id);
    }
    assert.ok(b.data.some(pixel=>pixel!==0),label+' paints the real Screen');
    assert.equal(app.px,-1,label+' restores pointer x after scaling');
    assert.equal(app.py,-1,label+' restores pointer y after scaling');
  }
}

test('dialogue and resident book retain bounded, separate action targets for all 66 chapters at every UI scale',()=>{
  const g=create();
  assert.equal(roles.length,11);
  for(const role of roles)g.residentJournal[role]={step:0,accepted:false,marks:0};
  let count=0;
  for(const [index,role] of roles.entries()) {
    assert.equal(chapters(g,role).length,6,role);
    for(const [step,[title]] of chapters(g,role).entries()) {
      for(const accepted of [false,true]) {
        g.residentJournal[role]={step,accepted,marks:0};
        const context=role+' / '+title+' / accepted='+accepted;
        targets(g,'dialogue',{talk:{role,greetings:[]}},context);
        targets(g,'resident-book',{residentIndex:index},context);
      }
      count++;
    }
    g.residentJournal[role]={step:0,accepted:false,marks:0};
  }
  assert.equal(count,66);
});

test('empty and single-resident books omit unavailable page targets at every UI scale',()=>{
  const g=create();
  assert.deepEqual(g.residentJournal,{});
  targets(g,'resident-book',{},'empty book');
  g.residentJournal[roles[0]]={step:0,accepted:false,marks:0};
  targets(g,'resident-book',{residentIndex:0},'one resident');
});

test('greetings, replies, notices, services and completed conversations keep their original action targets',()=>{
  const g=create();
  for(const role of roles) {
    const list=chapters(g,role);
    g.residentJournal[role]={step:0,accepted:false,marks:0};
    targets(g,'dialogue',{talk:{role,greetings:[{sender:roles[0],line:'Ответ для друга.'}]}},role+' greeting');
    g.residentJournal[role]={step:1,accepted:false,marks:0};
    targets(g,'dialogue',{talk:{role,greetings:[],reply:list[0][3]}},role+' reply');
    const question=list.findIndex(([, ,goal])=>goal.choices);
    if(question>=0) {
      g.residentJournal[role]={step:question,accepted:true,marks:0};
      targets(g,'dialogue',{talk:{role,greetings:[],notice:'Не совсем. Попробуй ещё раз.'}},role+' wrong answer');
    }
    g.residentJournal[role]={step:list.length,accepted:false,marks:0};
    targets(g,'dialogue',{talk:{role,greetings:[]}},role+' completed with service');
    targets(g,'dialogue',{talk:{role,greetings:[],reply:list.at(-1)[3],moved:true}},role+' moved');
  }
});
