import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync,readFileSync,writeFileSync,mkdirSync,symlinkSync} from 'node:fs';
import {createServer as tlsServer, request as tlsRequest} from 'node:https';
import {request as httpRequest} from 'node:http';
import {randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {openLedger,receiver} from './receiver.mjs';
import {createDiagnostics} from '../game/diagnostics.js';
import {lifetimes} from '../game/diagnostics-schema.js';
import createStore from '../windows/store.cjs';
import {createDiagnosticsTransport} from '../windows/diagnostics.mjs';

function sandbox(t) {
  const dir=mkdtempSync(join(tmpdir(),'foxlight-receiver-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}
function packet(kind='statistics',at=Date.now(),receipt='a'.repeat(32)) {
  const common={at,platform:'macOS',version:'0.2.0',mode:'solo'};
  const record=kind==='statistics'
    ? {...common,seconds:32,visits:{valley:2,frost:1},victories:{frost:1}}
    : {...common,osVersion:'15.3.1',code:'engine',type:'TypeError',trace:['frame','draw']};
  return {schema:1,kind,action:'submit',receipt,record};
}
const erase=({schema,kind,receipt})=>({schema,kind,receipt,action:'erase'});

async function openHTTP(t,options) {
  const dir=sandbox(t), db=openLedger(dir), server=receiver(db,options);
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>{server.close();db.close();});
  const url='http://127.0.0.1:'+server.address().port+'/v1/telemetry';
  async function post(body,headers={},path=url) {
    return fetch(path,{method:'POST',headers:{'Content-Type':'application/json',...headers},
      body:typeof body==='string'?body:JSON.stringify(body)});
  }
  return {post,db,url};
}

test('#619 · HTTP with SQLite accepts both goals, deduplicates and erases without disclosure',async t=>{
  const {post,db,url}=await openHTTP(t);
  const stats=packet(), crash=packet('crashes');
  for (const body of [stats,crash,stats,crash]) {
    const r=await post(body);
    assert.equal(r.status,204);assert.equal(await r.text(),'');assert.equal(r.headers.get('cache-control'),'no-store');
  }
  assert.equal(db.summary().statistics[0].sessions,1);assert.equal(db.summary().crashes[0].count,1);
  assert.equal((await post(erase(stats))).status,204);
  assert.equal((await post(erase(stats))).status,204);
  assert.equal((await post(stats)).status,204);
  assert.deepEqual(db.summary().statistics,[]);assert.equal(db.summary().crashes[0].count,1);
  assert.equal((await fetch(url)).status,405);
  assert.equal((await post(crash,{},url+'?other=1')).status,404);
  assert.equal((await post(crash,{},new URL('/summary',url))).status,404);
});

test('#619 · rejects extraneous fields, non-JSON, oversized bodies, time skew and invalid counters',async t=>{
  const {post,db,url}=await openHTTP(t);
  const stats=packet(), crash=packet('crashes');
  for (const bad of [null,'{',[],{...crash,receipt:'short'},{...stats,schema:2},{...stats,action:'erase'},
    {...stats,kind:'__proto__'},{...stats,extra:'text'}, {...erase(stats),record:stats.record},
    ...[{mode:'private'},{version:'name'},{at:-1},{seconds:1000000},{seconds:.3},{visits:{forest:1}},
      {visits:{valley:-1}},{victories:['valley']},{world:'USER'}].map(fields=>({...stats,record:{...stats.record,...fields}})),
    ...[{trace:['/Users/private/Foxlight']},{trace:['secret']},{trace:Array(7).fill('frame')},
      {code:'unknown'},{osVersion:'Private computer'},{message:'secret'}].map(fields=>({...crash,record:{...crash.record,...fields}}))
  ]) assert.equal((await post(bad)).status,400,JSON.stringify(bad));
  for (const type of [{'Content-Type':'text/plain'},{'Content-Encoding':'gzip'}])
    assert.equal((await post(stats,type)).status,415);
  assert.equal((await post('x'.repeat(8193))).status,413);
  // Split body without Content-Length exercises the streaming limit.
  const streamed=await new Promise((resolve,reject)=>{
    const req=httpRequest(url,{method:'POST',headers:{'Content-Type':'application/json'}},r=>{
      r.resume();resolve(r.statusCode);
    });
    req.on('error',reject);req.write('X'.repeat(8000));req.end('X'.repeat(193));
  });
  assert.equal(streamed,413);
  assert.equal((await post(packet('crashes',Date.now()-lifetimes.crashes))).status,422);
  assert.equal((await post(packet('statistics',Date.now()+3600000))).status,422);
  assert.deepEqual(db.summary(),{statistics:[],crashes:[]});
});

test('#619 · expiry based on creation, survives a restart, mutation cannot extend it',t=>{
  const dir=sandbox(t), start=Date.now();
  let now=start;
  const stats=packet('statistics',now), crash=packet('crashes',now);
  let db=openLedger(dir,()=>now);
  db.accept(stats);db.accept(crash);db.close();
  now=start+lifetimes.crashes-1;
  db=openLedger(dir,()=>now);
  assert.equal(db.summary().crashes[0].count,1);
  db.accept({...crash,record:{...crash.record,at:now}});
  now++;
  assert.equal(db.summary().statistics[0].seconds,32);
  assert.deepEqual(db.summary().crashes,[]);
  now=start+lifetimes.statistics;
  assert.deepEqual(db.summary().statistics,[]);
  db.close();
  const raw=new DatabaseSync(join(dir,'reports.sqlite'),{readOnly:true});
  assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM reports').get().n,0);
  raw.close();
});

test('#619 · erased token blocks late packets, plaintext receipts and fields are absent from storage',t=>{
  const dir=sandbox(t), db=openLedger(dir), data=packet();
  db.accept(erase(data));db.accept(data);db.close();
  const bytes=readFileSync(join(dir,'reports.sqlite'));
  assert(!bytes.includes(data.receipt));assert(!bytes.includes('valley'));
  const raw=new DatabaseSync(join(dir,'reports.sqlite'),{readOnly:true});
  assert.equal(raw.prepare('SELECT body FROM reports').get().body,null);
  raw.close();
});

test('#619 · no service can open a linked database or serve excess requests',async t=>{
  const directory=sandbox(t);
  const other=join(directory,'other');mkdirSync(other);
  symlinkSync(other,join(directory,'reports.sqlite'));
  assert.throws(()=>openLedger(directory));
  assert.throws(()=>openLedger('relative'));
  const {post}=await openHTTP(t,{rate:0,burst:1});
  assert.equal((await post(packet())).status,204);
  assert.equal((await post(packet('crashes'))).status,429);
});

test('#619 · real Windows client, local TLS, SQLite, separate revocation and deletion proofs',async t=>{
  const dir=sandbox(t), storage=createStore(join(dir,'saves')), db=openLedger(join(dir,'ledger'));
  const conf=join(dir,'test.cnf'), key=join(dir,'test.key'), cert=join(dir,'test.crt');
  writeFileSync(conf,'[req]\ndistinguished_name=dn\nx509_extensions=v3\nprompt=no\n[dn]\nCN=127.0.0.1\n[v3]\nsubjectAltName=IP:127.0.0.1\n');
  execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-config',conf,'-keyout',key,'-out',cert],{stdio:'pipe'});
  const ca=readFileSync(cert), server=receiver(db), received=[];
  const tls=tlsServer({key:readFileSync(key),cert:ca},(req,res)=>{
    received.push(req.url);server.emit('request',req,res);
  });
  tls.listen(0,'127.0.0.1');await once(tls,'listening');
  t.after(()=>{tls.close();server.close();db.close();});
  const endpoint='https://127.0.0.1:'+tls.address().port+'/v1/telemetry';
  const transport=createDiagnosticsTransport(endpoint,storage,(url,options,cb)=>tlsRequest(url,{...options,ca},cb));
  const d=createDiagnostics({storage,endpoint,transport,platform:'Windows',osVersion:'10.0.26100',
    version:'1.0.0',randomId:()=>randomUUID().replaceAll('-','')});
  let mode='play', time=0;
  const world={map:{biomeAt:()=> 'jungle'},h:{hp:30}};
  const game=d.wrap({status:()=>({mode}),frame(){}},()=>mode==='play'?world:null);
  const step=()=>game.frame(time+=500);
  step();assert.deepEqual(received,[]);
  d.setConsent('crashes',true); d.setConsent('statistics',true);
  step();step();step();mode='title';step();
  d.report('uncaught',new TypeError('Do not send this private message'));
  const data=()=>JSON.parse(storage.getItem('foxlight.diagnostics.v1'));
  async function until(ready) {
    for (let i=0;i<100;i++) {
      step();
      if (ready()) return;
      await new Promise(resolve=>setTimeout(resolve,40));
    }
    assert.fail('HTTPS operation timed out');
  }
  await until(()=>data().statistics.sent.length===1 && data().crashes.sent.length===1);
  assert.equal(db.summary().statistics[0].visits.jungle,1);
  assert.equal(db.summary().crashes[0].type,'TypeError');
  d.setConsent('statistics',false);
  await until(()=>!data().statistics.erase.length);
  assert.deepEqual(db.summary().statistics,[]);
  assert.equal(db.summary().crashes.length,1);
  d.setConsent('crashes',false);
  await until(()=>!data().crashes.erase.length);
  assert.deepEqual(db.summary(),{statistics:[],crashes:[]});
  assert.deepEqual(received,Array(4).fill('/v1/telemetry'));
  d.close();
});
