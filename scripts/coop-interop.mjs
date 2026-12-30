// Run on macOS, with TCP 38476 free. Drives the same launcher in JavaScriptCore
// and Node, using the production Swift and Windows transports in both directions.
import {spawn,execFileSync} from 'node:child_process';
import {symlinkSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {build} from 'esbuild';
import {setTimeout as delay} from 'node:timers/promises';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import transport from '../windows/net.cjs';
import {createGame,snapshot} from '../game/world.js';

const dir=mkdtempSync(join(tmpdir(),'fox-coop-'));
const net=transport.createTransport();
try {
  const swift=join(dir,'main.swift'),exe=join(dir,'probe'),bundle=join(dir,'play.js');
  const data=JSON.stringify({...snapshot(createGame()),x:264,y:208});
  const source=`
    import {launcher} from './game/launcher.js';
    globalThis.probe=(isHost,bridge,pin,runtime)=>{
      const key='foxlight.valley.v1';
      const files=new Map(isHost?[[key,${JSON.stringify(data)}]]:[]);
      // Every UTF-8 send payload for this exact 130-ack scenario under FOX1,
      // measured 2026-12-29; transport newlines are reported separately below.
      const baseline={Node:7512883,Swift:8211469};
      let bytes=0,packets=0,frames=0,stateFrames=0,acks=0;
      let profileIdentity='';
      let events=[];
      globalThis.probeListening=false;
      const check=(condition,message)=>{if(!condition)throw Error(message);};
      const utf8Bytes=value=>unescape(encodeURIComponent(value)).length;
      const game=launcher({storage:{probe(){},slots:()=>[],getItem:k=>files.get(k)??(runtime==='Swift' && k==='foxlight.coop.v1'?'{}':null),setItem:(k,v)=>files.set(k,v)},
        sound:{enable(){},play(){}},fullscreen(){},net(op,id,data){
          if(op==='code')return pin;
          if(op==='send' && data==='ack')acks++;
          if(op==='send') {
            bytes+=utf8Bytes(data);packets++;
            if((data.startsWith('F') || data.startsWith('S')) && data.includes(':'))frames++;
            if(data.startsWith('S'))stateFrames++;
            if(data.startsWith('P'))profileIdentity=data.slice(1).split(':')[0];
          }
          const result=bridge(op,id,data);
          if(op==='identity')check(/^[0-9a-f]{32}$/.test(result),'Invalid native identity '+runtime);
          if(op==='poll') {
            const polled=JSON.parse(result);
            if(polled.some(e=>e[0]==='listen'))globalThis.probeListening=true;
            events=[...events,...polled.map(([type,id,line])=>
              [type,id,type==='data'?line[0]+':'+utf8Bytes(line):line])].slice(-6);
          }
          return result;
        }});
      let t=0,actions=0,connected=false,lastAck=0;
      const frame=()=>game.frame(t+=40,512,288);
      frame();
      if(isHost){game.keyDown('Enter');frame();game.keyDown('F6');}
      else {
        game.keyDown('F7');
        for(const c of '127.0.0.1')game.keyDown('Text',c);
        game.keyDown('Enter');
        for(const c of pin)game.keyDown('Digit'+c,c);
        game.keyDown('Enter');
      }
      return ()=>{
        frame();
        if(!game.status().network)throw Error("Session closed before completion "+JSON.stringify([isHost,t,frames,actions,events]));
        if(isHost) {
          if(game.status().players===2)connected=true;
          if(connected && game.status().players===1){
            game.keyDown('F8');
            const saved=JSON.parse(files.get(key));
            check(saved.dirt===JSON.parse(${JSON.stringify(data)}).dirt,'Guest mining changed host dirt');
            const profiles=Object.entries(saved.coopProfiles||{});
            check(profiles.length===1,'Expected one saved guest profile');
            check(/^[0-9a-f]{32}$/.test(profiles[0][0]),'Invalid saved guest identity');
            const profile=profiles[0][1];
            check(profile.species==='fox','Expected default Fox guest');
            check(profile.dirt>0,'Missing mined block in guest profile after '+frames+' frames');
            check(stateFrames>0,'Expected state frames in normal gameplay');
            check(bytes<=baseline[runtime]*.5,'Host traffic did not improve by 50%: '+bytes+' / '+baseline[runtime]);
            return 'host PASS frames='+frames+' stateFrames='+stateFrames+' bytes='+bytes+' packets='+packets+
              ' wireBytes='+(bytes+packets)+' reduction='+Math.round((1-bytes/baseline[runtime])*100)+'%';
          }
        } else if(game.status().network==='guest' && lastAck!==acks) {
          lastAck=acks;
          actions++;
          if(actions===2){game.keyDown('Digit2');game.release('Digit2');}
          if(actions===5)game.pointerDown(0,256,280,false,false);
          if(actions===100)game.release(0,256,280);
          if(actions===101)game.keyDown('KeyD');
          if(actions===120)game.release('KeyD');
          if(actions===130){
            game.keyDown('F8');
            const identities=JSON.parse(files.get('foxlight.coop.v1')||'{}');
            const savedIds=Object.entries(identities);
            check(savedIds.length===1 && /^[0-9a-f]{32}$/.test(savedIds[0][1]),'Guest identity not persisted per world');
            check(savedIds[0][1]===profileIdentity,'Persisted identity differs from guest handshake');
            return 'guest PASS bytes='+bytes+' packets='+packets+' wireBytes='+(bytes+packets);
          }
        }
        return '';
      };
    };
  `;
  await build({stdin:{contents:source,resolveDir:process.cwd()},bundle:true,format:'iife',outfile:bundle});
  writeFileSync(swift,`import Foundation
import JavaScriptCore
let network=FoxNetwork()
let ctx=JSContext()!
installRaster(ctx)
ctx.exceptionHandler={_,e in print(e!.toString()!);exit(2)}
let fn: @convention(block) (String, Int, String) -> String = {network.call($0,$1,$2)}
ctx.setObject(fn, forKeyedSubscript:"bridge" as NSString)
ctx.evaluateScript(try String(contentsOfFile:CommandLine.arguments[1],encoding:.utf8))
let host=CommandLine.arguments[2]=="host"
ctx.setObject("Swift",forKeyedSubscript:"runtime" as NSString)
ctx.setObject(readLine()!,forKeyedSubscript:"pin" as NSString)
let step=ctx.evaluateScript(host ? "probe(true,bridge,pin,runtime)" : "probe(false,bridge,pin,runtime)")!
var announced=false
for _ in 0..<600 {
    let result=step.call(withArguments:[])!.toString()!
    if result != "" {print("Swift",result);exit(0)}
    if host && !announced && ctx.evaluateScript("probeListening")!.toBool() {print("READY");fflush(stdout);announced=true}
    usleep(24000)
}
exit(1)
`);
  symlinkSync(join(process.cwd(),'assets/foxlight/creatures/sheets'),join(dir,'creatures'));
  execFileSync('swiftc',['-O','macos/Raster.swift','macos/Network.swift',swift,'-o',exe]);
  await import(bundle);
  for(const nodeHost of [true,false]){
    const pin=net('code');
    const child=spawn(exe,[bundle,nodeHost?'client':'host'],{stdio:['pipe','pipe','inherit']});
    const ended=once(child,'exit');
    try {
      const ready=new Promise((resolve,reject)=>{
        const timer=!nodeHost?setTimeout(()=>reject(Error('Swift host did not start listening')),20000):null;
        timer?.unref();
        child.stdout.setEncoding('utf8');
        child.stdout.on('data',chunk=>{
          process.stdout.write(chunk);
          if(chunk.includes('READY')){clearTimeout(timer);resolve();}
        });
        ended.then(()=>{clearTimeout(timer);resolve();});
      });
      if(!nodeHost){child.stdin.end(pin+'\n');await ready;assert.equal(child.exitCode,null,'Swift host exited before listening');}
      const step=globalThis.probe(nodeHost,net,pin,'Node');
      if(nodeHost)child.stdin.end(pin+'\n');
      let result;
      for(let i=0;i<1800 && !result;i++){result=step();await delay(24);}
      assert.match(result,/PASS/);
      console.log('Node',result);
      assert.equal((await ended)[0],0);
    } finally {child.kill();net('stop');}
  }
} finally {rmSync(dir,{recursive:true,force:true});}
