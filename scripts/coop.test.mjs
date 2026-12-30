import test from 'node:test';
import assert from 'node:assert/strict';
import {launcher} from '../game/launcher.js';
import {createGame,snapshot,tick,STEP} from '../game/world.js';
import {guestSession,remoteInput} from '../game/coop-player.js';
import {encodeFrame,decodeFrame} from '../game/coop-frame.js';

test('#616 · full, noisy, unchanged and corrupted frames',()=>{
  const data=new Uint32Array(512*288),old=data.slice();
  for(let i=0;i<data.length;i++)data[i]=0xff000000|(i*123457&0xffffff);
  for(const color of [null,0xffffffff,0xff000000]){
    if(color)data.fill(color);
    const line=encodeFrame(data,old);
    assert.ok(line.length<1024*1024);
    decodeFrame(line,old);
    assert.deepEqual(old,data);
    assert.equal(encodeFrame(data,old).length,4);
  }
  for(const line of ['~AAA','-///','A','щ!!!','-AAA','-kAAxxxx'])assert.throws(()=>decodeFrame(line,old));
});

test('#616 · five species can move independently, one clock and private packs',()=>{
  for(const species of ['fox','wolf','cat','rabbit','raccoon']){
    const g=createGame(null,species,{size:'small',seed:42,generatorVersion:9});
    g.used=true;
    const player=guestSession(g,[]),guest=player.world;
    assert.equal(guest.h.species,species);
    assert.notEqual(guest.pack,g.pack);
    assert.equal(guest.grid,g.grid);
    assert.notEqual(guest.h,g.h);
    assert.equal(remoteInput(player,['save']),false);
    assert.equal(remoteInput(player,['pointerDown',0,null,5]),false);
    assert.equal(remoteInput(player,['keyDown','__proto__','']),false);
    player.frame(0,512,288);
    const x=g.h.x;
    tick(guest,STEP,{down:true});
    assert.equal(g.drop,0);
    assert.ok(guest.drop>0);
    remoteInput(player,['keyDown','KeyN','']);
    assert.ok(!guest.noclip);
    remoteInput(player,['keyDown','KeyD','']);
    for(let i=1;i<=10;i++){tick(g,STEP);player.frame(i*40,512,288);}
    assert.ok(guest.h.x>x);
    assert.equal(g.h.x,x);
    assert.ok(Math.abs(g.t-10*STEP)<1e-8);
    assert.equal(guest.t,g.t);
  }
});

function pair(files=[new Map(),new Map()],ids=['a','b']) {
  const events=[[],[]],packets=[];
  const key='foxlight.valley.v1';
  if(!files[0].has(key))files[0].set(key,JSON.stringify({...snapshot(createGame()),x:264,y:208}));
  const games=files.map((store,i)=>launcher({
    storage:{probe(){},slots:()=>[],getItem:k=>store.get(k)??(i && k==='foxlight.coop.v1'?'{}':null),setItem:(k,v)=>store.set(k,v)},
    sound:{play(){},enable(){}},fullscreen(){},
    net(op,id,data) {
      if(op==='identity')return ids[i].repeat(32);
      if(op==='code')return '123456';
      if(op==='poll')return JSON.stringify(events[i].splice(0));
      if(op==='host')events[i].push(['listen',0,'127.0.0.1']);
      if(op==='join'){events[i].length=0;for(const q of events)q.push(['open',1,'']);}
      if(op==='send'){events[1-i].push(['data',1,data]);if(!i)packets.push(data);}
      if(op==='stop'||op==='drop')events[1-i].push(['close',1,'']);
      return '1';
    }
  }));
  const [host,guest]=games;
  let time=0;
  function run(n=1) {
    for(let i=0;i<n;i++) {
      host.frame(time+=40,512,288);
      guest.frame(time,640,360);
    }
  }
  function join(pin='123456',choice=0){
    guest.keyDown('F7');
    for(let i=0;i<choice;i++)guest.keyDown('ArrowRight');
    for(const c of '127.0.0.1')guest.keyDown('Text',c);
    guest.keyDown('Enter');
    for(const c of pin)guest.keyDown('Digit'+c,c);
    guest.keyDown('Enter');
    run(4);
  }
  run();host.keyDown('Enter');run();host.keyDown('F6');run();
  assert.equal(host.status().network,'host');
  return {host,guest,join,run,files,packets,events,read:()=>JSON.parse(files[0].get(key)),client:files[1]};
}

test('#616 · wrong PIN, reconnect, shared mining while host menu open, save and exit',()=>{
  const {host,guest,join,run,read,client}=pair();
  join('987654');
  assert.equal(host.status().players,1);
  assert.equal(guest.status().network,'');
  join();
  assert.equal(host.status().players,2);
  assert.equal(guest.status().network,'guest');
  guest.release('ControlLeft');guest.keyDown('F6');guest.release('F6');run();
  assert.equal(guest.status().network,'guest');
  host.blur();
  guest.keyDown('Digit2');guest.release('Digit2');run();
  guest.pointerDown(0,256+64,280+36,false,false);
  run(80);
  guest.release(0,320,316);run();
  guest.keyDown('F8');run();
  assert.equal(host.status().players,1);
  host.save();
  const data=read();
  const saved=data.coopProfiles['b'.repeat(32)];
  assert.ok(saved.dirt+saved.bag[1]>0);
  assert.equal(data.dirt+data.bag[1],0);
  assert.deepEqual(snapshot(createGame(data)).grid,data.grid);
  assert.deepEqual([...client.keys()],['foxlight.coop.v1']);
  join();
  assert.equal(guest.status().network,'guest');
  host.keyDown('F8');run();
  assert.equal(guest.status().network,'');
  assert.equal(guest.status().mode,'title');
});

test('#616 · three guests see the same changes without sharing controls',()=>{
  const g=createGame();
  g.used=true;
  const players=Array.from({length:3},()=>guestSession(g,[]));
  g.guests=new Set(players.map(p=>p.world));
  g.party=[g.h,...players.map(p=>p.world.h)];
  for(const p of players)p.frame(0,512,288);
  players[0].keyDown('KeyA');
  players[1].keyDown('KeyD');
  players[2].keyDown('Digit2');
  for(let i=1;i<=16;i++){
    tick(g,STEP);
    for(const p of players)p.frame(i*40,512,288);
  }
  assert.ok(players[0].world.h.x<g.h.x);
  assert.ok(players[1].world.h.x>g.h.x);
  assert.equal(players[2].world.h.x,g.h.x);
  assert.notEqual(players[2].world.h.tool,g.h.tool);
  players[1].world.coins++;
  assert.equal(g.coins,0);
  assert.equal(players[0].world.coins,0);
  assert.equal(players[1].world.coins,1);
});

test('#616 · enemies in a distant guest viewport stay active and engage that player',async()=>{
  const {tickEncounters}=await import('../game/encounters.js');
  const {createMiniBoss}=await import('../game/mini-boss.js');
  const g=createGame(null,'fox',{generatorVersion:9,size:'small',seed:42});
  g.used=true;
  const guest=guestSession(g,[]).world;
  g.guests=new Set([guest]);
  const m=g.slimes[0];
  m.tutorial=false;
  guest.cam=m.x-256;guest.camY=m.y-200;
  g.cam=g.map.east-512;g.h.x=g.map.east-128;
  m.away=19.99;
  tickEncounters(g,0.02);
  assert.ok(g.slimes.includes(m));
  assert.equal(m.away,0);
  const arena=createGame(),visitor=guestSession(arena,[]).world;
  arena.guests=new Set([visitor]);
  arena.slimes=[];
  arena.map={...arena.map,ground:()=>208,baseAt:(_x,y)=>y>=208?'stone':null};
  Object.assign(visitor.h,{x:700,y:208});
  arena.miniBoss=createMiniBoss(arena,{biome:'valley',x:620,y:208});
  assert.ok(arena.miniBoss);
  tick(arena,STEP);
  assert.equal(arena.miniBoss.disengaged,false);
});

test('#617 · host and client restart restore one guest, even after an abrupt close',()=>{
  const first=pair();
  first.join('123456',2);
  assert.equal(first.guest.status().network,'guest');
  first.guest.keyDown('KeyD');first.run(12);first.guest.release('KeyD');
  first.events[0].push(['close',1,'']);
  first.run();
  const id='b'.repeat(32),saved=first.read().coopProfiles[id];
  assert.equal(saved.species,'wolf');
  assert.ok(saved.x>first.read().x);
  first.host.keyDown('F8');
  const second=pair(first.files);
  second.join('123456',1);
  assert.equal(second.guest.status().network,'guest');
  second.host.keyDown('F8');
  const after=second.read().coopProfiles;
  assert.deepEqual(Object.keys(after),[id]);
  assert.equal(after[id].species,'wolf');
  assert.equal(after[id].x,saved.x);
});

test('#618 · gameplay uses state packets and keeps profile credentials out of the stream',()=>{
  const p=pair();
  p.join();
  p.run(12);
  const frames=p.packets.filter(s=>s.startsWith('S'));
  assert.ok(frames.length>=12);
  assert.ok(frames.every(s=>!s.includes('b'.repeat(32)) && !s.includes('coopProfiles')));
  assert.ok(!frames.at(-1).includes('"mapSpec"'));
  p.guest.keyDown('Escape');p.run(2);
  assert.ok(p.packets.at(-1).startsWith('F'));
  p.guest.keyDown('Escape');p.run(2);
  p.guest.keyDown('KeyB');p.run(2);
  assert.ok(p.packets.at(-1).startsWith('F'));
  p.guest.keyDown('Escape');p.run(2);
  assert.ok(p.packets.at(-1).startsWith('S'));
  assert.equal(p.guest.status().network,'guest');
});

test('#617 · wrong PIN does not register a guest, an unreadable key is preserved',()=>{
  const p=pair();
  p.join('000000');
  assert.equal(p.client.size,0);
  p.client.set('foxlight.coop.v1','corrupt');
  p.join();
  assert.equal(p.host.status().players,1);
  assert.deepEqual(p.read().coopProfiles,{});
  assert.equal(p.client.get('foxlight.coop.v1'),'corrupt');
});

test('#617 · a duplicate connection cannot take control of a live profile',()=>{
  const p=pair();
  p.join();
  assert.equal(p.host.status().players,2);
  p.events[0].push(['open',2,''],['data',2,'FOX2 123456'],['data',2,'P'+'b'.repeat(32)+':rabbit']);
  // Pump only the host; this synthetic second socket has no local game.
  p.host.frame(400);
  assert.equal(p.host.status().players,2);
  assert.ok(p.packets.includes('Ebusy'));
  p.host.save();
  assert.equal(Object.keys(p.read().coopProfiles).length,1);
  assert.equal(p.read().coopProfiles['b'.repeat(32)].species,'fox');
});

test('#617 · offline host saves keep returning heroes and profile keys separate across worlds',()=>{
  const first=pair();
  first.join('123456',3);
  first.host.keyDown('F8');first.run();
  const before=first.read();
  const file='foxlight.valley.v1';
  const offline=launcher({storage:{probe(){},slots:()=>[],getItem:k=>first.files[0].get(k),setItem:(k,v)=>first.files[0].set(k,v)},
    fullscreen(){},sound:{play(){},enable(){}}});
  offline.frame(0);offline.keyDown('Enter');offline.frame(40);offline.save();
  assert.deepEqual(first.read().coopProfiles,before.coopProfiles);
  const other=pair([new Map(),first.client],['c','d']);
  other.join('123456',4);
  const profiles=JSON.parse(first.client.get('foxlight.coop.v1'));
  assert.equal(profiles['c'.repeat(32)],'d'.repeat(32));
  assert.equal(profiles['a'.repeat(32)],'b'.repeat(32));
  assert.equal(other.read().coopProfiles['d'.repeat(32)].species,'rabbit');
  assert.equal(JSON.parse(first.files[0].get(file)).coopProfiles['b'.repeat(32)].species,'raccoon');
});

test('#617 · a guest rescue retries a failed host write and then stops',()=>{
  const host=createGame(),guest=guestSession(host,[]);
  let attempts=0;
  host.saveGuestDefeat=()=>++attempts>1;
  guest.world.defeatRevision=1;
  guest.save();guest.save();guest.save();
  assert.equal(attempts,2);
  assert.equal(host.defeatRevision??0,0);
});

test('#617 · an existing empty or damaged key registry is never replaced',()=>{
  for(const raw of ['', '{"invalid":"broken"}']) {
    const p=pair();
    p.client.set('foxlight.coop.v1',raw);
    p.join();
    assert.equal(p.host.status().players,1);
    assert.equal(p.client.get('foxlight.coop.v1'),raw);
  }
});

test('#617 · pointer chooses the fifth portrait and joins in a centered 640×360 window',()=>{
  const p=pair(),guest=p.guest;
  guest.keyDown('F7');p.run();
  guest.pointerDown(0,412,180);
  for(const c of '127.0.0.1')guest.keyDown('Text',c);
  guest.pointerDown(0,320,118);
  for(const c of '123456')guest.keyDown('Digit'+c,c);
  guest.pointerDown(0,385,284);
  p.run(5);
  assert.equal(guest.status().network,'guest');
  assert.equal(p.read().coopProfiles['b'.repeat(32)].species,'rabbit');
});
