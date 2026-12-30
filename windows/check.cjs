const {app,BrowserWindow} = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {setTimeout: delay} = require('node:timers/promises');
const [profile,phase] = process.argv.slice(-2);
assert.match(profile,/fox-test-/);
app.setPath('appData',profile);
require('../work/windows/Foxlight/resources/app/main.cjs');
app.whenReady().then(async()=>{
  const [win] = BrowserWindow.getAllWindows();
  const wc = win.webContents;
  const errors = [];
  wc.on('console-message',d=>{ if(d.level==='error') {errors.push(d.message);console.error(d.message);} });
  await new Promise(resolve=>wc.once('did-finish-load',resolve));
  const js = code=>wc.executeJavaScript(code,true);
  const event = (type,code,key='')=>js(`window.dispatchEvent(new KeyboardEvent('${type}',{code:'${code}',key:'${key}'}))`);
  async function key(code,text){await event('keydown',code,text);await event('keyup',code);await delay(100);}
  async function click(x,y) {
    await js(`for(const type of ['mousedown','mouseup']) document.querySelector('canvas').dispatchEvent(new MouseEvent(type,{bubbles:true,clientX:${x}*innerWidth/512,clientY:${y}*innerHeight/288}))`);
    await delay(150);
  }
  const read = key=>fs.readFileSync(path.join(profile,'Foxlight','Saves',key),'utf8');
  const save = ()=>JSON.parse(read(read('foxlight.last.v1')));
  await delay(500);
  const diagnosticsKey='foxlight.diagnostics.v1';
  const info=await js('foxDiagnostics.info()');
  const diagnostics=()=>JSON.parse(read(diagnosticsKey));
  if (!info.endpoint && phase==='new') {
    // The instrumented clicks run inside the real Electron sandbox, using an
    // empty temporary profile. No test may opt in to an external receiver.
    assert.equal(await js('storage.getItem("foxlight.diagnostics.v1")'),null);
    await click(380,190);await click(350,245);await click(256,159);
    assert.equal(await js('storage.getItem("foxlight.diagnostics.v1")'),null);
    await click(365,244);
    assert(diagnostics().crashes.since>0 && !diagnostics().statistics.since);
    await js(`window.dispatchEvent(new ErrorEvent("error",{error:new TypeError("PRIVATE: user input")}))`);
    const report=diagnostics().crashes.pending[0].record;
    assert.equal(report.code,'uncaught');
    assert.equal(report.platform,'Windows');
    assert(!read(diagnosticsKey).includes('PRIVATE'));
    await click(256,106);await click(365,244);
    assert(diagnostics().statistics.since>0);
    await key('Escape');await key('Escape');
  } else if (!info.endpoint) {
    const state=diagnostics();
    assert.equal(state.crashes.pending.length,1,'clean exit must not be reported as a crash');
    assert(state.statistics.pending.some(item=>item.record.mode==='solo'));
    assert.equal(state.statistics.pending.some(item=>JSON.stringify(item).includes('Река')),false);
  } else {
    assert.equal(await js('storage.getItem("foxlight.diagnostics.v1")'),null);
  }
  assert.equal(await js("typeof foxNet"),'function');
  assert.match(await js("foxNet('code',0,'')"),/^\d{6}$/);
  assert.equal(await js("foxNet('poll',0,'')"),'[]');
  assert.equal(await js("foxNet('host',0,'')"),'1');
  assert.equal(wc.getBackgroundThrottling(),false);
  assert.equal(await js("foxNet('stop',0,'')"),'1');
  assert.equal(wc.getBackgroundThrottling(),true);
  assert(await js("document.querySelector('canvas').getContext('2d').getImageData(0,0,512,288).data.some((v,i)=>i%4!==3 && v>100)"));
  // Run a real host alongside the packaged Electron guest. Across processes
  // only the guest key and the host's world survive in this temporary profile.
  const {launcher}=await import('../game/launcher.js');
  const {createGame,snapshot}=await import('../game/world.js');
  const transport=require('./net.cjs').createTransport();
  const hostFile=path.join(profile,'test-host.json');
  const slot='foxlight.world.v2';
  const data=phase==='new'?JSON.stringify(snapshot(createGame(null,'fox',
    {generatorVersion:9,seed:42,size:'small'}))):fs.readFileSync(hostFile,'utf8');
  const files=new Map([[slot,data]]);
  let pin,ready=false,acks=0;
  const host=launcher({storage:{probe(){},slots:()=>[],getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},
    sound:{play(){},enable(){}},fullscreen(){},net(op,id,data){
      const result=transport(op,id,data);
      if(op==='code')pin=result;
      if(op==='poll')for(const [kind,,value] of JSON.parse(result)){
        if(kind==='listen')ready=true;
        if(kind==='data' && value==='ack')acks++;
      }
      return result;
    }});
  async function pump(until) {
    const deadline=Date.now()+6000;
    do {host.frame(performance.now());await delay(20);} while(!until() && Date.now()<deadline);
    assert.ok(until(),'Timed out waiting for co-op');
  }
  try {
    host.frame(performance.now());host.keyDown('Enter');host.frame(performance.now());
    host.keyDown('F6');await pump(()=>ready);
    await key('F7');
    for(const digit of '127.0.0.1')await event('keydown',digit==='.'?'Period':'Digit'+digit,digit);
    await key('Enter');
    for(const digit of pin)await event('keydown','Digit'+digit,digit);
    if(phase==='new')await key('ArrowRight');
    await key('Enter');
    await pump(()=>acks>=3);
    assert.equal(host.status().players,2);
    await key('F8');await pump(()=>host.status().players===1);
    host.keyDown('F8');
    const saved=JSON.parse(files.get(slot));
    const identities=JSON.parse(read('foxlight.coop.v1'));
    const id=identities[saved.coopId];
    assert.match(id,/^[a-f0-9]{32}$/);
    assert.deepEqual(Object.keys(saved.coopProfiles),[id]);
    assert.equal(saved.coopProfiles[id].species,'cat');
    assert.equal(saved.species,'fox');
    fs.writeFileSync(hostFile,files.get(slot));
  } finally {transport('stop');}
  if(phase==='new'){
    await key('Enter');
    await click(100,80);
    await key('KeyH','Р');await key('KeyT','е');await key('KeyR','к');await key('KeyF','а');
    await click(100,125);
    await key('Digit4','4');await key('Digit2','2');await key('Enter');
    await key('Digit2');await click(340,245);
    await delay(600);
    const before = save();
    assert.equal(before.species,'cat');
    await key('F6');
    assert.equal(wc.getBackgroundThrottling(),false);
    await key('F8');
    assert.equal(wc.getBackgroundThrottling(),true);
    assert.equal(before.mapSpec.seed,42);
    assert.equal(before.worldName,'Река');
    await event('keydown','KeyD');await delay(700);await event('keyup','KeyD');
    await key('KeyM');
    await key('Escape');
    assert(save().x>before.x);
    assert.equal(read('foxlight.valley.v1.mute'),'1');
    fs.writeFileSync(path.join(profile,'x'),String(save().x));
  } else {
    await key('Enter');await delay(600);
    await key('KeyM');await key('Escape');
    assert.equal(read('foxlight.valley.v1.mute'),'0');
    assert.equal(save().species,'cat');
    assert.equal(save().x,Number(fs.readFileSync(path.join(profile,'x'),'utf8')));
    win.setContentSize(960,720);
    await delay(400);
    assert.equal(await js("document.querySelector('canvas').height"),384);
  }
  assert.deepEqual(errors,[]);
  console.log('Electron OK',phase);
  win.close();
}).catch(e=>{console.error(e);app.exit(1)});
