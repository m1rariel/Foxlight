import test from 'node:test';
import assert from 'node:assert/strict';
import {calendar,daySeconds,minutesAt} from '../game/calendar.js';
import {createGame,tick,snapshot,STEP,time} from '../game/world.js';
import {renderer} from '../game/render.js';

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
