import test from 'node:test';
import assert from 'node:assert/strict';
import {weatherAt} from '../game/weather.js';
import {advanceClock,calendar,daySeconds,minutesAt} from '../game/calendar.js';
import {createGame,tick,snapshot,STEP,time} from '../game/world.js';
import {renderer} from '../game/render.js';
import {Screen} from '../game/art.js';
import {text,width} from '../game/type.js';
import {hud} from '../game/ui.js';

test('the previous 17:20 clock and five game minutes per second remain intact',()=>{
  const g=createGame();
  for(const seconds of [0,1,80,160,288,3600]) {
    g.clock=seconds;assert.equal(time(g),1040+seconds*5);
  }
});
test('three days per season for two years, including the midnight boundary',()=>{
  for(const period of [240,288,360]) {
    for(let days=0;days<=24;days++) {
      const t=days*period;
      assert.deepEqual(calendar(t,period),{day:days+1,season:['Весна','Лето','Осень','Зима'][Math.floor(days/3)%4]});
      const midnight=t+period*400/1440;
      assert.equal(calendar(midnight-STEP,period).day,days+1);
      assert.equal(calendar(midnight,period).day,days+2);
      assert.equal(Math.round(minutesAt(midnight,period)),(days+1)*1440);
    }
  }
});
test('a walk over each season boundary survives reload in both world formats',()=>{
  for(const spec of [undefined,{seed:42,size:'small',generatorVersion:7}]) {
    const g=createGame(undefined,'cat',spec);
    g.used=true;
    for(let i=1;i<=4;i++) {
      g.clock=(3*i-1)*daySeconds+80-STEP;
      const loaded=createGame(JSON.parse(JSON.stringify(snapshot(g))));
      assert.equal(calendar(loaded.clock).day,3*i);
      tick(loaded,STEP,{left:true});
      assert.deepEqual(calendar(loaded.clock),{day:3*i+1,season:['Лето','Осень','Зима','Весна'][i-1]});
      assert.equal(createGame(snapshot(loaded)).clock,loaded.clock);
    }
  }
});
test('season label changes within the clock even at the same time of day',()=>{
  const draw=renderer(),g=createGame(),rows=new Set();
  for(let i=0;i<4;i++) {
    g.clock=i*3*daySeconds;
    const frame=draw(g,{mode:'play',px:-1,py:-1});
    const pixels=[];
    for(let y=12;y<23;y++)for(let x=389;x<414;x++)pixels.push(frame.data[y*frame.w+x]);
    rows.add(pixels.join(','));
  }
  assert.equal(rows.size,4);
});

test('timed walks from 17:20 to first midnight at three candidate day lengths',()=>{
  for(const [period,seconds] of [[240,200/3],[288,80],[360,100]]) {
    const g=createGame();
    let right=false,turns=0;
    for(let i=0;i<101/STEP && calendar(g.clock,period).day===1;i++) {
      if(right?g.h.x>=252:g.h.x<=180){right=!right;turns++;}
      tick(g,STEP,{right,left:!right});
    }
    assert.ok(turns>5 && g.h.hp>0);
    assert.ok(Math.abs(g.clock-seconds)<STEP, String(g.clock));
    assert.equal(calendar(g.clock,period).day,2);
    assert.equal(calendar(g.clock-STEP,period).day,1);
  }
});

test('long dates fit between the sun and sound button even during a save warning',()=>{
  const g=createGame(),app={mode:'play',managed:true,persistence:false};
  for(const day of [1,99,999,9999,99999,999999,3472223,488671834561]) {
    g.clock=(day-1)*daySeconds;
    const label=calendar(g.clock).season+' '+day;
    const actual=new Screen(),expected=new Screen();
    hud(actual,g,0,app);
    const center=Math.min(414,436-Math.floor(width(label)/2));
    text(expected,label,center,15,'fff1c8',0.5);
    text(expected,'17:20',center,25,'ffcb62',0.5);
    const warning='Сбой записи · повторяем';
    const noticeX=day===488671834561?366-(width(label)-45)-15-Math.ceil(width(warning)/2):256;
    text(expected,warning,noticeX,17,'ff9980',0.5,1,2);
    for(let i=0;i<expected.w*34;i++) if(expected.data[i])
      assert.equal(actual.data[i],expected.data[i],label+' at '+i);
    assert.equal(app.hits.find(h=>h.id==='mute').x,446);
  }
});

test('both saves keep advancing across one billion seconds without losing the world',()=>{
  for(const spec of [undefined,{seed:42,size:'small',generatorVersion:9}]) {
    const save=snapshot(createGame(undefined,'cat',spec));
    const load=data=>createGame(JSON.parse(JSON.stringify(data)));
    let g=load({...save,clock:1e9});
    for(let i=0;i<3;i++) {
      const before=g.clock;
      tick(g,STEP,{left:true});
      const expected=g.clock;
      assert.ok(expected>before);
      g=load(snapshot(g));
      assert.ok(g.used);
      assert.equal(g.clock,expected);
      assert.equal(g.h.species,'cat');
      assert.deepEqual(calendar(g.clock),calendar(expected));
    }
    const edge=load({...save,clock:2**47-1/64});
    assert.ok(edge.used);
    tick(edge,STEP);
    tick(edge,STEP);
    assert.equal(load(snapshot(edge)).clock,2**47);
    for(const clock of [-1,'42',null,Infinity,NaN,2**47+1,1e15])
      assert.equal(createGame({...save,clock}).used,false);
  }
});

test('#489 · three years of fixed steps preserve midnight and weather edges',()=>{
  const g=createGame();
  for(let n=1;n<=(36*daySeconds+141)*120;n++) {
    advanceClock(g,STEP);
    const phase=n%(daySeconds*120);
    if(Math.abs(phase-80*120)>1 && Math.abs(phase-140*120)>1) continue;
    const seconds=n/120;
    assert.deepEqual(calendar(g.clock),calendar(seconds),String(n));
    assert.equal(weatherAt(g.clock),weatherAt(seconds),String(n));
  }
});

test('#489 · waiting before first input preserves a fractional clock',()=>{
  const g=createGame();
  tick(g,STEP);
  assert.equal(g.clock,0);
  const loaded=createGame({...snapshot(g),clock:123.456});
  for(let i=0;i<1000;i++)tick(loaded,.01,{left:true});
  assert.ok(Math.abs(loaded.clock-133.456)<1e-10);
  assert.equal(createGame(snapshot(loaded)).clock,loaded.clock);
});

test('#489 · saturating a clock clears the discarded rounding error',()=>{
  for(const clock of [2**47,2**47-1/64]) {
    const g={clock,clockError:0};
    for(const dt of [.05,.001,0,STEP,.05,0]) {
      advanceClock(g,dt);
      assert.equal(g.clock,2**47);
      assert.equal(g.clockError,0);
    }
  }
});
