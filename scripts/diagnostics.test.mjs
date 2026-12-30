import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createDiagnostics} from '../game/diagnostics.js';
import {launcher} from '../game/launcher.js';
import {validPacket,lifetimes} from '../game/diagnostics-schema.js';

const key='foxlight.diagnostics.v1', address='https://example.test/v1/telemetry';
const start=Date.UTC(2026,11,29,16,0,0);
function profile(initial='') {
  let raw=initial, now=start, counter=0, failed=false, reads=0;
  const calls=[], requests=[], replies={}, writes=[];
  const storage={
    getItem(id) { assert.equal(id,key); reads++; return raw; },
    replaceDiagnostics(expected,next) {
      if (expected!==raw || failed) return false;
      raw=next;writes.push(next);
      return true;
    }
  };
  const options={storage,platform:'macOS',version:'0.2.0',osVersion:'15.4.1',clock:()=>now,
    randomId:()=> (++counter).toString(16).padStart(32,'0'),
    transport(op,kind,body) {
      calls.push([op,kind]);
      if (op==='start') {
        const packet=JSON.parse(body);
        assert(validPacket(packet));
        requests.push(packet);
        return 'pending';
      }
      return replies[kind] || 'pending';
    }};
  return {options,calls,requests,replies,writes,reads:()=>reads,raw:()=>raw,value:()=>JSON.parse(raw),
    fail:v=>failed=v,set:v=>raw=v,advance:ms=>now+=ms,
    open:(endpoint='')=>createDiagnostics({...options,endpoint})};
}
function session(d,p) {
  let time=0;
  const game={state:{mode:'play'},world:{map:{biomeAt:()=>game.region},h:{hp:50,x:0,y:0},seed:923317,
    worldName:'NEVER_INCLUDE',bossWins:new Set(['mushroom'])},region:'valley'};
  const api=d.wrap({
    frame() { if (game.failure) throw game.failure; return 'pixels'; },
    status:()=>game.state,save(){},blur:()=>true,
  },()=>game.world);
  return Object.assign(game,{api,step(ms=500) {p.advance(ms);return api.frame(time+=ms);}});
}

for (const statistics of [false,true]) for (const crashes of [false,true]) {
  test('#619 · local independent choices '+JSON.stringify({statistics,crashes}),()=>{
    const p=profile(), d=p.open(), s=session(d,p);
    assert(!d.status().statistics && !d.status().crashes);
    s.step();
    const error=new TypeError('/Users/private/Documents/NEVER_INCLUDE');
    error.stack='TypeError: invalid world\n    at Object.secretName (/path/secret.ts:42)\n    at Object.draw (/Users/private/Documents/game.js:12)\ntick@file:///private/key.js:2:7';
    d.report('uncaught',error);
    assert.equal(p.raw(),'');
    if (statistics) assert(d.setConsent('statistics',true));
    if (crashes) assert(d.setConsent('crashes',true));
    s.step();
    s.region='desert';s.step();s.step();
    s.world.expedition={portal:{biome:'desert'},boss:{hp:15}};
    s.step();s.world.expedition.boss.hp=0;s.world.expedition.boss=null;s.step();
    s.state.mode='pause';s.step(60000);
    s.state.mode='play';s.step();
    s.failure=error;
    assert.throws(()=>s.step(),e=>e===error);
    d.report('uncaught',error);
    d.close();
    assert.deepEqual(p.calls,[]);
    assert.doesNotMatch(p.raw(),/NEVER_INCLUDE|Users|923317|secretName|private|mushroom/);
    if (!statistics && !crashes) {
      assert.equal(p.raw(),'');assert.equal(p.writes.length,0);return;
    }
    const data=p.value();
    assert.equal(data.statistics.pending.length,Number(statistics));
    assert.equal(data.crashes.pending.length,Number(crashes));
    if (statistics) assert.deepEqual(data.statistics.pending[0].record,
      {at:start,platform:'macOS',version:'0.2.0',mode:'solo',seconds:2,visits:{valley:1,desert:1},victories:{desert:1}});
    if (crashes) {
      const report=data.crashes.pending[0].record;
      assert.deepEqual(report.trace,['frame','draw','tick']);
      assert.equal(report.type,'TypeError');assert.equal(report.code,'engine');
    }
    const reopened=p.open();
    assert.equal(reopened.status().statistics,statistics);
    assert.equal(reopened.status().crashes,crashes);
    assert.equal(reopened.status().crashesCount,Number(crashes));
  });
}

test('#619 · abrupt exit creates one interruption, a blur or clean close creates none',()=>{
  const p=profile(), d=p.open();
  d.setConsent('crashes',true);
  const s=session(d,p);s.step();s.api.blur();
  assert(p.value().crashes.current);
  const next=p.open();
  assert.equal(next.status().crashesCount,1);
  assert.equal(p.value().crashes.pending[0].record.code,'interrupted');
  assert.equal(p.value().crashes.pending[0].record.mode,'solo');
  next.close();
  assert.equal(p.open().status().crashesCount,1);
});

test('#619 · expired data disappears on restart before any sending, separately at 30 and 90 days',()=>{
  const p=profile(), d=p.open();
  for (const k of ['statistics','crashes']) d.setConsent(k,true);
  d.report('startup',new RangeError('SECRET'));
  session(d,p).step();d.close();
  p.advance(lifetimes.crashes-501);
  let next=p.open();
  assert.equal(next.status().crashesCount,1);next.close();
  p.advance(1);
  next=p.open();
  assert.equal(next.status().statisticsCount,1);
  assert.equal(next.status().crashesCount,0);next.close();
  p.advance(lifetimes.statistics-lifetimes.crashes);
  next=p.open();
  assert.equal(next.status().statisticsCount,0);
  assert.equal(p.value().statistics.pending.length,0);
  assert.deepEqual(p.calls,[]);
});

test('#619 · offline records and choices cannot migrate to an online or different destination',()=>{
  const p=profile(), d=p.open();
  d.setConsent('crashes',true);d.setConsent('statistics',true);
  d.report('startup',new Error());session(d,p).step();d.close();
  const online=p.open(address);
  assert(online.status().online && !online.status().statistics && !online.status().crashes);
  assert.equal(p.value().statistics.pending.length,0);
  online.setConsent('crashes',true);
  online.close();
  const changed=p.open('https://other.test/v1/telemetry');
  assert(!changed.status().crashes);
  assert.deepEqual(p.calls,[]);
});

test('#619 · failed submission retries with the same receipt, revoke cancels flight and erases only one kind',()=>{
  const p=profile(), d=p.open(address), s=session(d,p);
  d.setConsent('crashes',true);d.setConsent('statistics',true);
  s.step();d.report('render',new TypeError('secret'));
  assert.equal(p.requests.length,1);
  p.replies.crashes='failed';s.step();
  s.step(4999);
  assert.equal(p.requests.length,1);
  s.step(500);
  assert.deepEqual(p.requests[1],p.requests[0]);
  assert(d.setConsent('crashes',false));
  assert(p.calls.some(([op,k])=>op==='cancel'&&k==='crashes'));
  assert.deepEqual(p.requests[2],{schema:1,kind:'crashes',action:'erase',receipt:p.requests[0].receipt});
  assert.deepEqual(p.value().crashes.pending,[]);
  assert.equal(p.value().crashes.current,null);
  p.replies.crashes='success';s.step();
  assert.deepEqual(p.value().crashes.erase,[]);
  d.report('uncaught',new Error());
  assert.equal(p.requests.length,3);
  assert(d.status().statistics && !d.status().crashes);
});

test('#619 · completed upload keeps only deletion proof and a later opt-in does not resubmit old data',()=>{
  const p=profile(), d=p.open(address), s=session(d,p);
  d.setConsent('statistics',true);s.step();s.state.mode='title';s.world=null;s.step();
  assert.equal(p.requests.length,1);
  p.replies.statistics='success';s.step();
  const [proof]=p.value().statistics.sent;
  assert.equal(proof.receipt,p.requests[0].receipt);
  assert.equal(d.status().statisticsCount,0);
  assert(!p.raw().includes('"visits"'));
  d.setConsent('statistics',false);
  assert.equal(p.requests[1].action,'erase');
  d.setConsent('statistics',true);s.step();s.step();
  assert(!p.value().statistics.erase.length);
  assert.equal(p.requests.filter(r=>r.action==='submit').length,1);
});

test('#619 · no guest world data, timer discontinuities and menus excluded',()=>{
  const p=profile(), d=p.open(),s=session(d,p);
  d.setConsent('statistics',true);
  s.state.network='guest';s.world=null;
  s.step();s.step(1000);s.step(120000);s.step(1000);
  s.state={mode:'title'};s.step();d.close();
  const [entry]=p.value().statistics.pending;
  assert.equal(entry.record.mode,'guest');assert.equal(entry.record.seconds,2);
  assert.deepEqual(entry.record.visits,{});assert.deepEqual(entry.record.victories,{});
});

test('#619 · dirty storage, bad records, disabled defaults and external revocation fail closed',()=>{
  for (const malformed of ['{','null','{}','{"schema":1,"endpoint":"","statistics":true,"crashes":true}']) {
    const p=profile(malformed), d=p.open(address);
    assert(!d.status().statistics && !d.status().crashes);
    assert.equal(session(d,p).step(),'pixels');
    assert.equal(p.raw(),malformed);assert.deepEqual(p.calls,[]);
  }
  const p=profile(), d=p.open(address);
  p.fail(true);assert(!d.setConsent('crashes',true));
  assert(!d.status().crashes && d.status().warning);
  p.fail(false);assert(d.setConsent('crashes',true));
  p.set('{}');d.report('startup',new Error());
  assert(!d.status().crashes);assert.equal(p.raw(),'{}');assert.deepEqual(p.calls,[]);
  const broken=createDiagnostics({...p.options,storage:{getItem(){throw Error('No disk');}}});
  assert(!broken.setConsent('statistics',true));
  assert.equal(session(broken,p).step(),'pixels');
});

test('#619 · no thrown text, object or unexpected code ever escapes into reports',()=>{
  const p=profile(), d=p.open();
  d.setConsent('crashes',true);
  for (const error of [null,'SECRET',Object.create(null),{name:'USER',stack:'secret@path\n    at SECRET (secret)'},{get name(){throw 'path';}}]) {
    d.report('uncaught',error);p.advance(10001);
  }
  d.report('SECRET',new Error());
  d.close();
  assert.equal(p.value().crashes.pending.length,5);
  assert.doesNotMatch(p.raw(),/path|SECRET|USER|secret/);
});

test('#619 · real launcher opt-in from settings persists, no world or co-op key is amended',()=>{
  const p=profile(), d=p.open();
  const storage={slots:()=>[],getItem:k=>k===key?p.raw():null,setItem:()=>assert.fail('unexpected save')};
  const game=launcher({storage,sound:{play(){},enable(){}},diagnostics:d});
  let time=0;
  const paint=()=>game.frame(time+=100);
  const keys=(...list)=>list.forEach(k=>game.keyDown(k));
  paint();keys('Tab','Tab','Tab','Enter');paint();
  keys(...Array(6).fill('Tab'),'Enter');paint();
  assert.equal(game.status().mode,'privacy');
  keys('Tab','Enter');paint();keys('Tab','Enter');paint();
  assert(d.status().statistics && !d.status().crashes);
  game.closeDiagnostics();
  assert(p.open().status().statistics);
});

test('#619 · one-shot wakes drain all deletion requests without frames or user input',()=>{
  const p=profile();
  let delay=0, scheduled=0;
  p.options.schedule=ms=>{delay=ms;scheduled++;};
  const d=p.open(address);
  const game=d.wrap({status:()=>({mode:'privacy'}),needsTimedFrame:()=>false},()=>null);
  assert.equal(scheduled,0);
  const wake=()=>{
    assert(delay>0 && delay<=3600000);
    p.advance(delay);delay=0;
    return game.serviceDiagnostics();
  };
  p.replies.crashes='success';
  d.setConsent('crashes',true);
  for (let i=0;i<3;i++) {
    p.advance(10200);
    d.report('uncaught',new Error());
    assert(wake(),'new local count triggers a single redraw');
  }
  assert.equal(p.value().crashes.sent.length,3);
  assert(d.setConsent('crashes',false));
  for (let i=0;i<5;i++) {
    assert.equal(game.needsTimedFrame(),false);
    wake();
  }
  assert.equal(p.requests.filter(r=>r.action==='erase').length,3);
  assert.equal(p.value().crashes.erase.length,0);
  assert.equal(d.status().warning,'');
  assert.equal(delay,0);
});

test('#619 · idle write retry preserves revocation after a temporary disk outage',()=>{
  const p=profile();
  let delay=0;
  p.options.schedule=ms=>delay=ms;
  const d=p.open(), game=d.wrap({status:()=>({mode:'privacy'})},()=>null);
  d.setConsent('crashes',true);
  p.fail(true);
  assert.equal(d.setConsent('crashes',false),false);
  assert(!d.status().crashes && d.status().warning);
  assert(delay>0 && delay<=2000);
  p.fail(false);
  p.advance(delay);
  assert(game.serviceDiagnostics());
  assert(!p.value().crashes.since && !p.value().crashes.current);
  assert.equal(d.status().warning,'');
  d.close();
  assert(!p.open().status().crashes);
});

test('#619 · clock rollback keeps proof of delivery while preventing collection before consent',()=>{
  const p=profile(), d=p.open(address), s=session(d,p);
  p.replies.crashes='success';
  d.setConsent('crashes',true);d.report('uncaught',new TypeError('sensitive'));s.step();d.close();
  const receipt=p.value().crashes.sent[0].receipt;
  p.advance(-3600000);
  const next=p.open(address);
  assert.match(next.status().warning,/часы/);
  next.report('startup',new Error());
  assert.equal(p.requests.length,1);
  assert.equal(p.value().crashes.sent.length,1);
  next.setConsent('crashes',false);
  assert.deepEqual(p.requests.at(-1),{kind:'crashes',receipt,action:'erase',schema:1});
});

test('#619 · a transport exception cannot strand an occupied slot or block revocation',()=>{
  const p=profile();
  let occupied=false, fail=true;
  const transport=p.options.transport;
  p.options.transport=(op,kind,body)=>{
    if (op==='start') {
      if (occupied) return 'failed';
      occupied=true;
    }
    if (op==='poll' && fail) {fail=false;throw Error('disconnected');}
    if (op==='cancel' || op==='poll') occupied=false;
    return transport(op,kind,body);
  };
  p.replies.crashes='success';
  const d=p.open(address), s=session(d,p);
  d.setConsent('crashes',true);
  d.report('startup',new Error());s.step();
  assert(!occupied);
  d.setConsent('crashes',false);s.step();
  assert.equal(p.requests.at(-1).action,'erase');
  assert.equal(p.value().crashes.erase.length,0);
});

test('#619 · malformed channel cannot submit events dated before consent or user text',()=>{
  for (const bad of [{at:start-1000},{message:'SECRET'}]) {
    const p=profile(), d=p.open(address);
    d.setConsent('crashes',true);d.report('startup',new Error());d.close();
    const edited=p.value();
    Object.assign(edited.crashes.pending[0].record,bad);
    p.set(JSON.stringify(edited));
    p.requests.length=0;
    assert(!p.open(address).status().crashes);
    assert.deepEqual(p.requests,[]);
  }
});
