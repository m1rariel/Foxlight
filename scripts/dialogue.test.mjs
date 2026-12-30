import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, promptFor } from '../game/world.js';
import { roles, chapters, meet, speaker, followTrails, finished } from '../game/resident-journal.js';
import { dialogueView, dialogueAction } from '../game/dialogue.js';
import { session } from '../game/session.js';
import { W,H } from '../game/art.js';
import { stockCount } from '../game/stock.js';
import { addStock } from '../game/inventory.js';
import { villageSeller } from '../game/village-trade.js';
import { BEACON,beds } from '../game/valley.js';
import { clockAtMinute } from '../game/calendar.js';

const create=()=>createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:9});
const stand=(g,x)=>Object.assign(g.h,{x,y:g.map.ground(x),grounded:true,vx:0,vy:0});
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
function launch(g) {
  let data=JSON.stringify(snapshot(g)),time=0;
  const play=session({storage:{probe(){},getItem:k=>k==='foxlight.world.v2'?data:null,
    setItem(k,v){if(k==='foxlight.world.v2')data=v;}},sound:{enable(){},play(){}}});
  function frame(n=1){while(n--)play.frame(time+=50,W,H);}
  function press(key,n){play.keyDown(key);play.release(key);frame(n);}
  function click(id){
    for(let x=3;x<W;x+=6)for(let y=3;y<H;y+=6)if(play.point(x,y)?.id===id){
      play.pointerDown(0,x,y,false,false);play.release(0);frame();return;
    }
    assert.fail(id);
  }
  frame();
  return {press,click,mode:()=>play.status().mode,read:()=>JSON.parse(data)};
}

test('all eleven NPCs open a paused conversation and save to the residents book',()=>{
  assert.equal(roles.length,11);
  for(const role of roles){
    const g=create();
    stand(g,(g.residents.find(p=>p.role===role)?.site??villageSeller(g,role)).x);
    assert.equal(speaker(promptFor(g)),role);
    const p=launch(g);
    p.press('KeyE',10);
    assert.equal(p.mode(),'dialogue',role);
    const clock=p.read().clock;
    p.click('talk-main');
    assert.equal(p.read().residentJournal[role].accepted,true);
    assert.equal(p.read().clock,clock);
    if(role==='villager'){
      p.press('Digit1');
      assert.equal(p.read().residentJournal[role].step,0);
      p.click('talk-answer:1');
      p.press('Digit2');
      assert.equal(p.read().residentJournal[role].step,1);
    }
    p.press('Escape');
    assert.equal(p.mode(),'play');
    p.press('KeyQ');
    p.press('KeyJ');
    assert.equal(p.mode(),'resident-book');
    p.click('talk-close');
    assert.equal(p.mode(),'quest');
  }
});

function prove(g,q){
  if(q.contact){
    assert.ok(meet(g,q.contact).length);
    assert.deepEqual(meet(g,q.contact),[]);
  }
  if(q.items)for(const [id,n] of Object.entries(q.items))assert.ok(addStock(g,id,n),id);
  for(const id of q.route??[]){
    const mint=g.workshopSites.find(s=>s.item==='mintSeeds').x;
    const camp=role=>g.residents.find(p=>p.role===role).camp.x;
    const x={west:g.fires[0],fire:g.fires[1],east:g.fires[2],beds:beds[1],model:g.recipeSites.abandoned.x,
      beacon:BEACON,nightBeacon:BEACON,mintSeeds:mint,dawnMint:mint,mushroom:camp('picker'),
      nightForest:camp('picker'),desert:camp('baker'),jungle:camp('farmer'),scarfFrost:camp('tailor'),scarfForest:camp('picker')}[id];
    g.clock=clockAtMinute(id==='dawnMint'?1800:1300);
    g.lit=true;
    stand(g,x);
    followTrails(g);
  }
  switch(q.key){
    case 'note':g.keeperNoteRead=true;break;
    case 'rows':g.crops.fill(1);break;
    case 'paint':g.finishes.set('sample',{});break;
    case 'model':for(const id of ['R136','R137','R138','R139','R152','R171'])g.knownRecipes.add(id);break;
    case 'scarf':g.h.cosmeticScarf=g.scarfGift='green';break;
    case 'home':g.decor.push({item:'table'},{item:'bed'});break;
    case 'pie':g.decor.push({item:'table'});addStock(g,'berryPie',1);break;
    case 'camp':g.decor.push({item:'torch',x:304,y:g.map.ground(311)-16});break;
    case 'bench':case 'curtains':case 'carpet':case 'flowerBox':addStock(g,q.key,1);break;
  }
}

test('66 chapters with controlled evidence, messages, one-time completion and relocation',()=>{
  for(const role of roles){
    const g=create(),person=g.residents.find(p=>p.role===role);
    for(const id of person?.reward?.split(' ')??[])g.knownRecipes.add(id);
    const app={mode:'dialogue',talk:{role,greetings:meet(g,role)}};
    const list=chapters(g,role);
    assert.equal(list.length,6);
    const act=(id='talk-main')=>dialogueAction(g,app,id);
    for(const [i,[title,,q]] of list.entries()){
      if(person)assert.equal(person.site.x,person.camp.x);
      assert.equal(dialogueView(g,app).title,title);
      act();
      prove(g,q);
      if(!q.choices)assert.equal(dialogueView(g,app).primary,'Завершить',title);
      act(q.choices?'talk-answer:'+q.answer:'talk-main');
      assert.equal(g.residentJournal[role].step,i+1,title);
      act();
    }
    act();
    assert.ok(finished(g,role));
    if(person)assert.equal(person.site.x,person.home.x);
  }
});

test('older settlers stay home, new ones require both chains, partial trails resume',()=>{
  const save={...snapshot(create()),knownRecipes:['R154']};
  let g=createGame(save);
  const elder=g=>g.residents.find(p=>p.role==='villager');
  assert.equal(elder(g).site.x,elder(g).camp.x);
  delete save.residentJournal;
  g=reload(createGame(save));
  assert.equal(elder(g).site.x,elder(g).home.x);
  g=createGame({...save,residentJournal:{villager:{step:2,accepted:true,marks:1},farmer:{step:-1}}});
  assert.equal(g.residentJournal.farmer,undefined);
  stand(g,BEACON);
  g.noclip=true;
  followTrails(g);
  assert.equal(g.residentJournal.villager.marks,1);
  g.noclip=false;
  followTrails(g);
  g=reload(g);
  assert.equal(g.residentJournal.villager.marks,2);
  stand(g,g.fires[2]);
  followTrails(g);
  assert.deepEqual(g.trails,[]);
  assert.equal(g.residentJournal.villager.marks,3);
});

test('opening a conversation spends nothing, S gives one berry, and a known recipe stays available',()=>{
  const g=create(),site=g.residents.find(p=>p.role==='herbalist').site;
  stand(g,site.x);
  addStock(g,'berry',2);
  const p=launch(g);
  p.press('KeyE',10);
  const before=createGame(p.read());
  assert.equal(before.knownRecipes.has('R124'),false);
  assert.equal(stockCount(before,'berry'),2);
  p.press('KeyS');
  assert.equal(p.mode(),'play');
  const after=createGame(p.read());
  assert.ok(after.knownRecipes.has('R124'));
  assert.equal(stockCount(after,'berry'),1);
  const again=launch(after);
  again.press('KeyE',10);
  again.press('KeyS');
  assert.equal(again.mode(),'dialogue');
  assert.equal(stockCount(createGame(again.read()),'berry'),1);
});

test('completed yard tasks keep conversations and replies accessible after restart',()=>{
  for(const [role,id] of [['picker','R131'],['gardener','R133'],['baker','R130']]){
    const g=create();
    g.knownRecipes.add(id);
    stand(g,g.residents.find(p=>p.role===role).site.x);
    const sender=roles.find(r=>chapters(g,r).some(([, ,q])=>q.contact===role));
    const step=chapters(g,sender).findIndex(([, ,q])=>q.contact===role);
    g.residentJournal[sender]={step,accepted:true,marks:0};
    const p=launch(g);
    p.press('KeyE',10);
    assert.equal(p.mode(),'dialogue');
    assert.equal(p.read().residentJournal[sender].marks,1);
    p.press('Enter');
    assert.equal(p.read().residentJournal[role].accepted,false);
    p.press('Escape');
    p.press('KeyQ');
    p.click('resident-book');
    p.click('talk-next');
    p.press('ArrowLeft');
    p.press('KeyQ');
    assert.equal(p.mode(),'play');
    assert.equal(createGame(p.read()).residentJournal[sender].marks,1);
  }
});

test('all nine settled residents still speak, including farms near the valley portal',()=>{
  for(const seed of [0,12,17,23,42,48,53,147,999999]){
    const g=createGame(undefined,'fox',{seed,size:'small',generatorVersion:9});
    const save=snapshot(g);
    save.knownRecipes=g.residents.flatMap(p=>p.reward?.split(' ')??[]);
    save.tailor={gift:'green',worn:true};
    for(const {role} of g.residents)save.residentJournal[role]={step:6};
    const settled=createGame(save);
    for(const {role,site,home} of settled.residents){
      assert.equal(site.x,home.x);
      stand(settled,site.x);
      assert.equal(speaker(promptFor(settled)),role,seed+' '+role);
    }
  }
});
