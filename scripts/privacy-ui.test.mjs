import test from 'node:test';
import assert from 'node:assert/strict';
import { launcher } from '../game/launcher.js';
import { drawTitle } from '../game/title-screen.js';
import { Screen } from '../game/art.js';
import { text } from '../game/type.js';
import { createGame, snapshot } from '../game/world.js';

function setup({scale=100,online=false,world=false,enabled=true,net}={}) {
  const files=new Map([['foxlight.settings.v1',JSON.stringify({scale})]]);
  if(world)files.set('foxlight.valley.v1',JSON.stringify(snapshot(createGame())));
  const calls=[], status={statistics:false,crashes:false,online,warning:'',statisticsCount:0,crashesCount:0};
  let current,now=0;
  const diagnostics={
    status:()=>({...status}),
    setConsent(id,value) {
      calls.push([id,value]);
      if(status.warning)return false;
      status[id]=value;
      return true;
    },
    wrap(base,getWorld){current=getWorld;return base;},
  };
  const game=launcher({storage:{slots:()=>[],probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},
    sound:{play(){},enable(){}},fullscreen(){},net,diagnostics:enabled?diagnostics:undefined});
  const frame=()=>game.frame(now+=40,512,288);
  const mode=expected=>assert.equal(game.status().mode,expected);
  const keys=(...names)=>names.forEach(k=>game.keyDown(k));
  function click(id,x,y,secondary=false) {
    frame();
    x=256+(x-256)*scale/100;
    y=144+(y-144)*scale/100;
    assert.equal(game.point(x,y)?.id,id);
    game.pointerDown(secondary?1:0,x,y,secondary,false);
    game.release(secondary?1:0,x,y);
  }
  return {calls,status,current,game,frame,mode,keys,click,files};
}

for(const scale of [80,90,100]) {
  test('#619 · separate keyboard consent, visible disclosure and default refusal at '+scale+'%',()=>{
    const {game,frame,mode,calls,keys}=setup({scale});
    keys('Tab','Tab','Tab','Enter');
    mode('settings');
    keys(...Array(6).fill('Tab'),'Enter');
    mode('privacy');
    assert.equal(game.needsTimedFrame(),false);
    keys('Tab','Enter');
    mode('privacy-confirm');
    assert.equal(game.needsTimedFrame(),false);
    frame();
    keys('Enter');
    mode('privacy');
    keys('Tab','Tab','Enter','Escape');
    mode('privacy');
    keys('Tab','Enter','Tab','Enter');
    mode('privacy-confirm');
    assert.deepEqual(calls,[]);
    frame();
    keys('Enter');
    mode('privacy');
    assert.deepEqual(calls,[['statistics',true]]);
    keys('Tab','Tab','Enter');
    frame();
    keys('Tab','Enter');
    mode('privacy');
    keys('Tab','Enter');
    mode('privacy');
    assert.deepEqual(calls,[['statistics',true],['crashes',true],['statistics',false]]);
    keys('Escape');mode('settings');
    keys('Escape');mode('title');
  });

  test('#619 · mouse control from pause and main menu at '+scale+'%',()=>{
    const {game,frame,mode,calls,keys,click,current}=setup({scale,world:true,online:true,net:()=>''});
    assert.equal(current(),null);
    keys('Enter');
    mode('play');
    const world=current();
    assert.ok(world);
    keys('Escape');
    click('settings',350,230);
    click('privacy',350,245);
    mode('privacy');
    assert.equal(current(),null);
    click('crashes',256,159,true);
    mode('privacy');
    click('crashes',256,159);
    mode('privacy-confirm');
    assert.equal(game.point(365,244),undefined);
    click('back',146,244);
    mode('privacy');
    assert.deepEqual(calls,[]);
    click('crashes',256,159);
    click('allow',365,244);
    assert.deepEqual(calls,[['crashes',true]]);
    click('back',90,245);
    click('back',90,245);
    mode('help');
    assert.equal(current(),world);
    click('worlds',256,275);
    mode('title');
    click('settings',380,218);
    click('privacy',350,245);
    click('crashes',256,159);
    mode('privacy');
    assert.deepEqual(calls,[['crashes',true],['crashes',false]]);
    keys('Escape','Escape','Enter');
    frame();
    mode('play');
  });
}

test('#619 · the host can admit a guest while reading the crash disclosure and sees real save failures',()=>{
  const events=[];
  const {game,keys,click,frame,mode,files}=setup({world:true,net(op){
    if(op==='identity')return 'a'.repeat(32);
    if(op==='code')return '123456';
    if(op==='poll')return JSON.stringify(events.splice(0));
    return '1';
  }});
  keys('Enter','F6','Escape');
  assert.equal(game.status().network,'host');
  for(const [id,x,y,target] of [['settings',350,230,'settings'],['privacy',350,245,'privacy'],['crashes',256,159,'privacy-confirm']]) {
    click(id,x,y);
    mode(target);
    assert.equal(game.status().persistence,true);
  }
  events.push(['open',1,''],['data',1,'FOX2 123456'],['data',1,'P'+'b'.repeat(32)+':cat']);
  frame();
  assert.equal(game.status().players,2);
  const key='foxlight.valley.v1', saved=files.get(key);
  files.set(key,'different world');
  game.save();
  assert.equal(game.status().persistence,false);
  files.set(key,saved);
  game.save();
  assert.equal(game.status().persistence,true);
  mode('privacy-confirm');
});

test('#619 · a failed write never presents an unsaved consent as active',()=>{
  const {game,mode,click,calls,status}=setup();
  click('settings',380,190);
  click('privacy',350,245);
  status.warning='Ошибка записи настроек';
  click('statistics',256,106);
  click('allow',365,244);
  mode('privacy');
  assert.ok(game.status().error);
  status.warning='';
  click('statistics',256,106);
  mode('privacy-confirm');
  click('allow',365,244);
  status.warning='Ошибка записи настроек';
  click('statistics',256,106);
  mode('privacy');
  assert.ok(game.status().error);
  click('statistics',256,106);
  assert.deepEqual(calls,[['statistics',true],['statistics',true],['statistics',false],['statistics',false]]);
});

test('#619 · the launcher without a diagnostics provider keeps its original controls',()=>{
  const {game,frame,mode,click,keys}=setup({enabled:false});
  click('settings',380,190);
  frame();
  assert.equal(game.point(350,245),undefined);
  keys(...Array(6).fill('Tab'),'Enter');
  mode('title');
});

test('#619 · panel text fits the actual font and distinguishes local and online consent',()=>{
  for(const online of [true,false])for(const purpose of ['statistics','crashes']) {
    for(const mode of ['privacy','privacy-confirm','settings']) {
      const privacy={online,statistics:true,crashes:false,statisticsCount:999999,crashesCount:0,warning:'Ш'.repeat(38)};
      const app={mode,hasDiagnostics:true,purpose,privacy,px:-1,py:-1};
      const screen=new Screen(), pixels=new Set();
      // Observe actual glyphs before clipping, excluding frame corners and text shadows.
      screen.p=(x,y,color)=>{
        if(color==='101d2c'||color==='20172d')return;
        assert.ok(x>=44&&x<468&&y>=30&&y<256,mode+' '+x+','+y);
        const pos=y*screen.w+x;
        assert.ok(!pixels.has(pos),'overlapping letters');
        pixels.add(pos);
      };
      drawTitle(screen,app,0,true);
      for(const a of app.hits)for(const b of app.hits)if(a!==b)
        assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y);
      const expected={p:(x,y)=>assert.ok(pixels.has(y*screen.w+x))};
      if(mode==='privacy')text(expected,online?'Получатель данных · команда Foxlight':
        'Только на этом устройстве · без отправки',44,61,'',0,1,0);
      if(mode!=='privacy-confirm')continue;
      text(expected,purpose==='statistics'?'До 90 дней':'До 30 дней',456,86,'',1,1,0);
      if(purpose==='statistics')text(expected,'В гостях не учитываем входы в биомы и победы над боссами.',56,128,'',0,1,0);
      else text(expected,'Версии игры и ОС, время сбоя, режим, код и тип ошибки.',56,102,'',0,1,0);
      text(expected,online?'Разрешить сбор и отправку':'Разрешить сбор',365.5,240,'',.5,1,0);
    }
  }
});
