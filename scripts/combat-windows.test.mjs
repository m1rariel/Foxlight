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

function observed(id,move,flags={},world={}) {
  const observer=combatWindows();
  const m={id,ai:{move},...flags};
  function step(t,state,ai={},props={}){
    Object.assign(m.ai,{state},ai);
    Object.assign(m,props);
    observer.sample({t,h:{},...world},m);
  }
  return {step,finish:()=>observer.finish(5,'timeout')};
}

test('light is sampled at the jelly tell and at the end of snail recovery',()=>{
  const jelly=observed('jelly','pulse',{plantLit:false});
  jelly.step(0,'warning');
  jelly.step(.6,'attack',{},{plantLit:true});
  assert.deepEqual(jelly.finish()[0].context,['shadow']);
  for(const lit of [true,false,undefined]){
    const snail=observed('snail','push',{plantLit:!lit});
    snail.step(0,'attack');
    snail.step(.2,'recover');
    snail.step(1.1,'shell',{},{plantLit:lit});
    assert.deepEqual(snail.finish()[1].context,lit?['light']:undefined);
  }
});

test('a follow-up and its missed recovery are independent observations',()=>{
  const q=observed('mantis','slash');
  q.step(0,'attack');q.step(.2,'warning');q.step(.56,'attack');
  q.step(.76,'recover',{mantisOffBalance:true});
  q.step(2.26,'idle',{mantisOffBalance:false});
  const windows=q.finish();
  assert.deepEqual(windows[1].context,['chain']);
  assert.deepEqual(windows[3].context,['offBalance']);
  for(const rest of [.6,1.2]){
    const mimic=observed('mimic','tongue');
    mimic.step(0,'attack');mimic.step(.2,'recover',{rest});
    mimic.step(.2+rest,'idle');
    assert.deepEqual(mimic.finish()[1].context,rest===1.2?['tongueMiss']:undefined);
  }
});

test('observe a delayed bat return and exposed desert sun without inferring either from duration',()=>{
  for(const delayed of [true,false]){
    const bat=observed('bat','wave');
    bat.step(0,'attack');bat.step(.2,'recover',{time:0});
    if(delayed)bat.step(1.3,'recover',{time:1.1});
    bat.step(1.7,'idle',{time:0});
    assert.deepEqual(bat.finish()[1].context,delayed?['ceilingReturn']:undefined);
  }
  for(const y of [208,240]){
    const cobra=observed('cobra','spit',{zone:'desert',x:6100,y},
      {clock:224,h:{x:6150,y:208},map:{ground:()=>208}});
    cobra.step(0,'attack');cobra.step(.2,'recover');cobra.step(1.1,'idle');
    assert.deepEqual(cobra.finish()[1].context,y===208?['sun']:undefined);
  }
});

test('pending venom follow-up takes precedence over the desert sun',()=>{
  const q=observed('cobra','lunge',{zone:'desert',x:6100,y:208},
    {clock:224,h:{x:6150,y:208},map:{ground:()=>208}});
  q.step(0,'attack');q.step(.2,'recover',{comboPending:true});
  q.step(.8,'idle',{comboPending:false});
  assert.deepEqual(q.finish()[1].context,['comboPending']);
});
