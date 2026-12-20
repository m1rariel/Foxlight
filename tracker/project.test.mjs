import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, copyFileSync, rmSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { collect } from './board.mjs';
const a=collect(),html=readFileSync(new URL('../outputs/Foxlight-Tracker.html',import.meta.url),'utf8');
test('native tracker reads its adjacent project when launched outside the project directory', {skip:process.platform!=='darwin'},()=>{
  const binary=fileURLToPath(new URL('../outputs/Foxlight-Tracker.app/Contents/MacOS/FoxlightTracker',import.meta.url));
  const result=execFileSync(binary,['--self-test'],{cwd:tmpdir(),encoding:'utf8'});
  assert.match(result,/OK · Tracker/);
});
test('moved native tracker ignores an existing historic root and refuses it without an adjacent project', {skip:process.platform!=='darwin'},()=>{
  const dir=mkdtempSync(join(tmpdir(),'foxlight-tracker-root-'));
  try {
    const root=join(dir,'current project'),old=join(dir,'historic project');
    const app=join(root,'outputs','Tracker.app','Contents');
    mkdirSync(join(app,'MacOS'),{recursive:true});
    for(const folder of [root,old])mkdirSync(join(folder,'tracker'),{recursive:true});
    writeFileSync(join(root,'tracker','board.mjs'),'console.log("<!doctype html>Подтвердить проверку");');
    writeFileSync(join(old,'tracker','board.mjs'),'throw Error("Historic project must never execute");');
    const binary=join(app,'MacOS','FoxlightTracker');
    copyFileSync(fileURLToPath(new URL('../outputs/Foxlight-Tracker.app/Contents/MacOS/FoxlightTracker',import.meta.url)),binary);
    writeFileSync(join(app,'Info.plist'),`<?xml version="1.0"?><plist version="1.0"><dict><key>CFBundleExecutable</key><string>FoxlightTracker</string><key>CFBundlePackageType</key><string>APPL</string><key>FoxlightProject</key><string>${old}</string></dict></plist>`);
    const output=execFileSync(binary,['--self-test'],{cwd:dir,encoding:'utf8'});
    assert.ok(output.includes(root),output);
    rmSync(join(root,'tracker'),{recursive:true});
    assert.throws(()=>execFileSync(binary,['--self-test'],{cwd:dir,encoding:'utf8',stdio:'pipe'}),error=>{
      assert.match(error.stderr,/Трекер должен находиться в outputs проекта/);
      return true;
    });
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
test('published board matches Markdown, all planned stories, decisions and baseline criteria covered',()=>{
  const keys=new Set(a.map(t=>t.plan));
  for(let n=1;n<=84;n++)assert.ok([...keys].some(k=>parseInt(k)===n),'plan '+n);
  const links=new Set(a.flatMap(t=>t.refs.split(' · ')[0].split(', ')));
  for(const [letter,count] of [['Q',41],['M',6],['G',11]])for(let n=1;n<=count;n++){
    const ref=letter+String(n).padStart(letter==='Q'?1:2,'0');assert.ok(links.has(ref),ref);
  }
  const stories=new Set(a.flatMap(x=>x.refs.split('Истории ')[1]?.split(', ').map(Number)||[]));
  for(let n=1;n<=51;n++)assert.ok(stories.has(n),'story '+n);
  const snapshot=JSON.parse(html.match(/const data=(.*);\n/)[1]);
  assert.deepEqual(a,snapshot.tickets);
  assert.ok(!html.includes('SCENE64')&&!html.includes('ICON64'));
  assert.doesNotMatch(html,/<script[^>]+src=|<link[^>]+href="https?:|<img[^>]+src="https?:/);
});
test('offline dashboard renders every row, filters, opens details, follows a blocker and goes back',()=>{
  const nodes={},handlers={};
  const get=id=>nodes[id]??={value:'',style:{},dataset:{},showModal(){this.open=true},close(){this.open=false},querySelector(){return {focus(){}}}};
  const doc={getElementById:get,addEventListener:(k,cb)=>handlers[k]=cb};
  const click=(dataset,id)=>handlers.click({target:{closest:()=>({dataset,id})}});
  runInNewContext(html.match(/<script>([\s\S]+?)<\/script>/)[1],{document:doc},{timeout:3000});
  assert.equal(get('list').innerHTML.match(/data-card=/g).length,a.length);
  get('query').value='#151';get('query').oninput();assert.match(get('list').innerHTML,/Зеркальный змей/);
  click({},'clear');
  click({status:'ready'});
  assert.equal((get('list').innerHTML.match(/data-card=/g)||[]).length,a.filter(x=>x.state==='ready').length);
  click({},'clear');click({stage:'2'});
  assert.equal(get('list').innerHTML.match(/data-card=/g).length,a.filter(x=>x.stage===2).length);
  click({card:'10'});assert.match(get('card').innerHTML,/Критерии приёмки/);
  click({card:'09'});assert.match(get('card').innerHTML,/первые блоки/);
  click({back:''});assert.equal(get('card').dataset.id,'10');
  click({close:''});assert.equal(get('card').open,false);
});

function view(storage,bridge){
  const nodes={},handlers={};
  const get=id=>nodes[id]??={value:'',style:{},dataset:{},showModal(){this.open=true},close(){this.open=false},querySelector(){return {focus(){}}}};
  const doc={getElementById:get,addEventListener:(k,cb)=>handlers[k]=cb};
  const click=(dataset,id)=>handlers.click({target:{closest:()=>({dataset,id})}});
  runInNewContext(html.match(/<script>([\s\S]+?)<\/script>/)[1],{document:doc,localStorage:storage,webkit:{messageHandlers:{foxlight:bridge}}},{timeout:3000});
  return {get,click};
}
test('manual filter, cancel, browser-only storage, dependent updates and reload',()=>{
  const vals=new Map();
  const storage={getItem:k=>vals.get(k),setItem:(k,v)=>vals.set(k,v)};
  const {get,click}=view(storage);
  click({},'manualOnly');
  assert.equal(get('list').innerHTML.match(/data-card=/g).length,a.filter(t=>t.manual).length);
  const t=a.find(t=>t.canConfirm);
  if(!t)return;
  const before=a.filter(t=>t.state==='done').length;
  click({card:t.id});assert.match(get('card').innerHTML,/data-ask/);
  click({ask:''});click({cancel:''});assert.equal(vals.size,0);
  click({ask:''});click({yes:''});
  assert.equal(vals.size,1);
  assert.match(get('card').innerHTML,/Проверка принята/);
  const reloaded=view(storage);
  assert.ok(reloaded.get('progress').innerHTML.includes((before+Number(t.state!=='done'))+' / '));
  reloaded.click({card:t.id});assert.match(reloaded.get('card').innerHTML,/Только в этой копии/);
  if(t.id==='01'){reloaded.click({card:'02'});assert.match(reloaded.get('card').innerHTML,/data-ask/)}
});
test('manual review shows pending follow-ups with their own scenario and no extra acceptance',()=>{
  const {get,click}=view(null,{postMessage:()=>assert.fail('unexpected write')});
  click({},'manualOnly');
  click({status:'review'});
  for(const t of a.filter(x=>x.request&&x.canConfirm)){
    assert.ok(get('list').innerHTML.includes('data-card="'+t.id+'"'));
    click({card:t.id});
    assert.match(get('card').innerHTML,/data-ask/);
    click({ask:''});
    assert.match(get('actions').innerHTML,/Сценарий проверки/);
    click({cancel:''});
    click({close:''});
  }
});
test('desktop click posts only ID and revision, never writes browser storage or fakes success',()=>{
  const sent=[];
  const {get,click}=view(null,{postMessage:m=>sent.push(m)});
  const t=a.find(t=>t.canConfirm);
  if(!t)return;
  click({card:t.id});click({ask:''});click({yes:''});
  assert.deepEqual(JSON.parse(JSON.stringify(sent)),[{action:'confirm',id:t.id,revision:t.revision}]);
  assert.doesNotMatch(get('card').innerHTML,/Проверка принята/);
  const offline=view(null);
  offline.click({card:t.id});offline.click({ask:''});offline.click({yes:''});
  assert.match(offline.get('failure').textContent,/Не удалось сохранить/);
});
