import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {mkdtempSync,rmSync,readFileSync,writeFileSync} from 'node:fs';
import {diagnosticsEndpoint} from './diagnostics-config.mjs';
import {createDiagnosticsTransport} from '../windows/diagnostics.mjs';
import createStore from '../windows/store.cjs';

test('#619 · build accepts only a fixed HTTPS receiver or local mode', () => {
  assert.equal(diagnosticsEndpoint(''),'');
  assert.equal(diagnosticsEndpoint('https://example.test:9443/v1/reports'),'https://example.test:9443/v1/reports');
  for (const address of ['http://example.test','https://','https://@example.test',
    'https://user:key@example.test','https://example.test/a?key=x','https://example.test/a#secret',
    'https://example.test/../path','https://example.test/%2e','https://example.test:99999/',
    'https://example.test/\\path',' https://example.test/','https://example.test/a\n']) {
    assert.throws(() => diagnosticsEndpoint(address),/Invalid FOXLIGHT_TELEMETRY_URL/);
  }
});

test('#619 · Windows isolates diagnostics from worlds, imports and stale writers', t => {
  const dir = mkdtempSync(join(tmpdir(),'fox-diag-'));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const key = 'foxlight.diagnostics.v1', store = createStore(dir);
  store.importLegacy(key,'legacy');
  assert.equal(store.getItem(key),null);
  assert.throws(() => store.setItem(key,'unsafe'));
  assert.equal(store.replaceDiagnostics('','first'),true);
  assert.equal(store.replaceDiagnostics('first','second'),true);
  assert.equal(store.replaceDiagnostics('first','stale'),false);
  assert.equal(store.replaceDiagnostics('','stale'),false);
  assert.equal(store.replaceDiagnostics('second',''),false);
  assert.equal(store.replaceDiagnostics('second','я'.repeat(262145)),false);
  assert.equal(createStore(dir).getItem(key),'second');
  assert.deepEqual(store.slots(),[]);
  for (const bytes of [Buffer.alloc(0),Buffer.from([255]),Buffer.alloc(524289)]) {
    writeFileSync(join(dir,key),bytes);
    assert.throws(() => store.getItem(key));
    assert.equal(store.replaceDiagnostics('','overwrite'),false);
    assert.deepEqual(readFileSync(join(dir,key)),bytes);
  }
});

test('#619 · native transport rejects unsolicited fields and redirects, isolates cancellation', () => {
  const url = 'https://example.test/v1/reports', calls = [];
  const post = (target,options,reply) => {
    const req = Object.assign(new EventEmitter(),{
      target,options,end(body) { this.body = body; },destroy() { this.destroyed = true; },
      respond(statusCode) { reply({statusCode,destroy(){}}); }
    });
    calls.push(req);
    return req;
  };
  const at = Date.now();
  const statistics = JSON.stringify({schema:1,kind:'statistics',receipt:'a'.repeat(32),action:'submit',
    record:{at,platform:'Windows',version:'1.0.0',mode:'solo',seconds:3,visits:{valley:1},victories:{}}});
  const crashes = JSON.stringify({schema:1,kind:'crashes',receipt:'b'.repeat(32),action:'erase'});
  const state = {schema:1,endpoint:url,statistics:{since:0,erase:[],pending:[JSON.parse(statistics)]},
    crashes:{since:0,erase:[{at:1,receipt:'b'.repeat(32)}]}};
  const storage = {getItem:() => JSON.stringify(state)};
  const send = createDiagnosticsTransport(url,storage,post);
  assert.equal(createDiagnosticsTransport('',storage,post)('start','statistics',statistics),'failed');
  assert.equal(send('start','statistics',statistics),'failed'); // No consent.
  assert.equal(send('start','crashes',crashes),'failed'); // Expired proof.
  state.crashes.erase[0].at = at;
  state.statistics.since = at;
  assert.equal(send('start','statistics',statistics.replace('"seconds":3','"seconds":4')),'failed');
  for (const packet of [crashes,'invalid',null,statistics+' '.repeat(8192),
    statistics.replace('"seconds":3','"seconds":3,"path":"/private"')]) {
    assert.equal(send('start','statistics',packet),'failed');
  }
  assert.equal(calls.length,0);
  assert.equal(send('start','statistics',statistics),'pending');
  assert.equal(send('start','statistics',statistics),'failed');
  assert.equal(send('start','crashes',crashes),'pending');
  assert.equal(calls[0].target,url);
  assert.equal(calls[0].options.method,'POST');
  assert.deepEqual(calls[0].options.headers,{'Content-Type':'application/json','Content-Length':Buffer.byteLength(statistics)});
  assert.equal(calls[0].body,statistics);
  send('cancel','statistics');
  assert.equal(calls[0].destroyed,true);
  assert.equal(send('start','statistics',statistics),'pending');
  calls[0].respond(204);
  assert.equal(send('poll','statistics'),'pending');
  calls[1].respond(307);
  assert.equal(send('poll','crashes'),'failed');
  calls[2].respond(204);
  assert.equal(send('poll','statistics'),'success');
  assert.equal(send('poll','statistics'),'failed');
  assert.equal(send('start','crashes',crashes),'pending');
  calls[3].emit('error',Error('offline'));
  assert.equal(send('poll','crashes'),'failed');
  assert.equal(calls.length,4);
});

test('#619 · clock rollback allows erasure only, never a future submission or expired receipt', () => {
  const endpoint = 'https://example.test/intake', receipt = 'c'.repeat(32);
  const now = Date.now(), future = now + 3600000;
  const record = {at:future,platform:'Windows',version:'1.0.0',mode:'solo',seconds:1,visits:{},victories:{}};
  const packet = {schema:1,kind:'statistics',receipt};
  const queue = {since:now,pending:[{receipt,record}],erase:[]};
  const storage = {getItem:() => JSON.stringify({schema:1,endpoint,statistics:queue})};
  const bodies = [];
  const send = createDiagnosticsTransport(endpoint,storage,() => Object.assign(new EventEmitter(),{
    end(body) { bodies.push(JSON.parse(body)); }, destroy() {}
  }));
  assert.equal(send('start','statistics',JSON.stringify({...packet,action:'submit',record})),'failed');
  const erase = JSON.stringify({...packet,action:'erase'});
  queue.since = 0;
  queue.pending = [];
  queue.erase = [{at:now-90*86400000,receipt}];
  assert.equal(send('start','statistics',erase),'failed');
  queue.erase[0].at = future;
  assert.equal(send('start','statistics',erase),'pending');
  send('cancel','statistics');
  assert.deepEqual(bodies,[{...packet,action:'erase'}]);
});
