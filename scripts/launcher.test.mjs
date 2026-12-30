import { session } from '../game/session.js';
import { saveWarning } from '../game/ui.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { text, width } from '../game/type.js';
import { launcher } from '../game/launcher.js';
import { createGame, snapshot, STEP } from '../game/world.js';
import { presets } from '../game/difficulty.js';
import { Screen } from '../game/art.js';
import { interfaceLayer } from '../game/ui-scale.js';
import { renderer } from '../game/render.js';
import { weatherAt } from '../game/weather.js';
import { loadWater } from '../game/water.js';

const valley='foxlight.valley.v1',world='foxlight.world.v2',last='foxlight.last.v1';
const spec={seed:42,size:'small',generatorVersion:9};
const legacy=JSON.stringify(snapshot(createGame()));
const modern=JSON.stringify(snapshot(createGame(undefined,'wolf',spec)));
function start(files=new Map(),scale=100,sound={play(){},enable(){}}) {
  let fail=false,now=0,reads=0;
  const slots=()=>[...files.keys()].filter(k=>k.startsWith('foxlight.slot.'));
  const play=launcher({storage:{slots,probe(){},getItem(k){reads++;return files.get(k);},
    createSlot(k,v){if(fail||files.has(k))return false;files.set(k,v);return true;},
    setItem(k,v){if(fail)throw Error('Disk full');files.set(k,v);}},
    sound,fullscreen(){}});
  function frame(){return play.frame(now+=40,512,288);}
  function click(x,y,id) {
    frame();
    const u=256+(x-256)*scale/100,v=144+(y-144)*scale/100;
    assert.equal(play.point(u,v)?.id,id);
    play.pointerDown(0,u,v,false,false);
    play.release(0,u,v);
  }
  return {play,files,slots,click,frame,key:play.keyDown,state:play.status,
    fail:v=>{fail=v;},reads:()=>reads,setScale:v=>{scale=v;}};
}

test('#259 #261 · two heroes on the same seed remain independent across exit and restart',()=>{
  const files=new Map([[valley,legacy],[world,modern]]);
  const p=start(files);
  for(const [index,name] of [[1,'Река'],[4,'Север']]) {
    assert.equal(p.state().mode,'title');
    p.click(380,190,'create');
    p.click(100,80,'name');
    p.key('Text',name);
    p.click(100,125,'seed');
    p.key('Digit4','4');p.key('Digit2','2');
    p.click(350,190,'abilities');
    p.key('Digit'+(index+1));p.key('Enter');
    p.click(120,205,'difficulty');
    p.key('Digit3');p.key('Escape');
    p.click(340,245,'launch');
    assert.equal(p.state().mode,'play');
    assert.equal(p.state().species,index===1?'cat':'rabbit');
    p.key('KeyD');p.frame();p.frame();p.play.blur();
    p.click(256,275,'worlds');
    const data=JSON.parse(files.get(files.get(last)));
    assert.equal(data.worldName,name);
    assert.deepEqual(data.mapSpec,spec);
    assert.equal(data.rules.mode,2);
  }
  assert.equal(p.slots().length,2);
  assert.equal(files.get(valley),legacy);
  assert.equal(files.get(world),modern);
  const next=start(files);
  next.key('Enter');
  assert.equal(next.state().species,'rabbit');
  next.key('Escape');
  next.click(256,275,'worlds');
  next.click(380,160,'library');
  next.click(120,110,'open:1');
  assert.equal(next.state().species,'cat');
  next.key('Escape');
  next.frame();
  assert.equal(next.play.point(350,230)?.id,'settings');
  next.click(350,230,'settings');
  next.key('Escape');
  assert.equal(next.state().mode,'help');
});

test('#261 · failed creation or exit keeps player in place and preserves other files',()=>{
  const p=start();
  p.key('Enter');p.fail(true);p.key('Enter');
  assert.equal(p.state().mode,'setup');
  assert.ok(p.state().error);
  assert.equal(p.slots().length,0);
  p.fail(false);p.key('Enter');
  assert.equal(p.state().mode,'play');
  p.fail(true);p.key('Escape');p.click(256,275,'worlds');
  assert.equal(p.state().mode,'help');
  assert.equal(p.state().persistence,false);
  p.fail(false);p.click(256,275,'worlds');
  assert.equal(p.state().mode,'title');
  assert.equal(p.slots().length,1);
});

test('#261 · weather, combat, sound and scale persist, including scaled pointer targets',()=>{
  const p=start();
  p.click(380,190,'settings');
  p.click(240,75,'scale');p.setScale(90);
  p.click(240,105,'weather');
  p.click(240,135,'mute');
  p.click(240,165,'combat');p.key('Digit1');p.key('Escape');
  p.click(240,75,'scale');p.setScale(80);
  p.click(90,245,'back');
  const next=start(p.files,80);
  assert.equal(next.state().weather,false);
  assert.equal(next.state().mute,true);
  assert.equal(next.state().scale,80);
  assert.equal(next.state().combatOptions.numbers,false);
  next.click(380,160,'create');
  next.click(350,245,'launch');
  next.key('Escape');
  next.click(256,275,'worlds');
  assert.equal(next.state().mode,'title');
});

test('#261 · current and old saves load separately and a dead world cannot replace them',()=>{
  const dead='foxlight.slot.'+'a'.repeat(32);
  const files=new Map([[valley,legacy],[world,modern],[dead,JSON.stringify({...JSON.parse(modern),fallen:true})],[last,dead]]);
  const p=start(files);
  p.key('Enter');
  assert.equal(p.state().species,'wolf');
  p.key('Escape');p.click(256,275,'worlds');
  p.click(380,160,'library');
  assert.equal(p.play.point(120,105),undefined);
  p.click(120,145,'open:2');
  assert.equal(p.state().species,'fox');
  assert.equal(JSON.parse(files.get(dead)).fallen,true);
});

test('#261 · reading 1000 slots only parses the current page',()=>{
  const files=new Map(Array.from({length:1000},(_,i)=>['foxlight.slot.'+i.toString(16).padStart(32,'0'),modern]));
  const p=start(files);
  p.click(380,160,'library');
  assert.ok(p.reads()<20);
  p.click(145,215,'next');p.click(100,75,'open:4');
  assert.equal(files.get(last),[...files.keys()][4]);
});

test('#261 · scaling preserves scenery exactly and maps every hit edge',()=>{
  const overlay=interfaceLayer();
  for(const [w,h] of [[512,288],[699,291],[513,385]])for(const scale of [80,90,100]){
    const b=new Screen(w,h);
    for(let i=0;i<b.data.length;i++)b.data[i]=i;
    const before=b.data.slice();
    const app={scale,hits:[],px:11,py:17};
    overlay(b,app,layer=>{app.hits=[{x:33,y:20,w:133,h:22}];});
    assert.deepEqual(b.data,before);
    const hit=app.hits[0];
    for(let x=0;x<w;x++) {
      const u=Math.floor((x+.5)*Math.round(w*100/scale)/w);
      assert.equal(x>=hit.x && x<hit.x+hit.w,u>=33 && u<166);
    }
  }
});

test('#261 · weather toggle only affects rendering',()=>{
  const g=createGame(),draw=renderer();
  for(let i=0;i<600&&!weatherAt(g.clock);i++)g.clock++;
  assert.ok(weatherAt(g.clock));
  const before=snapshot(g);
  const clear=draw(g,{mode:'play',weather:false}).data.slice();
  assert.notDeepEqual(draw(g,{mode:'play',weather:true}).data,clear);
  assert.deepEqual(snapshot(g),before);
});

test('#261 · broken JSON, incompatible terrain and empty inventory never mask a playable valley',()=>{
  const keys=Array.from('abcdef',c=>'foxlight.slot.'+c.repeat(32));
  const files=new Map([[valley,legacy],[last,keys[0]]]);
  files.set(keys[0],'{');
  for(const [i,patch] of [{mapSpec:{...spec,generatorVersion:999}},{grid:{version:2,chunks:{}}},{bag:[]},{crops:null},{bag:[-1,0,0,0]}].entries())
    files.set(keys[i+1],JSON.stringify({...JSON.parse(modern),...patch}));
  const originals=keys.map(k=>files.get(k));
  const p=start(files);
  p.key('Enter');
  assert.equal(p.state().species,'fox');
  p.play.save();
  assert.deepEqual(keys.map(k=>files.get(k)),originals);
});

test('#262 · paging reads only visible slots, reopening refreshes the directory and launch rechecks the file',()=>{
  const keys=Array.from({length:1000},(_,i)=>'foxlight.slot.'+i.toString(16).padStart(32,'0'));
  const files=new Map(keys.map(k=>[k,modern]));
  let scans=0,reads=0;
  const game=launcher({storage:{slots(){scans++;return [...files.keys()];},
    getItem(k){reads++;return files.get(k);},probe(){},setItem(){assert.fail('unexpected write');}},
    sound:{enable(){},play(){}},fullscreen(){}});
  const click=(x,y)=>{game.frame(1);game.pointerDown(0,x,y,false,false);game.release(0,x,y);};
  click(380,160);
  const initial=scans,opened=reads;
  for(let i=0;i<30;i++)game.wheel(-1);
  assert.equal(reads,opened);
  for(let i=0;i<249;i++)game.wheel(1);
  assert.equal(scans,initial);
  assert.equal(reads-opened,996);
  const end=reads;
  game.wheel(1);
  assert.equal(reads,end);
  files.delete(keys[996]);
  click(100,75);
  assert.equal(game.status().mode,'library');
  assert.ok(game.status().error);
  game.keyDown('Escape');
  files.clear();
  click(380,160);
  assert.ok(scans>initial);
  game.frame(2);
  assert.equal(game.point(100,75),undefined);
});

test('#267 · a different valid file read after creation cannot replace the selected hero',()=>{
  let created,raw;
  const writes=[];
  const play=launcher({storage:{slots:()=>[],probe(){},
    getItem:k=>k===created?raw:null,
    createSlot(k,v){
      created=k;
      raw=JSON.stringify({...JSON.parse(v),species:'rabbit'});
      return true;
    },
    setItem(k){writes.push(k);}},
    sound:{enable(){},play(){}},fullscreen(){}});
  play.keyDown('Enter');
  play.keyDown('Enter');
  assert.ok(created);
  assert.equal(play.status().mode,'setup');
  assert.ok(play.status().error);
  assert.deepEqual(writes,[]);
});

test('#267 · a first session and its reload produce the same frame and save after movement',()=>{
  const p=start();
  p.key('Enter');
  p.click(100,125,'seed');p.key('Text','42');
  p.key('Enter');
  p.key('Digit2');
  p.key('Enter');
  const q=start(new Map(p.files));
  q.key('Enter');
  assert.equal(p.state().species,'cat');
  assert.equal(q.state().species,'cat');
  for(const s of [p,q])s.key('KeyD');
  for(let i=0;i<6;i++)assert.deepEqual(p.frame(),q.frame());
  for(const s of [p,q])s.play.blur();
  const data=s=>JSON.parse(s.files.get(s.files.get(last)));
  assert.deepEqual(data(p),data(q));
});

test('#268 · two quick Escapes apply sound before resume and invalidate old pause buttons',()=>{
  let enabled;
  const p=start(new Map(),100,{enable(v){enabled=v;},play(){}});
  p.key('Enter');p.key('Enter');
  for(const mute of [true,false]){
    p.key('Escape');
    p.click(350,230,'settings');
    p.click(245,135,'mute');
    p.key('Escape');
    assert.equal(p.play.point(256,275),undefined);
    p.key('Escape');
    p.frame();
    assert.equal(p.state().mode,'play');
    assert.equal(p.state().mute,mute);
    assert.equal(enabled,!mute);
  }
});

test('#268 · changing scale and combat settings cannot activate buttons from the old layout',()=>{
  const p=start();
  p.key('Enter');p.key('Enter');p.key('Escape');
  p.click(350,230,'settings');
  p.click(245,75,'scale');p.setScale(90);
  p.click(245,165,'combat');p.key('Digit1');p.key('Escape');p.key('Escape');
  p.play.pointerDown(0,256,275,false,false);
  assert.equal(p.state().mode,'help');
  assert.equal(p.state().combatOptions.numbers,false);
  p.key('KeyC');p.key('Digit2');p.frame();
  assert.equal(p.state().combatOptions.numbers,false);
  assert.equal(p.state().combatOptions.bars,false);
  p.key('Escape');p.click(256,275,'worlds');
  assert.equal(p.state().mode,'title');
});

test('#270 · an unreadable slot hero never becomes a fox on blur, legacy valleys still load',()=>{
  const keys=Array.from('abcdef',c=>'foxlight.slot.'+c.repeat(32));
  const files=new Map([[valley,JSON.stringify({...JSON.parse(legacy),species:undefined})],[last,keys[0]]]);
  for(const [i,species] of [undefined,null,'future',{},['cat'],1].entries())
    files.set(keys[i],JSON.stringify({...JSON.parse(modern),species}));
  const originals=keys.map(k=>files.get(k));
  const p=start(files);
  p.click(380,160,'library');
  p.frame();
  assert.equal(p.play.point(100,75),undefined);
  p.key('Escape');p.key('Enter');p.play.blur();
  assert.equal(p.state().species,'fox');
  assert.equal(files.get(last),valley);
  assert.deepEqual(keys.map(k=>files.get(k)),originals);
});

test('#270 · the hero is rechecked when opening a previously valid entry',()=>{
  const k='foxlight.slot.'+'0'.repeat(32);
  const p=start(new Map([[k,modern],[valley,legacy]]));
  p.click(380,160,'library');
  const broken=JSON.stringify({...JSON.parse(modern),species:null});
  p.files.set(k,broken);
  p.click(100,75,'open:0');
  p.play.blur();
  assert.equal(p.state().mode,'library');
  assert.ok(p.state().error);
  assert.equal(p.files.get(k),broken);
  assert.equal(p.files.has(last),false);
});

test('#276 · malformed names on either page do not hide worlds or break the legacy valley',()=>{
  const keys=Array.from('abcde',c=>'foxlight.slot.'+c.repeat(32));
  const malformed={toString:42};
  const files=new Map(keys.map((k,i)=>[k,JSON.stringify({...JSON.parse(modern),
    worldName:[malformed,[],true,123,[malformed]][i]})]));
  files.set(valley,JSON.stringify({...JSON.parse(legacy),mapSpec:{size:malformed,seed:malformed}}));
  const original=new Map(files);
  const p=start(files);
  assert.equal(p.state().error,'');
  p.click(380,160,'library');
  p.click(145,215,'next');
  p.frame();
  assert.equal(p.play.point(100,75)?.id,'open:4');
  assert.equal(p.play.point(100,110)?.id,'open:5');
  assert.deepEqual(files,original);
  p.click(100,75,'open:4');
  assert.equal(p.state().species,'wolf');
  p.key('Escape');p.click(256,275,'worlds');
  p.click(380,160,'library');
  p.play.wheel(1);
  p.click(100,110,'open:5');
  assert.equal(p.state().species,'fox');
  assert.equal(files.get(keys[0]),original.get(keys[0]));
});

test('#277 · quit checks the active save even behind settings and can retry before leaving',()=>{
  const p=start();
  assert.equal(p.play.blur(),true);
  assert.equal(p.files.size,0);
  p.key('Enter');p.key('Enter');
  const id=p.slots()[0],before=p.files.get(id);
  p.key('KeyD');p.frame();p.frame();
  p.fail(true);
  assert.equal(p.play.blur(),false);
  assert.equal(p.state().mode,'help');
  assert.equal(p.files.get(id),before);
  p.click(350,230,'settings');
  assert.equal(p.play.blur(),false);
  assert.equal(p.state().mode,'settings');
  p.fail(false);
  assert.equal(p.play.blur(),true);
  assert.notEqual(p.files.get(id),before);
  assert.equal(p.slots().length,1);
});

test('#280 · pause names the active save across identical maps and keeps legacy files unnamed',()=>{
  const keys=['a','b'].map(c=>'foxlight.slot.'+c.repeat(32));
  const names=['Ш'.repeat(18),'Север'];
  function checkTitle(p,scale,name){
    p.key('Escape');
    const actual=new Uint32Array(p.frame().buffer);
    const expected=new Screen();
    interfaceLayer()(expected,{scale,hits:[]},b=>{
      assert.ok(width(name,2)<=281);
      text(b,name,Math.floor(b.w/2),Math.floor((b.h-288)/2)+40,'ffcb62',.5,2);
    },false);
    let matched=0;
    for(let i=0;i<actual.length;i++)if(expected.data[i]){
      assert.equal(actual[i],expected.data[i],name);
      matched++;
    }
    assert.ok(matched>0);
    p.click(256,275,'worlds');
  }
  for(const scale of [80,90,100]){
    const files=new Map([['foxlight.settings.v1',JSON.stringify({scale})],[valley,legacy],[world,modern]]);
    keys.forEach((k,i)=>files.set(k,JSON.stringify({...JSON.parse(modern),worldName:names[i]})));
    const p=start(files,scale);
    p.key('Enter');
    checkTitle(p,scale,names[0]);
    for(const [row,name] of [[1,names[1]],[2,'Прежний мир'],[3,'Лисья долина']]){
      p.click(380,160,'library');
      p.click(100,75+row*35,'open:'+row);
      checkTitle(p,scale,name);
    }
    for(const k of [world,valley])assert.equal(JSON.parse(files.get(k)).worldName,undefined);
  }
});

test('#283 · retrying a verified creation after a read or probe failure opens the first file',()=>{
  for(const reason of ['read','probe','mismatch']){
    let fail=true;
    const files=new Map(), slots=()=>[...files.keys()].filter(k=>k.startsWith('foxlight.slot.'));
    const p=launcher({storage:{slots,
      probe(){if(fail && reason==='probe')throw Error('offline');},
      getItem(k){
        if(fail && slots().includes(k)){
          if(reason==='read')throw Error('offline');
          if(reason==='mismatch')return modern;
        }
        return files.get(k);
      },
      setItem(k,v){files.set(k,v);},
      createSlot(k,v){files.set(k,v);return true;}},
      sound:{enable(){},play(){}},fullscreen(){}});
    p.keyDown('Enter');p.keyDown('Digit2');p.keyDown('Enter');
    const original=new Map(files);
    assert.equal(slots().length,1);
    p.keyDown('Enter');
    assert.equal(p.status().mode,'setup');
    assert.deepEqual(files,original);
    fail=false;p.keyDown('Enter');
    assert.equal(p.status().species,'cat');
    assert.equal(slots().length,1);
    assert.equal(files.get(last),slots()[0]);
    assert.equal(files.get(slots()[0]),original.get(slots()[0]));
  }
});

test('#284 · a failed last-world pointer cannot silently select a different hero',()=>{
  const keys=['a','b'].map(c=>'foxlight.slot.'+c.repeat(32));
  for(const recoverBeforeExit of [true,false]){
    let unavailable=false;
    const files=new class extends Map {
      set(k,v){
        if(unavailable && k===last)throw Error('Preference unavailable');
        return super.set(k,v);
      }
    }([[keys[0],modern],[keys[1],JSON.stringify({...JSON.parse(modern),species:'cat'})],[last,keys[0]]]);
    const p=start(files);
    unavailable=true;
    p.click(380,160,'library');p.click(130,105,'open:1');
    assert.equal(p.state().species,'cat');
    p.key('KeyD');p.frame();p.frame();p.key('Escape');
    assert.equal(p.state().persistence,true);
    if(recoverBeforeExit)unavailable=false;
    p.click(256,275,'worlds');
    assert.equal(p.state().mode,'title');
    assert.equal(!!p.state().error,!recoverBeforeExit);
    if(!recoverBeforeExit){
      assert.equal(files.get(last),keys[0]);
      p.key('Enter');
      assert.equal(p.state().species,'cat');
      unavailable=false;
      assert.equal(p.play.blur(),true);
    }
    assert.equal(files.get(last),keys[1]);
    assert.equal(files.get(keys[0]),modern);
    const q=start(files);q.key('Enter');
    assert.equal(q.state().species,'cat');
  }
});

test('#284 · quitting from the title retries the preference without reopening a world',()=>{
  let offline=false;
  const files=new class extends Map {
    set(k,v){
      if(offline && k===last)throw Error('Preference unavailable');
      return super.set(k,v);
    }
  }([[world,modern],[valley,legacy],[last,world]]);
  const p=start(files);
  offline=true;
  p.click(380,160,'library');p.click(130,105,'open:1');
  p.key('Escape');p.click(256,275,'worlds');
  assert.ok(p.state().error);
  const oldValley=files.get(valley);
  offline=false;
  assert.equal(p.play.blur(),true);
  assert.equal(files.get(last),valley);
  assert.equal(p.state().error,'');
  assert.equal(files.get(valley),oldValley);
  const q=start(files);q.key('Enter');
  assert.equal(q.state().species,'fox');
});

test('#285 · Tab follows mouse editing, Shift+Tab goes back, gameplay Tab still opens the pack',()=>{
  for(const scale of [80,90,100]){
    const p=start(new Map([['foxlight.settings.v1',JSON.stringify({scale})]]),scale);
    p.frame();p.key('Tab','',true);p.key('Enter');
    assert.equal(p.state().mode,'settings');
    p.key('Escape');p.key('Enter');
    p.click(100,80,'name');p.key('Text','Север');
    p.play.point(-1,-1);
    p.key('Tab');p.key('Enter');p.key('Text','42');
    p.key('Tab','',true);p.key('Enter');p.key('Text','Лист');
    p.click(350,245,'launch');
    const data=JSON.parse(p.files.get(p.slots()[0]));
    assert.equal(data.worldName,'Лист');
    assert.equal(data.mapSpec.seed,42);
    p.frame();p.key('Tab');
    assert.equal(p.state().mode,'pack');
  }
});

test('#287 · Enter opens the same available world with or without a rendered library frame',()=>{
  const keys=Array.from({length:6},(_,i)=>'foxlight.slot.'+String(i).padStart(32,'0'));
  for(const rendered of [false,true])for(const page of [0,1]) {
    const files=new Map(keys.map((k,i)=>[k,i===0?'{':i===4?JSON.stringify({...JSON.parse(modern),fallen:true}):modern]));
    const p=start(files);
    p.click(380,160,'library');
    if(page)p.play.wheel(1);
    const reads=p.reads();
    if(rendered)p.frame();
    p.key('Enter');
    assert.equal(p.state().mode,'play');
    assert.equal(files.get(last),keys[page*4+1]);
    assert.equal(p.slots().length,6);
    assert.ok(p.reads()-reads<6);
  }
  for(const files of [new Map(),new Map([[world,'{']])]){
    const p=start(files);
    p.click(380,134,'library');
    p.key('Enter');
    assert.equal(p.state().mode,'setup');
    assert.equal(p.slots().length,0);
  }
});

test('#288 · menu preferences are read once across repeated world openings',()=>{
  const counts=new Map();
  let saved=modern;
  const storage={probe(){},slots:()=>[],setItem(k,v){if(k===world)saved=v;},getItem(k){
    counts.set(k,(counts.get(k)||0)+1);
    if(k===world)return saved;
    if(k===valley+'.mute')return '1';
    if(k==='foxlight.combat.v1')return '{"bars":false}';
  }};
  const p=launcher({storage,sound:{play(){},enable(){}},fullscreen(){}});
  for(let i=0;i<2;i++){
    p.keyDown('Enter');
    assert.equal(p.status().mode,'play');
    assert.equal(p.status().mute,true);
    assert.equal(p.status().combatOptions.bars,false);
    p.keyDown('Escape');
    p.frame(100+i*100);
    p.pointerDown(0,256,275,false,false);
    assert.equal(p.status().mode,'title');
  }
  assert.equal(counts.get(valley+'.mute'),1);
  assert.equal(counts.get('foxlight.combat.v1'),1);
});

test('#288 · unreadable audio preferences do not disable direct session saves',()=>{
  const writes=[];
  const storage={probe(){},setItem(k){writes.push(k);},getItem(k){
    if(k===world)return modern;
    if(k===valley+'.mute')throw Error('Sound preferences unavailable');
    if(k==='foxlight.combat.v1')return '{"bars":false}';
  }};
  const p=session({storage,sound:{play(){},enable(){}},fullscreen(){}});
  assert.equal(p.status().combatOptions.bars,false);
  assert.equal(p.status().persistence,true);
  p.save();
  assert.deepEqual(writes,[world]);
});

test('#291 · one catalog refresh reads each visible file once and launch rechecks it',()=>{
  const keys=['a','b'].map(c=>'foxlight.slot.'+c.repeat(32));
  const files=new Map([[keys[0],'{'],[keys[1],modern],[world,modern],[valley,legacy]]);
  const reads=[];
  const storage={slots:()=>keys,probe(){},setItem(){assert.fail('wrong world');},
    getItem(k){if(files.has(k))reads.push(k);return files.get(k);}};
  const p=launcher({storage,sound:{play(){},enable(){}},fullscreen(){}});
  p.frame(1);
  reads.length=0;
  p.pointerDown(0,380,160,false,false);
  p.frame(2);
  assert.deepEqual(reads.slice().sort(),[...files.keys()].sort());
  files.set(keys[1],'{');
  p.keyDown('Enter');
  assert.equal(p.status().mode,'library');
  assert.ok(p.status().error);
  assert.deepEqual(reads.slice(4),[keys[1]]);
});

test('#292 · navigating before the next frame edits the name instead of creating a world',()=>{
  for(const scale of [80,90,100])for(const framed of [false,true]){
    const p=start(new Map([['foxlight.settings.v1',JSON.stringify({scale})]]),scale);
    p.frame();
    p.key('Enter');
    if(framed)p.frame();
    p.key('Tab');
    p.key('Enter');
    assert.equal(p.state().mode,'setup');
    assert.deepEqual(p.slots(),[]);
    p.key('Text','Север');
    p.key('Enter');
    p.click(350,245,'launch');
    assert.equal(JSON.parse(p.files.get(p.slots()[0])).worldName,'Север');
    p.key('Tab');
    assert.equal(p.state().mode,'pack');
  }
});

test('#292 · early keyboard navigation keeps stale mouse targets inactive',()=>{
  const p=start();
  p.key('Tab','',true);
  p.key('Enter');
  assert.equal(p.state().mode,'settings');
  p.key('ArrowRight');
  p.key('Enter');
  assert.equal(p.state().scale,90);
  p.key('Tab');
  p.key('Enter');
  assert.equal(p.state().weather,false);
  p.key('ArrowLeft');
  p.play.pointerDown(0,245,75,false,false);
  assert.equal(p.state().scale,90);
});

test('#291 · paging to older worlds reuses descriptions from the existence checks',()=>{
  const keys=Array.from('abcde',c=>'foxlight.slot.'+c.repeat(32));
  const files=new Map(keys.map(k=>[k,modern]));
  files.set(world,modern);
  files.set(valley,legacy);
  const reads=[];
  const storage={slots:()=>keys,probe(){},setItem(){},getItem(k){
    if(files.has(k))reads.push(k);
    return files.get(k);
  }};
  const p=launcher({storage,sound:{play(){},enable(){}},fullscreen(){}});
  p.frame(1);
  reads.length=0;
  p.pointerDown(0,380,160,false,false);
  p.wheel(1);
  p.wheel(-1);
  p.wheel(1);
  p.frame(2);
  assert.deepEqual(reads.slice().sort(),[...files.keys()].sort());
  p.pointerDown(0,120,145,false,false);
  assert.equal(p.status().mode,'play');
  assert.equal(reads.at(-1),valley);
  assert.equal(reads.length,files.size+1);
});

function preferenceFailure(scale=100){
  const files=new Map([[world,modern]]);
  const mute=valley+'.mute',combat='foxlight.combat.v1';
  const blocked=new Set([mute,combat]);
  const attempts=[];
  const set=files.set.bind(files);
  files.set=(k,v)=>{
    if(k===mute||k===combat)attempts.push(k);
    if(blocked.has(k))throw Error('Preference unavailable');
    return set(k,v);
  };
  files.set('foxlight.settings.v1',JSON.stringify({scale}));
  const p=start(files,scale);
  p.key('Enter');
  return {...p,blocked,attempts,mute,combat};
}

test('#294 · in-game preferences retry independently and keep the world writable',()=>{
  const p=preferenceFailure();
  p.key('KeyM');
  assert.equal(p.state().mute,true);
  assert.equal(p.state().persistence,true);
  p.key('Escape');
  p.key('KeyC');
  p.key('Digit1');
  p.key('Digit2');
  p.key('Escape');
  const warning=p.frame().slice();
  p.blocked.delete(p.mute);
  p.play.save();
  assert.equal(p.files.get(p.mute),'1');
  assert.equal(p.files.has(p.combat),false);
  assert.deepEqual(p.frame(),warning);
  p.blocked.clear();
  assert.equal(p.play.blur(),true);
  assert.notDeepEqual(p.frame(),warning);
  const next=start(p.files);
  assert.equal(next.state().mute,true);
  assert.equal(next.state().combatOptions.numbers,false);
  assert.equal(next.state().combatOptions.bars,false);
  const count=p.attempts.length;
  p.play.save();
  assert.equal(p.attempts.length,count);
});

test('#294 · a newer sound setting wins and a title quit retries outstanding preferences',()=>{
  for(const replace of [false,true]){
    const p=preferenceFailure();
    p.key('KeyM');
    p.key('Escape');
    p.click(256,275,'worlds');
    assert.equal(p.state().mode,'title');
    p.blocked.clear();
    if(replace){
      p.click(380,216,'settings');
      p.click(245,135,'mute');
      p.key('Escape');
    }
    const before=p.files.get(world);
    assert.equal(p.play.blur(),true);
    assert.equal(p.files.get(p.mute),replace?'0':'1');
    assert.equal(p.files.get(world),before);
  }
});

test('#294 · a world save failure takes priority over preferences on the HUD',()=>{
  const app={managed:true,preferenceWarning:'Сбой записи настроек',persistence:false};
  assert.equal(saveWarning(app),'Сбой записи · повторяем');
  app.persistence=true;
  assert.equal(saveWarning(app),app.preferenceWarning);
  app.preferenceWarning='';
  assert.equal(saveWarning(app),'');
});

test('#294 · preference recovery does not wait for the world file to become writable',()=>{
  const p=preferenceFailure();
  p.key('KeyM');
  p.key('Escape');
  p.key('KeyC');
  p.key('Digit1');
  p.key('Escape');
  const original=p.files.get(world);
  p.blocked.add(world);
  p.blocked.delete(p.mute);
  p.play.save();
  assert.equal(p.state().persistence,false);
  assert.equal(p.files.get(p.mute),'1');
  p.blocked.delete(p.combat);
  assert.equal(p.play.blur(),false);
  assert.equal(JSON.parse(p.files.get(p.combat)).numbers,false);
  assert.equal(p.files.get(world),original);
  const count=p.attempts.length;
  p.blocked.clear();
  assert.equal(p.play.blur(),true);
  assert.equal(p.attempts.length,count);
});

test('#297 · losing focus mid-field cannot change the chosen hero or create a world',()=>{
  for(const scale of [80,90,100])for(const keyboard of [true,false]){
    const p=start(new Map([['foxlight.settings.v1',JSON.stringify({scale})]]),scale);
    p.key('Enter');p.key('Digit2');
    if(keyboard){p.key('Tab');p.key('Enter');}else p.click(100,80,'name');
    p.key('Text','Сев');
    assert.equal(p.play.blur(),true);
    p.key('Text','ер');
    if(keyboard){p.key('Tab');p.key('Enter');}else p.click(120,125,'seed');
    p.key('Digit4','4');
    assert.equal(p.play.blur(),true);
    p.key('Digit5','5');
    p.key('Enter');
    assert.equal(p.state().mode,'setup');
    assert.deepEqual(p.slots(),[]);
    p.click(350,245,'launch');
    assert.equal(p.state().species,'cat');
    assert.equal(p.play.blur(),true);
    assert.equal(p.state().mode,'help');
    const data=JSON.parse(p.files.get(p.slots()[0]));
    assert.equal(data.worldName,'Север');
    assert.equal(data.mapSpec.seed,45);
    assert.equal(data.species,'cat');
  }
});

test('#298 · leaving a world rebuilds a changed directory and keeps the selected save isolated',()=>{
  const keys=Array.from('abcdef',c=>'foxlight.slot.'+c.repeat(32));
  const files=new Map(keys.slice(0,5).map((k,i)=>[k,JSON.stringify({...JSON.parse(modern),worldName:'Мир '+i})]));
  const p=start(files);
  p.click(380,160,'library');
  p.play.wheel(1);
  p.click(120,75,'open:4');
  p.key('Escape');
  p.click(350,230,'settings');
  p.key('Escape');
  files.delete(keys[0]);
  files.set(keys[5],JSON.stringify({...JSON.parse(modern),species:'rabbit',worldName:'Юг'}));
  const other=files.get(keys[5]);
  p.click(256,275,'worlds');
  assert.equal(files.get(keys[5]),other);
  assert.equal(JSON.parse(files.get(keys[4])).worldName,'Мир 4');
  p.click(380,160,'library');
  p.play.wheel(1);
  p.click(120,75,'open:4');
  assert.equal(p.state().species,'rabbit');
  assert.equal(files.get(last),keys[5]);
});

test('#300 · an unreadable directory offers retry and recovers the existing slot before Enter opens it',()=>{
  const slot='foxlight.slot.'+'c'.repeat(32);
  for(const mouse of [false,true]) {
    let unavailable=true,creates=0;
    const play=launcher({storage:{
      slots(){return unavailable?null:[slot];},
      getItem(k){return k===slot?modern:null;},probe(){},setItem(){},createSlot(){creates++;return false;},
    },sound:{play(){},enable(){}},fullscreen(){}});
    const enter=()=>play.keyDown('Enter');
    assert.match(play.status().error,/список миров/);
    enter();
    assert.equal(play.status().mode,'library');
    enter();
    assert.match(play.status().error,/список миров/);
    play.keyDown('Escape');
    assert.match(play.status().error,/список миров/);
    enter();
    play.frame(10);
    assert.equal(play.point(256,150)?.id,'retry');
    unavailable=false;
    if(mouse)play.pointerDown(0,256,150,false,false);
    else enter();
    assert.equal(play.status().mode,'library');
    assert.equal(play.status().error,'');
    play.frame(20);
    assert.equal(play.point(256,150),undefined);
    assert.equal(play.point(100,75)?.id,'open:0');
    enter();
    assert.equal(play.status().mode,'play');
    assert.equal(creates,0);
  }
});

test('#301 · opening parses the current file once and never loads a cached card',()=>{
  const slot='foxlight.slot.'+'b'.repeat(32);
  for(const [key,original] of [[valley,legacy],[world,modern],[slot,modern]]) {
    const p=start(new Map([[key,original]]));
    const updated=JSON.stringify({...JSON.parse(original),species:'cat'});
    p.files.set(key,updated);
    const parse=JSON.parse;
    let count=0;
    try {
      JSON.parse=(value,...args)=>{
        if(value===updated)count++;
        return parse(value,...args);
      };
      p.key('Enter');
    } finally { JSON.parse=parse; }
    assert.equal(count,1);
    assert.equal(p.state().mode,'library');
    assert.equal(p.files.get(key),updated);
    p.key('Enter');
    assert.equal(p.state().species,'cat');
    p.play.save();
    assert.equal(JSON.parse(p.files.get(key)).species,'cat');
  }
});

test('#304 · custom death rules remain visible before launch and on the saved card',()=>{
  function visible(p,label,x,y,color,align) {
    const expected=new Screen();
    text(expected,label,x,y,color,align);
    const pixels=new Uint32Array(p.frame().buffer);
    for(let i=512*y;i<512*(y+8);i++)if(expected.data[i])
      assert.equal(pixels[i],expected.data[i],label+' at '+i);
  }
  for(const permanent of [true,false]){
    const p=start();
    p.key('Enter');
    p.click(120,205,'difficulty');
    p.key(permanent?'Digit2':'Digit4');
    p.click(320,175,'rule-permanent');
    p.key('Escape');
    const outcome=permanent?'Без возрождения':'Возрождение';
    const loss=permanent?'Монеты 25% · Вещи остаются':'Монеты 100% · Всё переносимое';
    visible(p,'Потери при смерти · '+loss+' · '+outcome,256,212,permanent?'efb968':'fff0cc',.5);
    if(!permanent)visible(p,'Сундуки и ключ сохраняются · Огоньки Лиса и жизни Кота спасают от потерь',256,223,'a4beb9',.5);
    p.click(120,125,'seed');
    p.key('Text','42');p.key('Enter');p.key('Enter');
    assert.equal(p.state().mode,'play');
    p.key('Escape');p.click(256,275,'worlds');
    const raw=p.files.get(p.slots()[0]);
    assert.equal(JSON.parse(raw).rules.permanent,permanent);
    p.click(380,160,'library');
    visible(p,'Лис · Малый · 42 · '+(permanent?'Обычный':'Хардкор')+' · своё · '+outcome,58,77,'a4beb9',0);
    assert.equal(p.files.get(p.slots()[0]),raw);
  }
});

test('#306 · Mac commands follow the active world and never type in a draft or change state',()=>{
  const p=start();
  const commands=['KeyH','KeyQ','KeyB','KeyM','Minus','Equal','KeyN'];
  function check(mode,enabled=[]){
    const state=p.state(),files=new Map(p.files);
    assert.equal(state.mode,mode);
    assert.deepEqual(commands.filter(p.play.commandEnabled),enabled);
    assert.equal(p.play.commandEnabled('unrelated'),false);
    assert.deepEqual(p.state(),state);
    assert.deepEqual(p.files,files);
  }
  check('title');
  p.key('Enter');p.click(100,80,'name');p.key('Text','Север');
  check('setup');
  p.key('Enter');p.key('Enter');
  check('play',commands);
  p.key('Minus');check('blueprint',['Minus']);p.key('Minus');
  p.key('KeyB');check('pack',['KeyB']);p.key('KeyB');
  p.key('Escape');check('help',['KeyH','KeyQ','KeyM']);
  p.click(350,230,'settings');check('settings');
  p.key('Escape');p.click(256,275,'worlds');
  check('title');
  assert.equal(JSON.parse(p.files.get(p.slots()[0])).worldName,'Север');
});

test('#307 · Continue names the chosen world across restart without reading the files again',()=>{
  const keys=['a','b'].map(c=>'foxlight.slot.'+c.repeat(32));
  const names=['Север','Ш'.repeat(18)];
  const files=new Map(keys.map((k,i)=>[k,JSON.stringify({...JSON.parse(modern),worldName:names[i]})]));
  function named(p,name) {
    const reads=p.reads(),b=new Screen();
    text(b,name,383.5,136,'fff0cc',.5);
    for(let i=0;i<2;i++){
      const pixels=new Uint32Array(p.frame().buffer);
      for(let j=136*512;j<144*512;j++)if(b.data[j])assert.equal(pixels[j],b.data[j],name);
      p.key('Tab');
    }
    assert.equal(p.reads(),reads);
  }
  const p=start(files);
  named(p,names[0]);
  p.click(380,160,'library');p.click(120,105,'open:1');
  p.key('Escape');p.click(256,275,'worlds');
  named(p,names[1]);
  named(start(files),names[1]);
  files.set(keys[1],'{');
  named(start(files),names[0]);
  files.delete(keys[0]);
  const broken=start(files);
  broken.frame();
  assert.equal(broken.play.point(380,133)?.id,'library');
});

test('#307 · the longest title preview stays within Continue at every interface scale',()=>{
  const slot='foxlight.slot.'+'e'.repeat(32);
  for(const scale of [80,90,100]){
    function preview(name) {
      const p=start(new Map([[slot,JSON.stringify({...JSON.parse(modern),worldName:name})],
        ['foxlight.settings.v1',JSON.stringify({scale})]]));
      p.key('Tab');
      const pixels=new Uint32Array(p.frame().buffer);
      const hit=p.play.point(256+125*scale/100,144-12*scale/100);
      assert.equal(hit.id,'continue');
      return {pixels,hit};
    }
    const {pixels,hit}=preview('Ш'.repeat(18)), other=preview('Лис');
    assert.deepEqual(hit,other.hit);
    let diff=0;
    for(let i=0;i<pixels.length;i++)if(other.pixels[i]!==pixels[i]){
      const x=i%512,y=Math.floor(i/512);
      assert.ok(x>hit.x+5&&x<hit.x+hit.w-5&&y>=hit.y+hit.h/2&&y<hit.y+hit.h-1);
      diff++;
    }
    assert.ok(diff>0);
  }
});

test('#316 · identical saves get distinct numeric marks across pages, scales and recent-world changes',()=>{
  const ends=['ffff','a0000001','b0000001','1'+'0'.repeat(31),'2'+'0'.repeat(31)];
  const keys=ends.map(end=>'foxlight.slot.'+end.padStart(32,'0'));
  const name='Ш'.repeat(18),raw=JSON.stringify({...JSON.parse(modern),worldName:name});
  const marks=['65535','2684354561','2952790017','021267647932558653966460912964485513216','042535295865117307932921825928971026432'];
  for(const scale of [80,90,100])for(const recent of [0,4]){
    const files=new Map(keys.map(k=>[k,raw]));
    files.set(last,keys[recent]);
    files.set('foxlight.settings.v1',JSON.stringify({scale}));
    const p=start(files,scale);
    p.click(380,160,'library');p.play.point(-1,-1);
    const order=keys.slice();
    order.unshift(...order.splice(recent,1));
    for(let page=0;page<2;page++){
      if(page)p.play.wheel(1);
      const reads=p.reads();
      const pixels=new Uint32Array(p.frame().buffer);
      const b=new Screen();
      interfaceLayer()(b,{scale,hits:[]},layer=>{
        const x=Math.floor((layer.w-512)/2),y=Math.floor((layer.h-288)/2);
        order.slice(page*4,page*4+4).forEach((key,i)=>{
          text(layer,name,x+58,y+65+i*35,'fff0cc');
          text(layer,'Слот '+marks[keys.indexOf(key)],x+440,y+65+i*35,'a4beb9',1);
        });
      },false);
      for(let j=0;j<b.data.length;j++)if(b.data[j])assert.equal(pixels[j],b.data[j],[scale,recent,page,j].join(' '));
      assert.equal(p.reads(),reads);
    }
    p.click(120,70,'open:4');
    assert.equal(files.get(last),order[4]);
    for(const key of keys)assert.equal(files.get(key),raw);
  }
});

test('#320 · nested difficulty returns to abilities before the setup form can launch',()=>{
  for(const scale of [80,90,100])for(const close of ['Escape','Enter','click']){
    const files=new Map([['foxlight.settings.v1',JSON.stringify({scale})]]);
    const p=start(files,scale);
    p.click(380,134,'library');
    p.click(353,245,'create');
    p.click(100,80,'name');p.key('Text','Заря');
    p.click(120,125,'seed');p.key('Text','320');
    p.click(350,190,'abilities');p.key('Digit3');
    p.click(80,24,'difficulty');p.key('Digit4');
    if(close==='click')p.click(256,257,'difficulty-close');
    else p.key(close);
    assert.equal(p.state().mode,'abilities');
    p.key('Enter');
    assert.equal(p.state().mode,'setup');
    assert.equal(p.slots().length,0);
    p.click(120,205,'difficulty');p.key('Escape');
    assert.equal(p.state().mode,'setup');
    p.key('Enter');
    const data=JSON.parse(files.get(p.slots()[0]));
    assert.deepEqual([data.worldName,data.mapSpec.seed,data.species,data.rules.mode],['Заря',320,'wolf',3]);
  }
});

test('#320 · rapid nested keyboard navigation keeps the original library return target',()=>{
  const p=start();
  p.click(380,134,'library');p.key('Enter');
  p.click(350,190,'abilities');
  p.key('Tab');p.key('Enter');
  assert.equal(p.state().mode,'difficulty');
  p.key('Escape');p.key('Enter');p.key('Escape');
  assert.equal(p.state().mode,'library');
  assert.equal(p.slots().length,0);
});

test('#321 · pause uses the catalog mark on creation, Continue and explicit entry',()=>{
  const existing='foxlight.slot.'+'1'+'0'.repeat(31),created='foxlight.slot.'+'0'.repeat(32);
  for(const scale of [80,90,100])for(const library of [true,false]){
    const files=new Map([[existing,modern],['foxlight.settings.v1',JSON.stringify({scale})]]);
    const p=start(files,scale);
    if(library){p.click(380,160,'library');p.click(350,245,'create');}
    else p.click(380,190,'create');
    const random=Math.random;
    try {
      Math.random=()=>0;
      p.key('Enter');
    } finally {Math.random=random;}
    function check(key,mark) {
      assert.equal(files.get(last),key);
      p.key('Escape');
      const reads=p.reads();
      const actual=new Uint32Array(p.frame().buffer),b=new Screen();
      interfaceLayer()(b,{scale,hits:[]},l=>{
        text(l,'Слот '+mark,Math.floor(l.w/2),Math.floor((l.h-288)/2)+249,'c99b73',.5);
      },false);
      for(let j=0;j<b.data.length;j++)if(b.data[j])assert.equal(actual[j],b.data[j],[scale,library,j].join(' '));
      assert.equal(p.reads(),reads);
      assert.ok(!Object.hasOwn(JSON.parse(files.get(key)),'slotMark'));
      p.click(256,275,'worlds');
    }
    check(created,'0'.repeat(39));
    p.key('Enter');
    check(created,'0'.repeat(39));
    p.click(380,160,'library');p.click(100,105,'open:1');
    check(existing,'021267647932558653966460912964485513216');
  }
});

test('#332 · identical worlds keep independent tree damage across pause, return and restart',()=>{
  const keys=['a','b'].map(id=>'foxlight.slot.'+id.repeat(32));
  const g=createGame(undefined,'fox',spec);
  const tree=g.nodes.find(n=>n.x===447);
  Object.assign(g.h,{x:tree.x,y:tree.y});
  const raw=JSON.stringify({...snapshot(g),worldName:'Роща'});
  const files=new Map(keys.map(k=>[k,raw]));
  for(let i=1;i<=3;i++) {
    const p=start(files);
    p.key('Enter');
    p.frame();
    p.key('Digit3');
    p.key('KeyJ');
    p.frame();
    p.play.release('KeyJ');
    for(let j=0;j<20;j++)p.frame();
    p.key('Escape');
    p.click(256,275,'worlds');
    assert.equal(p.state().mode,'title');
    assert.equal(files.get(keys[1]),raw);
    const saved=createGame(JSON.parse(files.get(keys[0])));
    const current=saved.nodes.find(n=>n.x===447);
    if(i<3)assert.equal(current.hp,3-i);
    else assert.ok(current.respawn>0);
    assert.equal(saved.bag[2],i===3?1:0);
  }
});

test('#346 · Continue names the next playable world for malformed progress, including inventory',()=>{
  const keys=['a','b'].map(c=>'foxlight.slot.'+c.repeat(32));
  const ok=JSON.stringify({...JSON.parse(modern),worldName:'Север',species:'cat'});
  for(const patch of [{crops:null},{bag:[0,-1,0,0]},{x:999999},{clock:-1},{fruit:-1},
      {hp:0},{gear:{mainHand:{toString:42}}},{inventory:{version:3,capacity:30,cells:[]}}]){
    const bad=JSON.stringify({...JSON.parse(modern),worldName:'Юг',...patch});
    const files=new Map([[keys[0],bad],[keys[1],ok],[last,keys[0]]]);
    const p=start(files),label=new Screen();
    text(label,'Север',383.5,136,'fff0cc',.5);
    const pixels=new Uint32Array(p.frame().buffer);
    for(let i=136*512;i<144*512;i++)if(label.data[i])assert.equal(pixels[i],label.data[i]);
    p.click(380,160,'library');p.frame();
    assert.equal(p.play.point(120,74),undefined);
    assert.equal(p.play.point(120,110).id,'open:1');
    p.key('Escape');p.key('Enter');
    assert.equal(p.state().species,'cat');
    assert.equal(files.get(last),keys[1]);
    assert.equal(files.get(keys[0]),bad);
  }
});

test('#351 · only changing a menu target or clearing keyboard focus needs another idle frame',()=>{
  for(const scale of [100,90,80]){
    const p=start(new Map([['foxlight.settings.v1',JSON.stringify({scale})]]),scale);
    const move=(x,y)=>p.play.movePointer(256+(x-256)*scale/100,144+(y-144)*scale/100);
    p.frame();
    assert.equal(move(20,30).redraw,true);
    p.key('Tab','',true);p.key('Enter');p.frame();
    assert.equal(p.state().mode,'settings');
    assert.deepEqual(move(20,30),{hit:false,redraw:false});
    assert.deepEqual(move(150,72),{hit:true,redraw:true});
    const hover=Buffer.from(p.frame());
    assert.deepEqual(move(350,73),{hit:true,redraw:false});
    assert.deepEqual(Buffer.from(p.frame()),hover);
    assert.deepEqual(move(350,100),{hit:true,redraw:true});
    assert.notDeepEqual(Buffer.from(p.frame()),hover);
    assert.deepEqual(move(-1,-1),{hit:false,redraw:true});
    p.frame();
    p.key('Tab');p.frame();
    assert.deepEqual(move(15,23),{hit:false,redraw:true});
    p.frame();
    assert.deepEqual(move(16,23),{hit:false,redraw:false});
    p.key('Escape');p.key('Enter');p.frame();
    assert.equal(p.state().mode,'setup');
    assert.equal(move(20,30).redraw,true);
    p.key('Enter');p.frame();
    assert.equal(p.state().mode,'play');
    assert.equal(move(20,30).redraw,true);
  }
});

for(const action of ['Enter','blur'])test('#369 · death retries a later failed write on '+action+' and rests after recovery',()=>{
  const g=createGame(undefined,'wolf',spec,presets[3]);
  Object.assign(g.h,{hp:1,conditions:{poison:{remaining:2,next:STEP}}});
  const slot='foxlight.slot.'+'c'.repeat(32);
  const p=start(new Map([[slot,JSON.stringify(snapshot(g))]]));
  p.key('Enter');p.frame();
  const savedFrame=Buffer.from(p.frame());
  assert.equal(p.state().mode,'death');
  const raw=p.files.get(slot);
  assert.equal(JSON.parse(raw).fallen,true);
  p.fail(true);
  if(action==='Enter')p.key('Enter');
  else assert.equal(p.play.blur(),false);
  assert.equal(p.state().mode,'death');
  assert.equal(p.state().persistence,false);
  assert.equal(p.play.needsTimedFrame(),true);
  assert.notDeepEqual(Buffer.from(p.frame()),savedFrame);
  p.fail(false);
  for(let i=0;i<30 && p.play.needsTimedFrame();i++)p.frame();
  assert.equal(p.state().persistence,true);
  assert.equal(p.play.needsTimedFrame(),false);
  assert.deepEqual(Buffer.from(p.frame()),savedFrame);
  assert.equal(p.files.get(slot),raw);
  p.play.frame(2000,615,350);
  assert.equal(p.play.point(307,198)?.id,'worlds');
  p.key('Enter');
  assert.equal(p.state().mode,'title');
});

test('#384 · rapid keyboard input shares one provisional layout until the library page changes',()=>{
  const keys=Array.from('abcdef',c=>'foxlight.slot.'+c.repeat(32));
  const p=start(new Map(keys.map((key,i)=>[key,i===4?'{':modern])));
  p.click(380,160,'library');
  const r=Screen.prototype.r;
  let calls=0;
  Screen.prototype.r=function(...args){calls++;return r.apply(this,args);};
  try {
    p.key('Tab');
    const first=calls;
    assert.ok(first>0);
    p.key('Tab');p.key('ArrowRight');p.key('ArrowLeft');p.key('Tab','',true);
    assert.equal(calls,first);
    assert.equal(p.play.point(100,70),undefined);
    p.play.wheel(1);
    p.key('Tab');
    assert.ok(calls>first);
    const second=calls;
    p.key('ArrowDown');p.key('ArrowUp');
    assert.equal(calls,second);
    p.play.pointerDown(0,100,110,false,false);
    assert.equal(p.state().mode,'library');
  } finally { Screen.prototype.r=r; }
  p.key('Tab');p.key('Enter');
  assert.equal(p.files.get(last),keys[5]);
  assert.equal(p.state().mode,'play');
});

test('#390 · malformed encounter and portal identifiers cannot mislabel Continue or overwrite the slot',()=>{
  const keys=['a','b'].map(c=>'foxlight.slot.'+c.repeat(32));
  const ok=JSON.stringify({...JSON.parse(modern),worldName:'Север',species:'cat'});
  const bad={toString:null};
  for(const patch of [{bossWins:[bad]},{gates:[{color:'red',biome:bad}]},{gates:[{color:bad}]},
      {gates:[{room:bad}]},{rareCall:{id:bad}},{encounters:{version:1,live:[{zone:bad}]}},
      {encounters:{version:1,live:[{zone:'valley',id:bad}]}},{bossWins:[['valley']]}]){
    const raw=JSON.stringify({...JSON.parse(modern),worldName:'Юг',...patch});
    assert.equal(createGame(JSON.parse(raw)).used,false);
    const files=new Map([[keys[0],raw],[keys[1],ok],[last,keys[0]]]);
    const p=start(files);
    p.click(380,160,'library');p.frame();
    assert.equal(p.play.point(120,74),undefined);
    assert.equal(p.play.point(120,110).id,'open:1');
    p.key('Escape');p.key('Enter');
    assert.equal(p.state().species,'cat');
    p.play.blur();
    assert.equal(files.get(last),keys[1]);
    assert.equal(files.get(keys[0]),raw);
  }
});

test('#392 · an object or array in place of a stored item name never authorizes autosave',()=>{
  const slot='foxlight.slot.'+'d'.repeat(32);
  for(const item of [{toString:null},['hollowStar']]) {
    const stack={item,count:1,rarity:6,instanceId:'test:1'};
    for(const patch of [
      {inventory:{version:3,capacity:30,cells:[stack,...Array(29).fill(null)]}},
      {chests:[{id:1,x:264,y:208,slots:[stack]}]},
    ]) {
      const bad=JSON.stringify({...JSON.parse(modern),...patch});
      assert.equal(createGame(JSON.parse(bad)).used,false);
      const files=new Map([[slot,bad],[last,slot]]);
      const p=start(files);
      p.key('Enter');
      assert.equal(p.state().mode,'setup');
      p.play.blur();
      assert.equal(files.get(slot),bad);
    }
  }
});

test('#395 · stale writers cannot overwrite newer progress, even after losing focus',()=>{
  const slot='foxlight.slot.'+'d'.repeat(32);
  for(const [key,raw] of [[slot,modern],[world,modern],[valley,legacy]]) {
    const files=new Map([[key,raw],[last,key]]);
    const a=start(files),b=start(files);
    for(const p of [a,b]){p.key('Enter');p.frame();assert.equal(p.state().mode,'play');}
    a.key('KeyD');a.frame();a.play.release('KeyD');
    assert.equal(a.play.blur(),true);
    const newer=files.get(key);
    assert.notEqual(newer,raw);
    assert.equal(b.play.blur(),false);
    assert.equal(b.state().saveConflict,true);
    b.click(256,275,'worlds');
    assert.equal(b.state().mode,'help');
    assert.equal(files.get(key),newer);
    files.delete(key);
    assert.equal(b.play.blur(),false);
    assert.ok(!files.has(key));
    files.set(key,raw);
    assert.equal(b.play.blur(),true);
    assert.ok(!b.state().saveConflict);
    assert.equal(b.play.blur(),true);
  }
});

test('#396 · a competing save takes priority over preferences and does not undo permanent death',()=>{
  assert.equal(saveWarning({managed:true,persistence:false,saveConflict:true,preferenceWarning:'Сбой записи настроек'}),'Конфликт сохранения');
  assert.ok(width('Конфликт сохранения')<=width('Сбой записи · повторяем'));
  assert.ok(width('Файл мира изменён · гибель не записана')<280);
  assert.ok(width('Файл мира изменён · запись остановлена')<280);
  const g=createGame(undefined,'wolf',spec,presets[3]);
  Object.assign(g.h,{hp:1,conditions:{poison:{remaining:2,next:STEP}}});
  const slot='foxlight.slot.'+'c'.repeat(32);
  const files=new Map([[slot,JSON.stringify(snapshot(g))]]);
  const a=start(files),b=start(files);
  for(const p of [a,b]){p.key('Enter');p.frame();}
  a.frame();
  const fallen=files.get(slot);
  assert.equal(JSON.parse(fallen).fallen,true);
  assert.equal(b.play.blur(),false);
  assert.equal(b.state().saveConflict,true);
  b.click(350,230,'settings');
  assert.equal(b.play.blur(),false);
  assert.equal(b.state().saveConflict,true);
  b.key('Escape');b.key('Escape');b.frame();b.frame();
  assert.equal(b.state().mode,'death');
  assert.equal(b.state().saveConflict,true);
  assert.equal(files.get(slot),fallen);
});

test('#400 · a replaced hero, map, name or rules require a fresh selection before opening',()=>{
  const k='foxlight.slot.'+'a'.repeat(32);
  // Keep the seed-only substitution on a pre-pond v9 save: seed 287
  // supports its lake, liquids, gates and signs. Newly generated pools
  // are terrain-dependent, so also swap in a complete new world below.
  const old=createGame(undefined,'wolf',spec);
  loadWater(old);
  const prior=JSON.stringify(snapshot(old));
  const other={...spec,seed:287};
  assert.ok(createGame({...JSON.parse(prior),mapSpec:other}).used);
  const replacement=snapshot(createGame(undefined,'wolf',other));
  for(const library of [false,true])for(const [original,change] of [
    [modern,{species:'rabbit'}],[modern,{worldName:'Юг'}],[prior,{mapSpec:other}],
    [modern,replacement],[modern,{rules:{...presets[1],permanent:true}}]
  ]){
    const files=new Map([[k,original],[valley,legacy]]);
    const p=start(files);
    if(library)p.click(380,160,'library');
    const changed=JSON.stringify({...JSON.parse(original),...change});
    files.set(k,changed);
    if(library)p.click(100,75,'open:0');else p.key('Enter');
    assert.equal(p.state().mode,'library');
    assert.match(p.state().error,/измен/);
    assert.equal(files.has(last),false);
    assert.equal(files.get(k),changed);
    p.key('Enter');
    assert.equal(p.state().species,change.species??'wolf');
    assert.equal(files.get(last),k);
  }
});

test('#400 · new progress is allowed and Continue still skips a newly broken slot',()=>{
  const k='foxlight.slot.'+'a'.repeat(32);
  for(const broken of [false,true]){
    const files=new Map([[k,modern],[valley,legacy]]);
    const p=start(files);
    files.set(k,broken?'{':JSON.stringify({...JSON.parse(modern),hp:72}));
    p.key('Enter');
    assert.equal(p.state().species,broken?'fox':'wolf');
    assert.equal(files.get(last),broken?valley:k);
    if(!broken){
      p.play.save();
      assert.equal(JSON.parse(files.get(k)).hp,72);
    }
  }
});

test('#400 · the original fox survives migration of both legacy formats without reselection',()=>{
  for(const [k,raw] of [[valley,legacy],[world,modern]]){
    const old=JSON.parse(raw);
    delete old.species;
    const files=new Map([[k,JSON.stringify(old)]]);
    const p=start(files);
    const game=createGame(old);
    game.h.hp=72;
    const updated=snapshot(game);
    assert.equal(updated.species,'fox');
    files.set(k,JSON.stringify(updated));
    p.key('Enter');
    assert.equal(p.state().species,'fox');
    p.play.save();
    assert.equal(JSON.parse(files.get(k)).hp,72);
  }
});

test('#404 · consume one UTF-8 signature for parsing while comparing the exact file on save',()=>{
  const slot='foxlight.slot.'+'c'.repeat(32);
  for(const [k,raw] of [[valley,legacy],[world,modern],[slot,modern]]){
    const marked='\uFEFF'+raw;
    for(const external of [false,true]){
      const files=new Map([[k,marked]]);
      const p=start(files);
      p.click(380,160,'library');
      p.click(100,75,'open:0');
      assert.equal(p.state().mode,'play');
      if(external)files.set(k,raw);
      p.play.save();
      assert.equal(p.state().persistence,!external);
      assert.equal(!!p.state().saveConflict,external);
      if(external)assert.equal(files.get(k),raw);
      else assert.equal(JSON.parse(files.get(k)).species,JSON.parse(raw).species);
    }
    const invalid=start(new Map([[k,'\uFEFF'+marked]]));
    invalid.click(380,133,'library');
    invalid.frame();
    assert.equal(invalid.play.point(100,75),undefined);
    assert.equal(invalid.files.get(k),'\uFEFF'+marked);
  }
});

test('#406 · pointer movement after a changed card keeps Enter on that world until another choice',()=>{
  const keys=Array.from('abcdef0',c=>'foxlight.slot.'+c.repeat(32));
  for(const scale of [100,90,80])for(const page of [0,1])for(const action of ['enter','move','tab','click','page']){
    const files=new Map(keys.map(k=>[k,modern]));
    files.set('foxlight.settings.v1',JSON.stringify({scale}));
    const p=start(files,scale),index=4*page+1;
    p.click(380,160,'library');
    if(page)p.play.wheel(1);
    files.set(keys[index],JSON.stringify({...JSON.parse(modern),species:'rabbit'}));
    p.click(120,105,'open:'+index);
    assert.equal(p.state().mode,'library');
    assert.equal(files.has(last),false);
    p.frame();
    let expected=index;
    if(action==='move'){
      assert.ok(p.play.movePointer(256+(121-256)*scale/100,144+(105-144)*scale/100).hit);
      p.frame();
    }
    if(action==='tab'){p.key('Tab');expected++;}
    if(action==='page'){p.play.wheel(page?-1:1);expected=4*(1-page);}
    if(action==='click'){expected--;p.click(120,75,'open:'+expected);}
    else p.key('Enter');
    assert.equal(files.get(last),keys[expected],[scale,page,action].join('/'));
    assert.equal(p.state().species,expected===index?'rabbit':'wolf');
  }
});

test('#409 · only ignored menu release and scroll events suppress a new frame request',()=>{
  const keys=Array.from('abcde',c=>'foxlight.slot.'+c.repeat(32));
  const p=start(new Map(keys.map(k=>[k,modern])));
  p.click(380,160,'library');
  p.frame();
  assert.equal(p.play.release(0,380,160),null);
  assert.equal(p.play.wheel(-1),null);
  assert.equal(p.play.wheel(0),null);
  assert.notEqual(p.play.wheel(1),null);
  assert.equal(p.play.wheel(1),null);
  p.frame();
  assert.equal(p.play.point(120,75).id,'open:4');
  assert.notEqual(p.play.wheel(-1),null);
  p.key('Enter');
  assert.equal(p.state().mode,'play');
  assert.notEqual(p.play.release('KeyA'),null);
  assert.notEqual(p.play.wheel(1),null);
  p.key('Escape');
  assert.equal(p.play.wheel(1),null);
  assert.equal(p.play.wheel(-1),null);
  assert.notEqual(p.play.release('Escape'),null);
  p.click(350,230,'settings');
  assert.equal(p.play.release('Tab'),null);
  assert.equal(p.play.wheel(1),null);
});

test('#411 · unreadable block edits never enter autosave, even beside a valid chunk',()=>{
  const slot='foxlight.slot.'+'e'.repeat(32);
  const neighbor={'32,2':{back:'wood'}};
  const chunks=[null,[],42,{'1,2':null},{'1,2':[]},{'1,2':{}},{'1,2':{back:'wood',front:['stone']}},
    {'1,2':{back:42}},{'1,2':{front:''}},{'1,2':{front:null,unknown:'stone'}},
    {'32,0':{front:'dirt'}},{'01,0':{back:null}}];
  for(const [k,raw] of [[valley,legacy],[world,modern],[slot,modern]]){
    const other=k===valley?world:valley;
    const fallback=other===world?modern:legacy;
    for(const bad of chunks){
      const data={...JSON.parse(raw),grid:{version:1,chunks:{0:bad,1:neighbor}}};
      const broken=JSON.stringify(data);
      const files=new Map([[k,broken],[other,fallback],[last,k]]);
      const p=start(files);
      p.click(380,160,'library');p.frame();
      assert.equal(p.play.point(100,75),undefined);
      assert.equal(createGame(data).used,false);
      p.key('Escape');p.key('Enter');p.play.blur();
      assert.equal(files.get(last),other);
      assert.equal(files.get(k),broken);
    }
    const grid={version:1,chunks:{'-1':{'-1,-1':{front:null,back:'wood'}},1:neighbor}};
    const valid=JSON.stringify({...JSON.parse(raw),grid});
    const p=start(new Map([[k,valid]]));
    p.key('Enter');p.play.blur();
    assert.equal(p.state().mode,'help');
    assert.deepEqual(JSON.parse(p.files.get(k)).grid,grid);
    const changed=start(new Map([[k,valid]]));
    changed.click(380,160,'library');
    const damaged=JSON.stringify({...JSON.parse(raw),grid:{version:1,chunks:{0:null}}});
    changed.files.set(k,damaged);
    changed.click(120,75,'open:0');changed.play.blur();
    assert.equal(changed.state().mode,'library');
    assert.equal(changed.files.get(k),damaged);
  }
});

test('#412 · a lost chest or stack prevents entry and autosave, short legacy lists remain valid',()=>{
  const slot='foxlight.slot.'+'f'.repeat(32);
  const wood={item:'wood',count:7};
  const chest={id:1,x:264,y:208,slots:[wood],personal:true};
  for(const [k,raw] of [[valley,legacy],[world,modern],[slot,modern]]){
    const other=k===valley?world:valley;
    const fallback=other===world?modern:legacy;
    const {west,east,top,bottom}=createGame(JSON.parse(raw)).map;
    for(const chests of [null,{},[null],[chest,chest],[{...chest,id:0}],
      [{...chest,x:west-1}],[{...chest,x:east}],[{...chest,y:top-1}],[{...chest,y:bottom+1}],
      [{...chest,slots:{0:wood}}],[{...chest,slots:[wood,{item:'stone',count:-1}]}],
      [{...chest,slots:[...Array(40).fill(null),wood]}]]){
      const data={...JSON.parse(raw),chests};
      const broken=JSON.stringify(data);
      const files=new Map([[k,broken],[other,fallback],[last,k]]);
      const p=start(files);
      p.click(380,160,'library');p.frame();
      assert.equal(p.play.point(100,75),undefined);
      assert.equal(createGame(data).used,false);
      p.key('Escape');p.key('Enter');p.play.blur();
      assert.equal(files.get(last),other);
      assert.equal(files.get(k),broken);
    }
    const valid=JSON.stringify({...JSON.parse(raw),chests:[{...chest,x:west,y:top},
      {id:2,x:east-1,y:bottom,slots:[]}]});
    const p=start(new Map([[k,valid]]));
    p.key('Enter');p.play.blur();
    assert.equal(p.state().mode,'help');
    const saved=JSON.parse(p.files.get(k)).chests;
    assert.equal(saved.length,2);
    assert.equal(saved[0].personal,true);
    assert.deepEqual(saved[0].slots,[wood,...Array(39).fill(null)]);
    const changed=start(new Map([[k,valid]]));
    changed.click(380,160,'library');
    const damaged=JSON.stringify({...JSON.parse(raw),chests:[chest,chest]});
    changed.files.set(k,damaged);
    changed.click(120,75,'open:0');changed.play.blur();
    assert.equal(changed.state().mode,'library');
    assert.equal(changed.files.get(k),damaged);
  }
});

test('#413 · a damaged layout or bow must never be silently reset by autosave',()=>{
  const slot='foxlight.slot.'+'a'.repeat(32);
  const patches=[null,0,false,''].map(inventory=>({inventory}));
  const layouts=bow=>[
    {inventory:{version:2,capacity:30,materials:[bow,...Array(14).fill(null)],equipment:Array(15).fill(null)}},
    {inventory:{version:3,capacity:30,cells:[bow,...Array(29).fill(null)]}},
    {chests:[{id:1,x:264,y:208,slots:[bow]}]},
  ];
  for(const fields of [{durability:-1},{durability:'0'},{bowId:0},{durability:0,wearQuarter:1},
    {wearQuarter:2},{durability:99,wearQuarter:4},{durability:20,wearQuarter:1.5}]){
    patches.push(...layouts({item:'bow',count:1,...fields}));
  }
  for(const patch of patches){
    const data={...JSON.parse(modern),...patch};
    const broken=JSON.stringify(data);
    assert.equal(createGame(data).used,false);
    const files=new Map([[slot,broken],[valley,legacy],[last,slot]]);
    const p=start(files);
    p.key('Enter');p.play.blur();
    assert.equal(files.get(last),valley);
    assert.equal(files.get(slot),broken);
  }
  for(const fields of [{},{durability:0},{durability:100},{durability:96,wearQuarter:2,bowId:7}]){
    const bow={item:'bow',count:3,...fields};
    for(const patch of layouts(bow)){
      const g=createGame({...JSON.parse(modern),...patch});
      assert.ok(g.used);
      assert.deepEqual(patch.chests?g.chests[0].slots[0]:g.pack.cells[0],bow);
    }
  }
});

test('#417 · invalid saved rules cannot be replaced with preset defaults on blur',()=>{
  const slot='foxlight.slot.'+'7'.repeat(32);
  for(const rules of [null,[],false,'hard',{mode:12},{hp:0},{damage:'100'},{wear:15},
    {coins:-1},{items:3},{...presets[1],permanent:'true'},{special:1}]){
    const data={...JSON.parse(modern),rules};
    const broken=JSON.stringify(data);
    assert.equal(createGame(data).used,false);
    const files=new Map([[slot,broken],[valley,legacy],[last,slot]]);
    const p=start(files);
    p.click(380,160,'library');p.frame();
    assert.equal(p.play.point(100,75),undefined);
    p.key('Escape');p.key('Enter');p.play.blur();
    assert.equal(files.get(last),valley);
    assert.equal(files.get(slot),broken);
  }
  for(const [rules,expected] of [[undefined,presets[1]],[{mode:2},presets[2]],
    [{permanent:true},{...presets[1],permanent:true}],[{mode:3,permanent:false},{...presets[3],permanent:false}]]){
    const files=new Map([[slot,JSON.stringify({...JSON.parse(modern),rules})]]);
    const p=start(files);p.key('Enter');p.play.blur();
    assert.equal(p.state().mode,'help');
    assert.deepEqual(JSON.parse(files.get(slot)).rules??presets[1],expected);
  }
});

test('#420 · book ignores covered controls and only redraws when moving between buttons',()=>{
  for(const scale of [100,90,80])for(const key of ['Escape','KeyQ']){
    const p=start(new Map([[world,modern],['foxlight.settings.v1',JSON.stringify({scale})]]),scale);
    p.key('Enter');p.key(key);p.frame();
    const move=(x,y)=>p.play.movePointer(x,y);
    move(1,1);
    const base=Buffer.from(p.frame());
    assert.deepEqual(move(512-55*scale/100,20*scale/100),{hit:false,redraw:false});
    assert.ok(Buffer.from(p.frame()).equals(base));
    const y=144+((key==='Escape'?230:255)-144)*scale/100;
    assert.deepEqual(move(250,y),{hit:true,redraw:true});
    const hover=Buffer.from(p.frame());
    assert.ok(!hover.equals(base));
    assert.deepEqual(move(259,y),{hit:true,redraw:false});
    assert.ok(Buffer.from(p.frame()).equals(hover));
    assert.deepEqual(move(-1,-1),{hit:false,redraw:true});
    assert.ok(Buffer.from(p.frame()).equals(base));
  }
});

test('#420 · the whole condition hint stays above the book and follows the pointer',()=>{
  const data={...JSON.parse(modern),conditions:{frost:{remaining:2.71,level:2}}};
  for(const scale of [100,90,80])for(const key of ['Escape','KeyQ']){
    const p=start(new Map([[world,JSON.stringify(data)],['foxlight.settings.v1',JSON.stringify({scale})]]),scale);
    p.key('Enter');p.key(key);
    const base=Buffer.from(p.frame());
    assert.deepEqual(p.play.movePointer(15*scale/100,4*scale/100),{hit:false,redraw:true});
    const actual=new Uint32Array(p.frame().buffer);
    const mask=new Screen();
    interfaceLayer()(mask,{scale,hits:[]},layer=>{
      text(layer,'Обморожение 2/3 · 2.71 С',16,24,'fff2c5',0,1,0);
    },false);
    for(let i=0;i<mask.data.length;i++)if(mask.data[i])
      assert.equal(actual[i],mask.data[i],[key,scale,i].join('/'));
    assert.equal(p.play.movePointer(-1,-1).redraw,true);
    assert.ok(Buffer.from(p.frame()).equals(base));
  }
});

test('#421 · Continue distinguishes same-name worlds with the same mark as the catalog',()=>{
  const ends=['ffff','a0000001','b0000001','100000000','200000000','1'+'0'.repeat(31),'2'+'0'.repeat(31)];
  const keys=ends.map(end=>'foxlight.slot.'+end.padStart(32,'0'));
  const name='Ш'.repeat(18),raw=JSON.stringify({...JSON.parse(modern),worldName:name});
  const lengths=[5,10,10,20,20,39,39];
  for(const scale of [100,90,80])for(const [i,key] of keys.entries()){
    const mark=BigInt('0x'+ends[i]).toString().padStart(lengths[i],'0');
    const files=new Map(keys.map(k=>[k,raw]));
    files.set(last,key);
    files.set('foxlight.settings.v1',JSON.stringify({scale}));
    const p=start(files,scale),reads=p.reads();
    const mask=new Screen();
    interfaceLayer()(mask,{scale,hits:[]},layer=>{
      const x=Math.floor((layer.w-512)/2),y=Math.floor((layer.h-288)/2);
      const label='Слот '+mark;
      const center=Math.min(x+383,x+468-Math.ceil(width(label)/2));
      text(layer,label,center,y+108,'efb968',.5);
      text(layer,name,x+383.5,y+136,'fff0cc',.5);
    },false);
    for(let n=0;n<2;n++){
      const pixels=new Uint32Array(p.frame().buffer);
      for(let j=0;j<mask.data.length;j++)if(mask.data[j])assert.equal(pixels[j],mask.data[j],[scale,i,n,j].join('/'));
      p.key('Tab');
    }
    assert.equal(p.reads(),reads);
    p.key('Escape');
    if(i%2)p.key('Enter');else p.click(380,134,'continue');
    assert.equal(p.state().mode,'play');
    assert.equal(files.get(last),key);
  }
});

test('#421 · Continue uses the playable fallback mark and clears it for old saves',()=>{
  const keys=['a','b','c'].map(c=>'foxlight.slot.'+c.repeat(32));
  const files=new Map([[keys[0],'{'],[keys[1],JSON.stringify({...JSON.parse(modern),fallen:true})],
    [keys[2],modern],[valley,legacy],[last,keys[0]]]);
  const p=start(files),mask=new Screen();
  text(mask,'Слот 52428',383,108,'efb968',.5);
  function check(visible){
    const pixels=new Uint32Array(p.frame().buffer);
    let matches=0,n=0;
    for(let i=0;i<mask.data.length;i++)if(mask.data[i]){
      n++;if(mask.data[i]===pixels[i])matches++;
    }
    assert.ok(n>0);
    assert.equal(matches,visible?n:0);
  }
  check(true);
  p.key('Enter');
  assert.equal(files.get(last),keys[2]);
  p.key('Escape');p.click(256,275,'worlds');
  p.click(380,160,'library');p.click(120,180,'open:3');
  assert.equal(files.get(last),valley);
  p.key('Escape');p.click(256,275,'worlds');
  check(false);
});

test('#422 · repeat clicks and Right keep the draft, first input replaces the selection',()=>{
  for(const scale of [100,90,80])for(const keyboard of [true,false]){
    const p=start(new Map([['foxlight.settings.v1',JSON.stringify({scale})]]),scale);
    p.key('Enter');p.key('Digit2');
    p.click(100,80,'name');p.key('Text','Север');
    if(keyboard){p.key('Enter');p.click(100,80,'name');p.key('ArrowRight');}
    else p.click(100,80,'name');
    p.key('Text',' 23');p.key('Backspace');
    p.key('Tab');p.key('Enter');
    p.key('Digit4','4');
    p.play.blur();
    if(keyboard){p.key('Enter');p.click(120,125,'seed');p.key('ArrowRight');}
    else p.click(120,125,'seed');
    p.key('Digit5','5');p.key('Enter');
    assert.equal(p.slots().length,0);
    p.click(350,245,'launch');
    const data=JSON.parse(p.files.get(p.slots()[0]));
    assert.equal(data.worldName,'Север 2');
    assert.equal(data.mapSpec.seed,45);
    assert.equal(data.species,'cat');
  }
});

test('#422 · Backspace clears selected text and the input bounds still apply',()=>{
  const p=start();
  p.key('Enter');p.click(100,80,'name');p.key('Backspace');
  p.click(350,245,'launch');
  assert.equal(p.state().error,'Введите название мира');
  assert.equal(p.slots().length,0);
  p.click(100,80,'name');p.key('Text','Я'.repeat(20));
  p.click(120,125,'seed');p.key('Text','123456');
  p.key('Enter');p.click(120,125,'seed');p.key('Backspace');
  p.key('Text','6543210');
  p.click(350,245,'launch');
  const data=JSON.parse(p.files.get(p.slots()[0]));
  assert.equal(data.worldName,'Я'.repeat(18));
  assert.equal(data.mapSpec.seed,654321);
});

test('#424 · pending sound warning follows creation into abilities and difficulty until retry succeeds',()=>{
  for(const scale of [100,90,80]){
    const p=preferenceFailure(scale);
    p.key('KeyM');p.key('Escape');p.click(256,275,'worlds');
    p.click(380,190,'create');
    p.click(350,190,'abilities');
    const mask=new Screen();
    interfaceLayer()(mask,{scale,hits:[]},layer=>{
      text(layer,'Сбой записи настроек',Math.floor(layer.w/2),
        Math.floor((layer.h-288)/2)+275,'ffd09b',.5);
    },false);
    const indices=[];
    mask.data.forEach((v,i)=>{if(v)indices.push(i);});
    assert.ok(indices.length>50);
    function check(panel,pending){
      assert.equal(p.state().mode,panel);
      const actual=new Uint32Array(p.frame().buffer);
      assert.equal(indices.every(i=>actual[i]===mask.data[i]),pending,panel+' '+scale);
    }
    check('abilities',true);
    p.click(80,24,'difficulty');
    check('difficulty',true);
    p.blocked.clear();
    p.play.save();
    assert.equal(p.files.get(p.mute),'1');
    check('difficulty',false);
    p.key('Escape');
    check('abilities',false);
  }
});

test('#427 · malformed fluid cells never enter autosave or displace another world',()=>{
  const slot='foxlight.slot.'+'7'.repeat(32);
  const point=[240,144];
  for(const [k,raw] of [[valley,legacy],[world,modern],[slot,modern]]){
    const other=k===valley?world:valley;
    const source=JSON.parse(raw);
    const {west,east,top,bottom}=createGame(source).map;
    const invalid=[null,{},[null],[point,[256,144,'mist']],[point,[240,144,'lava']],
      [[240,144,'water',0]],[[240]],[[240.5,144]],[['240',144]],[[240,145]],
      [[Math.floor((west-1)/16)*16,144]],[[Math.ceil(east/16)*16,144]],[[240,top-16]],[[240,bottom]]];
    for(const water of invalid){
      const data={...source,water},broken=JSON.stringify(data);
      const files=new Map([[k,broken],[other,other===world?modern:legacy],[last,k]]);
      const p=start(files);
      p.click(380,160,'library');p.frame();
      assert.equal(p.play.point(100,75),undefined);
      assert.equal(createGame(data).used,false);
      p.key('Escape');p.key('Enter');p.play.blur();
      assert.equal(files.get(last),other);
      assert.equal(files.get(k),broken);
    }
    const water=[point,[256,144,'lava'],[272,144,'dew'],[288,144,'poison'],[304,144,'honey']];
    for(const cells of [water,[]]){
      const p=start(new Map([[k,JSON.stringify({...source,water:cells})]]));
      p.key('Enter');p.play.blur();
      assert.equal(p.state().mode,'help');
      assert.deepEqual(JSON.parse(p.files.get(k)).water,cells);
    }
  }
});

test('#427 · the loader refuses fluid inside terrain without overwriting the selected file',()=>{
  const slot='foxlight.slot.'+'e'.repeat(32);
  for(const [k,raw] of [[valley,legacy],[slot,modern]]){
    const broken=JSON.stringify({...JSON.parse(raw),water:[[240,144],[256,224,'lava']]});
    const p=start(new Map([[k,broken],[world,modern],[last,k]]));
    p.click(380,160,'library');
    p.click(120,75,'open:0');
    assert.equal(p.state().mode,'library');
    p.play.blur();
    assert.equal(p.files.get(k),broken);
    p.key('Escape');p.key('Enter');p.play.blur();
    assert.equal(p.files.get(last),world);
    assert.equal(p.files.get(k),broken);
  }
});

test('#430 · an idle backpack follows cells while a carried stack follows every movement',()=>{
  for(const scale of [100,90,80]){
    const p=start(new Map([[world,modern],['foxlight.settings.v1',JSON.stringify({scale})]]),scale);
    p.key('Enter');p.key('Tab');p.frame();
    const move=(x,y)=>p.play.movePointer(256+(x-256)*scale/100,144+(y-144)*scale/100);
    move(1,1);
    const base=Buffer.from(p.frame());
    assert.deepEqual(move(40,80),{hit:true,redraw:true});
    const hover=Buffer.from(p.frame());
    assert.ok(!base.equals(hover));
    assert.deepEqual(move(49,83),{hit:true,redraw:false});
    assert.ok(hover.equals(Buffer.from(p.frame())));
    assert.deepEqual(move(69,83),{hit:true,redraw:true});
    assert.ok(!hover.equals(Buffer.from(p.frame())));
    p.click(393,81,'wear:head');
    const hint=Buffer.from(p.frame());
    assert.deepEqual(move(395,81),{hit:true,redraw:true});
    assert.ok(!hint.equals(Buffer.from(p.frame())));
    assert.deepEqual(move(396,81),{hit:true,redraw:false});
    p.click(44,83,'cell:0');
    p.frame();
    move(92,80);
    const carried=Buffer.from(p.frame());
    assert.deepEqual(move(99,80),{hit:true,redraw:true});
    assert.ok(!carried.equals(Buffer.from(p.frame())));
  }
});

test('#434 · never rewrite worlds after dropping a workbench or station',()=>{
  const slot='foxlight.slot.'+'a'.repeat(32);
  const bench={x:280,y:208}, anvil={x:248,y:208,item:'anvil'};
  const chest={id:1,x:248,y:208,slots:[]};
  for(const [k,raw] of [[valley,legacy],[world,modern],[slot,modern]]){
    const base=JSON.parse(raw);
    const other=k===valley?world:valley;
    const fallback=other===world?modern:legacy;
    const {west,east,top,bottom}=createGame(base).map;
    for(const patch of [
      {workbenches:null},{workbenches:[bench,null]},{workbenches:[bench,bench]},
      {workbenches:[bench,{x:295,y:208}]},{workbenches:[{x:bench.x,y:top}]},
      {stations:{}},{stations:[anvil,null]},{stations:[anvil,anvil]},
      {stations:[anvil,{...bench,item:'unknown'}]},{stations:[{...anvil,item:['anvil']}]},
      {stations:[{...anvil,item:{toString:null}}]},{stations:[{...anvil,item:'workbench'}]},
      {stations:[{...anvil,y:207}]},{stations:[{...anvil,x:east+8}]},
      {stations:[anvil],workbenches:[{x:248,y:208}]},{stations:[anvil],chests:[chest]},
    ]){
      const data={...base,...patch}, broken=JSON.stringify(data);
      assert.equal(createGame(data).used,false,JSON.stringify(patch));
      const p=start(new Map([[k,broken],[other,fallback],[last,k]]));
      p.click(380,160,'library');p.frame();
      assert.equal(p.play.point(100,75),undefined);
      p.key('Escape');p.key('Enter');p.play.blur();
      assert.equal(p.files.get(last),other);
      assert.equal(p.files.get(k),broken);
    }
    const workbenches=[{x:Math.ceil(west/16)*16+8,y:top+16},{x:Math.floor(east/16)*16-8,y:bottom}];
    const stations=['furnace','anvil','sawmill','loom','alchemy','kitchen','jeweler','enchanting','forge']
      .map((item,i)=>({x:248+i*16,y:208,item}));
    const valid=JSON.stringify({...base,workbenches,stations});
    const p=start(new Map([[k,valid]]));
    p.key('Enter');p.play.blur();
    assert.equal(p.state().mode,'help');
    const saved=JSON.parse(p.files.get(k));
    assert.deepEqual(saved.workbenches,workbenches);
    assert.deepEqual(saved.stations,stations);
    const changed=start(new Map([[k,valid]]));
    changed.click(380,160,'library');
    const damaged=JSON.stringify({...base,stations:[anvil,anvil]});
    changed.files.set(k,damaged);
    changed.click(120,75,'open:0');changed.play.blur();
    assert.equal(changed.state().mode,'library');
    assert.equal(changed.files.get(k),damaged);
  }
});

test('#435 · Continue skips invalid fallback records before initializing another session',()=>{
  const keys=Array.from({length:6},(_,i)=>'foxlight.slot.'+String(i).repeat(32));
  const data=JSON.parse(modern);
  for(const available of [true,false]){
    const files=new Map(keys.map((k,i)=>[k,[modern,JSON.stringify({...data,stations:[null]}),
      JSON.stringify({...data,chests:{}}),JSON.stringify({...data,bag:[]}),
      JSON.stringify({...data,grid:{}}),available?modern:'{'][i]]));
    let probes=0;
    const play=launcher({storage:{slots:()=>keys,probe(){probes++;},
      getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},sound:{play(){},enable(){}},fullscreen(){}});
    files.set(keys[0],'{');
    const before=new Map(files);
    play.keyDown('Enter');
    assert.equal(probes,available?1:0);
    assert.equal(files.get(last),available?keys[5]:undefined);
    if(available)assert.equal(play.status().species,'wolf');
    else assert.equal(play.status().error,'Нет доступных миров');
    play.blur();
    for(const k of keys.slice(0,available?5:6))assert.equal(files.get(k),before.get(k));
  }
});

test('#437 · reject a broken wallet before entry without rounding or erasing the original balance',()=>{
  const slot='foxlight.slot.'+'7'.repeat(32);
  const patches=[...[-1,1.5,'519',null,false,[],{},Number.MAX_SAFE_INTEGER+1].map(coins=>({coins})),
    ...[-1,5,1.25,'4',null,true,[]].map(coinFifths=>({coins:519,coinFifths}))];
  for(const [k,raw] of [[valley,legacy],[world,modern],[slot,modern]]){
    const base=JSON.parse(raw);
    for(const patch of patches){
      const broken=JSON.stringify({...base,...patch});
      const p=start(new Map([[k,broken]]));
      p.click(380,134,'library');p.frame();
      assert.equal(p.play.point(100,75),undefined,JSON.stringify(patch));
      p.play.blur();
      assert.equal(p.files.get(k),broken);
    }
    const fallback=k===valley?world:valley;
    const damaged=JSON.stringify({...base,coins:12,coinFifths:5});
    const p=start(new Map([[k,damaged],[fallback,k===valley?modern:legacy],[last,k]]));
    p.key('Enter');p.play.blur();
    assert.equal(p.files.get(last),fallback);
    assert.equal(p.files.get(k),damaged);
    const changed=start(new Map([[k,raw]]));
    changed.click(380,160,'library');
    changed.files.set(k,damaged);
    changed.click(120,75,'open:0');changed.play.blur();
    assert.equal(changed.state().mode,'library');
    assert.equal(changed.files.get(k),damaged);
    for(const [coins,coinFifths] of [[0,0],[0,1],[9,2],[519,3],[Number.MAX_SAFE_INTEGER,4]]){
      const valid=start(new Map([[k,JSON.stringify({...base,coins,coinFifths})]]));
      valid.key('Enter');valid.play.blur();
      assert.equal(valid.state().mode,'help');
      const saved=JSON.parse(valid.files.get(k));
      assert.equal(saved.coins??0,coins);
      assert.equal(saved.coinFifths??0,coinFifths);
    }
  }
});

test('#445 · incomplete legacy stock cannot be opened and saved as empty',()=>{
  const slot='foxlight.slot.'+'8'.repeat(32);
  for(const [k,raw] of [[valley,legacy],[world,modern],[slot,modern]]){
    const base=JSON.parse(raw);
    const markers={version:1,materials:['stone'],equipment:[],quick:[]};
    for(const inventory of [undefined,markers]){
      for(const patch of [{bag:[0,1.5,0,0]},{fruit:1.75},{dirt:'10'},{ore:-1},{rareOre:[]},
        {chestKits:1.5},{workbenchKits:null}]){
        const broken=JSON.stringify({...base,inventory,...patch});
        const p=start(new Map([[k,broken]]));
        p.click(380,134,'library');p.frame();
        assert.equal(p.play.point(100,75),undefined);
        p.play.blur();
        assert.equal(p.files.get(k),broken);
      }
    }
    const other=k===valley?world:valley;
    const damaged=JSON.stringify({...base,inventory:markers,ore:'9'});
    const p=start(new Map([[k,damaged],[other,other===world?modern:legacy],[last,k]]));
    p.key('Enter');p.play.blur();
    assert.equal(p.files.get(last),other);
    assert.equal(p.files.get(k),damaged);
    const changed=start(new Map([[k,raw]]));
    changed.click(380,160,'library');
    changed.files.set(k,damaged);
    changed.click(120,75,'open:0');changed.play.blur();
    assert.equal(changed.state().mode,'library');
    assert.equal(changed.files.get(k),damaged);
  }
});

test('#446 · an unreadable wood species cannot silently merge into legacy stock',()=>{
  const slot='foxlight.slot.'+'6'.repeat(32);
  const base=JSON.parse(modern);
  for(const item of ['wood','plank'])for(const species of ['mapel',1,['maple'],{},null]){
    const cell={item,count:2,species};
    const materials=[cell,...Array(14).fill(null)],equipment=Array(15).fill(null);
    const variants=[
      {inventory:{version:2,capacity:30,materials,equipment}},
      {inventory:{version:3,capacity:30,cells:materials.concat(equipment)}},
      {chests:[{id:1,x:264,y:208,slots:[cell]}]},
    ];
    for(const patch of variants){
      const broken=JSON.stringify({...base,...patch});
      const p=start(new Map([[slot,broken],[valley,legacy],[last,slot]]));
      p.click(380,160,'library');p.frame();
      assert.equal(p.play.point(100,75),undefined);
      p.key('Escape');p.key('Enter');p.play.blur();
      assert.equal(p.files.get(last),valley);
      assert.equal(p.files.get(slot),broken);
    }
  }
});

test('#448 · unreadable placed timber stays untouched when continuing another world',()=>{
  const slot='foxlight.slot.'+'8'.repeat(32);
  const base=JSON.parse(modern);
  base.grid.chunks[0]={'18,12':{front:'wood'},'19,12':{front:'dirt'},'20,12':{back:'wood'}};
  assert.ok(createGame({...base,placedWood:{'288,192':'maple'}}).used);
  for(const placedWood of [null,[],1,'wood',{'288,192':'mapel'},{'288,192':['green']},
      {'288,192':null},{'304,192':'green'},{'320,192':'green'},{'336,192':'green'},
      {'288,192,':'green'},{'288,193':'green'},{'0288,192':'green'},{'18,12':'green'}]){
    const data={...base,placedWood};
    assert.equal(createGame(data).used,false);
    const broken=JSON.stringify(data);
    const p=start(new Map([[slot,broken],[valley,legacy],[last,slot]]));
    p.click(380,160,'library');p.frame();
    assert.equal(p.play.point(100,75),undefined);
    p.key('Escape');p.key('Enter');p.play.blur();
    assert.equal(p.files.get(last),valley);
    assert.equal(p.files.get(slot),broken);
  }
});

test('#451 · invalid bed data cannot replace a plant or undo watering on blur',()=>{
  const slot='foxlight.slot.'+'b'.repeat(32);
  const base={...JSON.parse(modern),crops:[-1,4,0],cropKinds:['crop','mint','crop'],watered:[false,true,false]};
  assert.ok(createGame(base).used);
  for(const patch of [
    {cropKinds:null},{cropKinds:{1:'mint'}},{cropKinds:['crop','mint']},
    {cropKinds:['crop','mnt','crop']},{cropKinds:['mint','mint','crop']},
    {watered:[false,1,false]},{watered:[true,true,false]},{watered:{}},{watered:[false,true]},
    {crops:[-1,-0.5,0]},{crops:[-1,12.01,0]},{crops:[-1,4,9.01]},
  ]){
    const data={...base,...patch};
    assert.equal(createGame(data).used,false);
    const broken=JSON.stringify(data);
    const p=start(new Map([[slot,broken],[valley,legacy],[last,slot]]));
    p.click(380,160,'library');p.frame();
    assert.equal(p.play.point(100,75),undefined);
    p.key('Escape');p.key('Enter');p.play.blur();
    assert.equal(p.files.get(last),valley);
    assert.equal(p.files.get(slot),broken);
  }
});

test('#452 · Continue scans a long unavailable prefix once in preferred order',()=>{
  const keys=Array.from({length:4096},(_,i)=>'foxlight.slot.'+i.toString(16).padStart(32,'0'));
  const preferred=keys[2048];
  for(const available of [false,true]){
    const files=new Map([[last,preferred],[preferred,modern]]);
    if(available)files.set(keys.at(-1),modern);
    const reads=[];
    const p=launcher({storage:{slots:()=>keys,probe(){},
      getItem(k){if(k.startsWith('foxlight.slot.'))reads.push(k);return files.get(k)??'null';},
      setItem(k,v){files.set(k,v);}},sound:{play(){},enable(){}},fullscreen(){}});
    files.set(preferred,'null');
    reads.length=0;
    p.keyDown('Enter');
    assert.deepEqual(reads,[preferred,...keys.filter(k=>k!==preferred)]);
    assert.equal(files.get(last),available?keys.at(-1):preferred);
    if(available)assert.equal(p.status().species,'wolf');
    else assert.equal(p.status().error,'Нет доступных миров');
  }
});

test('#454 · the catalog checks fluid against edited fronts before generating the map',()=>{
  const slot='foxlight.slot.'+'c'.repeat(32);
  for(const [k,raw] of [[valley,legacy],[slot,modern]]){
    const base=JSON.parse(raw);
    base.grid.chunks[0]={'18,12':{front:'wood'},'17,12':{back:'wood'},'16,14':{front:null}};
    for(const type of ['water','lava','honey','poison','dew']){
      const broken=JSON.stringify({...base,water:[[288,192,type]]});
      const p=start(new Map([[k,broken],[world,modern],[last,k]]));
      p.click(380,160,'library');p.frame();
      assert.equal(p.play.point(100,75),undefined);
      p.key('Escape');p.key('Enter');p.play.blur();
      assert.equal(p.files.get(last),world);
      assert.equal(p.files.get(k),broken);
    }
    const cells=[[272,192],[256,224,'honey'],[288,176,'dew']];
    const valid=JSON.stringify({...base,water:cells});
    const p=start(new Map([[k,valid]]));
    p.click(380,160,'library');p.click(120,75,'open:0');
    assert.equal(p.state().mode,'play');
    p.play.blur();
    assert.deepEqual(JSON.parse(p.files.get(k)).water,cells);
  }
});

test('#463 · invalid rewards cannot become one coin or erase a dropped trophy',()=>{
  const slot='foxlight.slot.'+'d'.repeat(32);
  const base=JSON.parse(modern);
  const coin={x:256,y:208};
  for(const coinDrops of [null,{},[null],[{}],...[
    {x:base.x,y:-1e8},{coin:'false'},{spark:1},{coin:false},
    {amount:-1},{amount:0},{amount:1.5},{amount:'5'},{amount:null},{amount:81},
    {treasure:'bad',amount:3},{treasure:'greedRing',amount:14},
    {treasure:'mimicHeart',amount:31},{treasure:'fangBlade',fang:{}},
    {treasure:'goldGlove',fang:{item:'fangBlade'}},
  ].map(patch=>[coin,{...coin,...patch}])]){
    const data={...base,coinDrops};
    assert.equal(createGame(data).used,false);
    const broken=JSON.stringify(data);
    const p=start(new Map([[slot,broken],[valley,legacy],[last,slot]]));
    p.click(380,160,'library');p.frame();
    assert.equal(p.play.point(100,75),undefined);
    p.key('Escape');p.key('Enter');p.play.blur();
    assert.equal(p.files.get(last),valley);
    assert.equal(p.files.get(slot),broken);
  }
});

test('#470 · malformed spell data cannot erase learned magic through the catalog or blur',()=>{
  const flags=['lit','knowsSpark','grimoire','knowsIce','knowsSummon','knowsBarrier','knowsHeal','knowsWind','knowsEarth'];
  const learned=Object.fromEntries(flags.map(key=>[key,true]));
  for(const [key,base,other,good] of [[valley,legacy,world,modern],[world,modern,valley,legacy]]){
    const data={...JSON.parse(base),...learned,sparkHits:10};
    for(const patch of [...flags.map(k=>({[k]:'true'})),{lit:null},{grimoire:1},
      {sparkHits:11},{sparkHits:-1},{sparkHits:1.5},{magicCycle:3},{magicCycle:'1'}]){
      const raw=JSON.stringify({...data,...patch});
      const p=start(new Map([[key,raw],[last,key],[other,good]]));
      p.click(380,160,'library');p.frame();
      assert.equal(p.play.point(100,75),undefined);
      p.key('Escape');p.key('Enter');p.play.blur();
      assert.equal(p.state().mode,'help');
      assert.equal(p.files.get(last),other);
      assert.equal(p.files.get(key),raw);
    }
  }
});

test('#472 · unreadable profession records cannot be replaced with a fresh level on blur',()=>{
  const slot='foxlight.slot.'+'f'.repeat(32);
  const base=JSON.parse(modern);
  const tracks=base.professions.professions;
  for(const professions of [null,[],{}, {...base.professions,version:2},
    ...[null,[],{unknown:{xp:5}},...[null,{}, {xp:'40'},{xp:1.2},{xp:-1},{xp:91},
      {xp:40,carry:1},{xp:40,carry:-0.1}].map(magic=>({...tracks,magic}))]
      .map(professions=>({professions})),
    ...[null,'1',[2],[''],['a','a'],['x'.repeat(65)],Array.from({length:513},(_,i)=>String(i))]
      .map(harvested=>({professions:tracks,harvested}))]){
    const raw=JSON.stringify({...base,professions});
    const p=start(new Map([[slot,raw],[valley,legacy],[last,slot]]));
    p.click(380,160,'library');p.frame();
    assert.equal(p.play.point(100,75),undefined);
    p.key('Escape');p.key('Enter');p.play.blur();
    assert.equal(p.files.get(last),valley);
    assert.equal(p.files.get(slot),raw);
  }
});

test('#475 · invalid planting counters and duplicate crop identifiers stay out of Continue',()=>{
  const base=JSON.parse(legacy);
  for(const patch of [
    ...[null,-1,1.5,'1',Number.MAX_SAFE_INTEGER+1].map(cropSeq=>({cropSeq})),
    ...[{},null,[null],['x','x',null],[0,null,null],['',null,null],['x'.repeat(65),null,null]]
      .map(cropKeys=>({cropKeys})),
  ]){
    const raw=JSON.stringify({...base,...patch});
    const p=start(new Map([[valley,raw],[last,valley],[world,modern]]));
    p.click(380,160,'library');p.frame();
    assert.equal(p.play.point(100,75),undefined);
    p.key('Escape');p.key('Enter');p.play.blur();
    assert.equal(p.files.get(last),world);
    assert.equal(p.files.get(valley),raw);
  }
});

test('#485 · held Backspace edits only a nonempty draft after selection',()=>{
  for (const scale of [100,90,80]) {
    const p=start(new Map([['foxlight.settings.v1',JSON.stringify({scale})]]),scale);
    const enabled=()=>p.play.commandEnabled('Backspace');
    assert.equal(enabled(),false);
    p.key('Enter');
    p.click(100,80,'name');
    assert.equal(enabled(),false);
    p.key('Text','Северный');
    assert.equal(enabled(),true);
    for(let i=0;i<3;i++)p.key('Backspace');
    p.click(100,125,'seed');
    assert.equal(enabled(),false);
    p.key('Backspace');
    assert.equal(enabled(),false);
    p.key('Text','42000');
    for(let i=0;i<3;i++){
      assert.equal(enabled(),true);
      p.key('Backspace');
    }
    p.key('Enter');
    assert.equal(enabled(),false);
    p.click(340,245,'launch');
    assert.equal(enabled(),false);
    const save=JSON.parse(p.files.get(p.slots()[0]));
    assert.equal(save.worldName,'Север');
    assert.equal(save.mapSpec.seed,42);
    p.key('Escape');
    assert.equal(enabled(),false);
  }
});

for(const [panel,tabs] of [['setup',8],['abilities',3],['difficulty',1]]){
  test('#492 · number shortcuts move the existing '+panel+' choice before Enter',()=>{
    for(const scale of [100,90,80])for(const redraw of [false,true]){
      const p=start(new Map([['foxlight.settings.v1',JSON.stringify({scale})]]),scale);
      p.key('Enter');
      if(panel==='abilities')p.click(350,190,'abilities');
      if(panel==='difficulty')p.click(120,205,'difficulty');
      for(let n=0;n<tabs;n++)p.key('Tab');
      p.key('Digit3','3');
      if(redraw)p.frame();
      p.key('Enter');
      assert.equal(p.state().mode,panel);
      if(panel!=='setup')p.key('Escape');
      p.click(340,245,'launch');
      assert.equal(p.state().mode,'play');
      const data=JSON.parse(p.files.get(p.slots()[0]));
      if(panel==='difficulty')assert.equal(data.rules.mode,2);
      else assert.equal(data.species,'wolf');
    }
  });
}

test('#496 · invalid boss histories survive selection, Continue and blur without a partial rewrite',()=>{
  const keys=['a','b'].map(c=>'foxlight.slot.'+c.repeat(32));
  const ok=JSON.stringify({...JSON.parse(modern),species:'cat'});
  for(const patch of [
    {bossWins:'valley'},{bossWins:{0:'sky'}},{bossWins:null},{bossWins:['valley','unknown']},
    {bossWins:['sky','constructor']},{bossWins:['desert',null]},{bossWins:['valley',2]},
    {bossRematchWins:'sky'},{bossRematchWins:['sky',{}]},{bossRematchWins:null},
  ]) {
    const raw=JSON.stringify({...JSON.parse(modern),bossWins:['sky'],...patch});
    assert.equal(createGame(JSON.parse(raw)).used,false);
    const files=new Map([[keys[0],raw],[keys[1],ok],[last,keys[0]]]);
    const p=start(files);
    p.click(380,160,'library');p.frame();
    assert.equal(p.play.point(120,74),undefined);
    p.key('Escape');p.key('Enter');
    assert.equal(p.state().species,'cat');
    p.play.blur();
    assert.equal(files.get(keys[0]),raw);
    assert.equal(files.get(last),keys[1]);
  }
});

test('#502 · refused probes allocate no scenery and two successful slots share it',t=>{
  const upload=globalThis.nativeUpload;
  t.after(()=>{if(upload===undefined)delete globalThis.nativeUpload;else globalThis.nativeUpload=upload;});
  let layers=0,offline=true;
  globalThis.nativeUpload=()=>{layers++;return -1;};
  const keys=['a','b'].map(c=>'foxlight.slot.'+c.repeat(32));
  const files=new Map([[keys[0],modern],[keys[1],JSON.stringify({...JSON.parse(modern),species:'cat'})]]);
  const p=launcher({storage:{slots:()=>keys,probe(){if(offline)throw Error('offline');},
    getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},sound:{enable(){},play(){}},fullscreen(){}});
  p.keyDown('Enter');
  assert.equal(p.status().mode,'title');
  assert.equal(layers,0);
  offline=false;
  p.keyDown('Enter');
  assert.equal(p.status().species,'wolf');
  assert.ok(layers>0);
  p.frame(1);
  p.keyDown('Escape');p.frame(2);
  assert.equal(p.point(256,275)?.id,'worlds');
  p.pointerDown(0,256,275,false);
  p.frame(3);
  assert.equal(p.point(380,160)?.id,'library');
  p.pointerDown(0,380,160,false);
  p.frame(4);
  const loaded=layers;
  assert.equal(p.point(130,105)?.id,'open:1');
  p.pointerDown(0,130,105,false);
  assert.equal(p.status().species,'cat');
  assert.equal(layers,loaded);
});

test('#509 · chest and workshop hover stay static within a slot until an item is picked up',()=>{
  const raw=JSON.stringify({...JSON.parse(modern),x:264,y:208,
    chests:[{id:1,x:248,y:208,slots:[{item:'wood',count:3}]}]});
  for(const scale of [80,90,100]){
    const p=start(new Map([[world,raw],['foxlight.settings.v1',JSON.stringify({scale})]]),scale);
    const move=(x,y)=>p.play.movePointer(256+(x-256)*scale/100,144+(y-144)*scale/100);
    p.key('Enter');p.key('Tab');
    p.click(337,60,'chests');
    p.frame();
    assert.deepEqual(move(275,90),{hit:true,redraw:true});
    const slot=Buffer.from(p.frame());
    assert.deepEqual(move(288,95),{hit:true,redraw:false});
    assert.ok(slot.equals(Buffer.from(p.frame())));
    assert.deepEqual(move(308,95),{hit:true,redraw:true});
    assert.ok(!slot.equals(Buffer.from(p.frame())));
    p.click(240,25,'chestCraft');
    p.frame();
    assert.deepEqual(move(32,79),{hit:true,redraw:true});
    const recipe=Buffer.from(p.frame());
    assert.deepEqual(move(110,84),{hit:true,redraw:false});
    assert.ok(recipe.equals(Buffer.from(p.frame())));
    p.click(360,25,'chestCraft');
    p.click(284,92,'take:0');p.frame();
    move(308,95);
    const carried=Buffer.from(p.frame());
    assert.deepEqual(move(314,95),{hit:true,redraw:true});
    assert.ok(!carried.equals(Buffer.from(p.frame())));
  }
});

test('#510 · invalid entrances and forest wins cannot be rewritten on blur',()=>{
  const key='foxlight.slot.'+'a'.repeat(32),base=JSON.parse(modern);
  const blue=base.gates.find(p=>p.color==='blue'),room=base.gates.find(p=>p.room);
  const red=base.gates.find(p=>p.biome==='depths');
  for(const patch of [
    ...['bad',null,[null],[blue,blue],[red,{...red,biome:undefined}],
      [{...blue,x:1e6}],[{...room,y:room.y+.5}],[{...blue,color:'purple'}],
      [{...blue,color:'red-valley'}],[{...blue,color:'constructor'}],[{...blue,room:126}],
      [{...room,room:String(room.room)}],[{...room,room:999}],[{...red,biome:'bad'}],
    ].map(gates=>({gates})), ...[null,-1,11,1.5,'8'].map(forestWins=>({forestWins})),
  ]){
    const raw=JSON.stringify({...base,worldName:'Север',...patch});
    assert.equal(createGame(JSON.parse(raw)).used,false,JSON.stringify(patch));
    const files=new Map([[key,raw],[last,key]]),p=start(files);
    p.key('Enter');p.play.blur();
    assert.equal(p.state().mode,'setup');
    assert.equal(files.get(key),raw);
  }
});

test('#512 · corrupted cave reward and relic records leave the world file untouched',()=>{
  const key='foxlight.slot.'+'a'.repeat(32),base=JSON.parse(modern);
  const records=[null,[],{}, {next:0},{next:1.5},{next:2**53},{next:'2'},
    {next:2,1:-1},{next:2,3:2},{next:3,1:1,3:1},{next:2,1:null},{next:2,2:0}];
  for(const greenPortal of [null,'bad',[],{claimed:1},{claimed:null},{claimed:'true'},
    ...[null,[],false,{126:{next:1}},...records.map(r=>({128:r}))].map(relics=>({claimed:true,relics}))]){
    const raw=JSON.stringify({...base,worldName:'Север',greenPortal});
    assert.equal(createGame(JSON.parse(raw)).used,false,JSON.stringify(greenPortal));
    const files=new Map([[key,raw],[last,key]]),p=start(files);
    p.key('Enter');p.play.blur();
    assert.equal(p.state().mode,'setup');
    assert.equal(files.get(key),raw);
  }
});

test('#514 · idle menus ignore unbound keys but still redraw shortcuts and navigation',()=>{
  const p=start();
  function check(mode,shortcut){
    assert.equal(p.state().mode,mode);
    p.frame();
    for(const key of ['ShiftLeft','AltLeft','KeyB','Text','Backspace'])assert.equal(p.key(key),null);
    if(shortcut)assert.notEqual(p.key(shortcut),null);
    assert.notEqual(p.key('Tab','',true),null);
    assert.notEqual(p.key('ArrowRight'),null);
    assert.notEqual(p.key('Escape'),null);
  }
  p.click(380,134,'library');check('library');
  p.click(380,190,'settings');p.click(240,165,'combat');check('combat','Digit1');check('settings');
  p.click(380,161,'create');p.click(350,190,'abilities');check('abilities','Digit2');
  p.click(120,205,'difficulty');check('difficulty','Digit3');
});

test('#519 · corrupted mini-boss records cannot erase a win or reset a fight on blur',()=>{
  const key='foxlight.slot.'+'a'.repeat(32),base=JSON.parse(modern),p=base.miniSites[0];
  for(const miniSites of ['bad',null,[null],[p,{...p,hp:0}],
    ...[{biome:'frost'},{biome:'unknown'},{x:-1e6},{y:0.5},{offset:0},
      {stepped:true},{stepped:'yes'},{hp:0,swordRemainder:10},{hp:2,swordRemainder:500},
      {hp:1,swordRemainder:-501},{hp:2,swordRemainder:0.1},{hp:-1},{hp:151},{hp:13,hpScale:undefined},{hp:'0'},{hp:null}].map(patch=>[{...p,...patch}])]){
    const raw=JSON.stringify({...base,worldName:'Север',miniSites});
    assert.equal(createGame(JSON.parse(raw)).used,false,JSON.stringify(miniSites));
    const files=new Map([[key,raw],[last,key]]),h=start(files);
    h.key('Enter');h.play.blur();
    assert.equal(h.state().mode,'setup');
    assert.equal(files.get(key),raw);
  }
});

test('#525 · a failed folder probe stops Continue before any other world opens',()=>{
  const keys=['a','b','c'].map(c=>'foxlight.slot.'+c.repeat(32));
  for(const transient of [true,false]){
    let probes=0,offline=true;
    const reads=[],writes=[];
    const play=launcher({storage:{slots:()=>keys,
      probe(){probes++;if(offline && (!transient || probes===1))throw Error('offline');},
      getItem(k){if(keys.includes(k)){reads.push(k);return modern;}},
      setItem(k,v){writes.push([k,v]);}},sound:{play(){},enable(){}},fullscreen(){}});
    reads.length=0;
    play.keyDown('Enter');
    assert.equal(play.status().mode,'title');
    assert.equal(play.status().error,'Папка миров недоступна для записи');
    play.blur();
    assert.equal(probes,1);
    assert.deepEqual(reads,[keys[0]]);
    assert.deepEqual(writes,[]);
    offline=false;
    play.keyDown('Enter');
    assert.equal(play.status().mode,'play');
    assert.equal(probes,2);
    assert.deepEqual(writes,[[last,keys[0]]]);
  }
});

test('#531 · invalid furnishings, occupied footprints and lost displays never overwrite a world',()=>{
  const slot='foxlight.slot.'+'e'.repeat(32);
  const bed={item:'bed',x:32,y:80},sign={item:'sign',x:48,y:80,text:'Дом'};
  const rack={item:'rack',x:96,y:80,display:{item:'axe',count:1,instanceId:'found:axe'}};
  for(const [key,base] of [[valley,legacy],[slot,modern]]){
    for(const patch of [
      ...[{},null,[null],[{...sign,item:'other'}],[{...bed,x:31}],[bed,sign],
        [rack,{...sign,x:96,y:64}],[rack,{...rack,x:128}],
        [{...rack,display:{...rack.display,instanceId:'starter:axe'}}],
        [{...sign,display:rack.display}],[{...rack,display:{...rack.display,count:2}}],
        [{...bed,y:999999}]].map(decor=>({decor})),
      {decor:[bed],bed:{x:48,y:80}},{bed:{x:32,y:80}},
      {decor:[bed],workbenches:[{x:56,y:96}]},
    ]){
      const raw=JSON.stringify({...JSON.parse(base),...patch});
      const files=new Map([[key,raw],[last,key]]),p=start(files);
      p.key('Enter');p.play.blur();
      assert.equal(files.get(key),raw,JSON.stringify(patch));
      assert.equal(p.state().mode,'setup');
      assert.equal(createGame(JSON.parse(raw)).used,false);
    }
    const decor=[bed,rack,{...sign,x:64},{item:'shelf',x:128,y:80}];
    const raw=JSON.stringify({...JSON.parse(base),decor,bed:{x:32,y:80}});
    const files=new Map([[key,raw],[last,key]]),p=start(files);
    p.key('Enter');p.play.blur();
    assert.equal(p.state().mode,'help');
    const saved=JSON.parse(files.get(key));
    assert.deepEqual(saved.decor,decor);
    assert.deepEqual(saved.bed,{x:32,y:80});
    assert.equal(createGame(saved).used,true);
  }
});

test('#533 · unreadable tanks and pump controls stay out of Continue without rewriting the slot',()=>{
  const slot='foxlight.slot.'+'c'.repeat(32);
  const tank={item:'tank',x:32,y:80,liquid:'water',amount:6};
  const pump={item:'pump',x:48,y:80,enabled:true,reverse:true,elapsed:.5};
  for(const [key,base] of [[valley,legacy],[slot,modern]]){
    const data=JSON.parse(base);
    for(const broken of [
      ...[{liquid:'other'},{liquid:null},{liquid:undefined},{amount:0},{amount:-1},
        {amount:2.5},{amount:9},{amount:'6'},{amount:null}].map(p=>({...tank,...p})),
      ...[{enabled:1},{reverse:'false'},{elapsed:-1},{elapsed:1},{elapsed:'0'},
        {enabled:false}].map(p=>({...pump,...p})),
    ]){
      const raw=JSON.stringify({...data,decor:[broken]});
      const files=new Map([[key,raw],[last,key]]),p=start(files);
      p.key('Enter');p.play.blur();
      assert.equal(files.get(key),raw,JSON.stringify(broken));
      assert.equal(p.state().mode,'setup');
    }
    const decor=[tank,pump,{item:'tank',x:64,y:80,amount:0,liquid:null}];
    const files=new Map([[key,JSON.stringify({...data,decor})],[last,key]]),p=start(files);
    p.key('Enter');p.play.blur();
    assert.equal(p.state().mode,'help');
    assert.deepEqual(JSON.parse(files.get(key)).decor,decor);
  }
});

test('#538 · painted walls retain both layers and damaged finishes never overwrite a slot',()=>{
  const slot='foxlight.slot.'+'e'.repeat(32);
  const front={x:32,y:80,layer:'front',color:'red',texture:'boards'};
  const back={...front,layer:'back',color:'gold',texture:'brick'};
  for(const [key,base] of [[valley,legacy],[slot,modern]]){
    const data={...JSON.parse(base),grid:{version:1,chunks:{0:{'2,5':{front:'dirt',back:'stone'}}}}};
    for(const finishes of [null,{},[null],[front,{...front,color:'gold'}],
      ...[{x:33},{y:999999},{layer:'other'},{color:'blue'},{texture:null},{x:48}].map(p=>[{...front,...p}])]){
      const raw=JSON.stringify({...data,finishes});
      const files=new Map([[key,raw],[last,key]]),p=start(files);
      p.key('Enter');p.play.blur();
      assert.equal(files.get(key)===raw,true,JSON.stringify(finishes));
      assert.notEqual(p.state().mode,'help');
    }
    const map=createGame(JSON.parse(base)).map;
    const y=map.ground(32);
    assert.ok(['stone','dirt'].includes(map.baseAt(32,y,'front')));
    const finishes=[front,back,{...front,y}];
    const files=new Map([[key,JSON.stringify({...data,finishes})],[last,key]]);
    for(let i=0;i<2;i++){
      const p=start(files);
      p.key('Enter');p.play.blur();
      assert.equal(p.state().mode,'help');
      assert.deepEqual(JSON.parse(files.get(key)).finishes,finishes);
    }
  }
});

test('#542 · quick settings clicks remain active until the actual layout changes',()=>{
  for(const scale of [80,90,100])for(const fail of [false,true])for(const id of ['scale','weather']){
    const files=new Map([['foxlight.settings.v1',JSON.stringify({scale,weather:true})]]);
    const p=start(files,scale);
    p.key('Tab','',true);p.key('Enter');
    assert.equal(p.state().mode,'settings');
    p.fail(fail);
    p.click(256,id==='scale'?73:104,id);
    p.fail(false);
    const y=144+(135-144)*scale/100;
    p.play.pointerDown(0,256,y,false,false);
    p.play.release(0,256,y);
    const resized=id==='scale' && !fail;
    assert.equal(p.state().mute,!resized,[scale,fail,id].join('/'));
    assert.equal(p.state().weather,id!=='weather' || fail);
    assert.equal(p.state().scale,resized?({100:90,90:80,80:100})[scale]:scale);
    const next=start(files);
    for(const option of ['scale','weather','mute'])assert.equal(next.state()[option],p.state()[option]);
  }
});
