import test from 'node:test';
import assert from 'node:assert/strict';
import { combatWindows } from './combat-windows.js';

test('a grab suspends recovery and uses the selected mimic move',()=>{
  const observer=combatWindows(),m={id:'mimic',ai:{move:'grab',mimicMove:'tongue'}};
  function step(t,state,grab=null){
    m.ai.state=state;
    observer.sample({t,h:{grab}},m);
  }
  step(.2,'warning');
  step(.5,'recover',{mob:m});
  step(3.5,'recover');
  step(4.1,'idle');
  const windows=observer.finish(5,'timeout');
  assert.deepEqual(windows.map(w=>[w.phase,w.move,w.seconds,w.status]),[
    ['warning','tongue',.3,'complete'],['grab','tongue',3,'complete'],['recover','tongue',.6,'complete']]);
});

test('exclude cancelled warnings, unmatched rests and truncated recovery',()=>{
  const observer=combatWindows(),m={id:'leech',ai:{move:'lunge'}};
  for(const [t,state] of [[0,'warning'],[.1,'recover'],[1,'idle'],[2,'warning'],[2.6,'attack'],[3,'recover']]){
    m.ai.state=state;
    if(t===3)m.ai.move='hide';
    observer.sample({t,h:{}},m);
  }
  const windows=observer.finish(3.2,'win');
  assert.deepEqual(windows.map(w=>w.status),['interrupted','unpaired','complete','complete','incomplete']);
  assert.equal(windows.at(-1).move,'lunge');
});

test('a feint changing directly to another warning starts a new timer',()=>{
  const observer=combatWindows();
  for(const [t,state,moleMove] of [[0,'warning','feint'],[.45,'warning','claws'],[1.15,'attack','claws']])
    observer.sample({t,h:{}},{id:'mole',ai:{state,moleMove}});
  const windows=observer.finish(1.2,'loss');
  assert.deepEqual(windows.map(w=>[w.move,w.seconds,w.status]),[
    ['feint',.45,'unpaired'],['claws',.7,'complete'],['claws',.05,'incomplete']]);
});
