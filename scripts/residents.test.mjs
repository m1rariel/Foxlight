import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,promptFor,snapshot,STEP,tick} from '../game/world.js';
import {yardSites} from '../game/yard-discovery.js';
import {blocked} from '../game/terrain.js';
import {addStock} from '../game/inventory.js';
import {Screen} from '../game/art.js';
import {paintDiscoveries} from '../game/discovery-art.js';
import {drawHero} from '../game/hero.js';

const create=(seed=42,size='small')=>createGame(undefined,'fox',{seed,size,generatorVersion:9});
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const locate=(g,role)=>g.residents.find(s=>s.role===role);
const stand=(g,{x,y})=>Object.assign(g.h,{x,y,grounded:true,vx:0,vy:0});

test('nine separate camps have clear ground, usable prompts and stable locations',()=>{
  for(const size of ['small','medium','large']) for(const seed of [0,23,42,48,53,147,999999]) {
    const g=create(seed,size);
    assert.equal(new Set(g.residents.map(s=>s.site.x)).size,9,size+'/'+seed);
    for(const {role,site} of g.residents) {
      stand(g,site);
      assert.equal(blocked(g,site.x,site.y),false,role);
      assert.notEqual(g.map.biomeAt(site.x,site.y-1),'valley');
      const p=promptFor(g);
      assert.equal(p?.x,site.x,role+' '+size+'/'+seed);
      assert.equal(p?.type,({farmer:'workshop',herbalist:'workshop',baker:'yard',gardener:'yard',picker:'yard'})[role]??role);
    }
    for(const site of yardSites(g)) {
      stand(g,site);
      assert.equal(promptFor(g)?.entity?.id,site.id,size+'/'+seed+' '+site.id);
    }
    assert.deepEqual(reload(g).residents.map(r=>r.camp),g.residents.map(r=>r.camp));
  }
});

test('after the story each second task triggers its own move in either order, purchases remain available',()=>{
  for(const [role,a,b] of [['herbalist','R124','R125'],['carpenter','R150','R155'],['baker','R130','R132'],['gardener','R133','R158']]) {
    for(const [first,last] of [[a,b],[b,a]]) {
      const g=createGame({...snapshot(create()),residentJournal:{[role]:{step:6}},knownRecipes:[first]});
      const {site,camp,home}=locate(g,role);
      assert.equal(site.x,camp.x);
      for(const gift of ['apple','mint','berry'])addStock(g,gift,1);
      g.professions.harvested.push(0);
      g.workbenches.push({x:248,y:208});
      stand(g,yardSites(g).find(s=>s.id===last)??site);
      tick(g,STEP,{press:true,use:true});
      for(let i=0;i<60;i++)tick(g,STEP);
      assert.ok(g.knownRecipes.has(last),last);
      assert.equal(site.x,home.x,role);
      assert.match(g.toast,/Лисьей долине/);
      assert.equal(g.residents.filter(r=>r.site.x===r.home.x).length,1);
      assert.equal(locate(reload(g),role).site.x,home.x);
      stand(g,camp);
      assert.notEqual(promptFor(g)?.x,camp.x);
      const sale=role==='herbalist'?'R126':role==='carpenter'?'R142':null;
      if(sale) {
        const offer=yardSites(g).find(s=>s.id===sale);
        assert.ok(Math.abs(offer.x-home.x)<16);
        stand(g,offer);
        assert.equal(promptFor(g)?.entity?.id,sale);
      }
    }
  }
});

test('standing residents match fox height within their idle bob',()=>{
  const g=create(),b=new Screen(120,80);
  const height=()=>70-Math.floor(b.data.findIndex(Boolean)/b.w);
  drawHero(b,g.h,60,70,0,g);
  const fox=height();
  for(const role of ['dyer','carpenter','herbalist','farmer','tailor']) {
    b.data.fill(0);
    const site={x:60,y:70,item:role};
    paintDiscoveries(b,{t:0,workshopSites:[site],recipeSites:{[role]:site}},0);
    assert.ok(Math.abs(height()-fox)<=2,role+' '+height()+'/'+fox);
  }
});
