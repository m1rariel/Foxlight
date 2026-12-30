import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,tick,STEP,snapshot,promptFor} from '../game/world.js';
import {creature} from '../game/encounters.js';
import {addStock} from '../game/inventory.js';
import {Screen} from '../game/art.js';
import {drawGreenPortal} from '../game/portal-art.js';
import {crossColorHall,reachDungeonRoom} from './dungeon-travel.mjs';

const scene=()=>{
  const g=createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:8});
  g.used=true;
  g.slimes=[];
  g.encounters.remaining=60;
  return g;
};
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const use=g=>tick(g,STEP,{press:true,use:true});
function approach(g,p){
  Object.assign(g.h,{x:p.x,y:p.y,grounded:true,vx:0,vy:0});
}
const cases={
  blue:['valley','Испытание','маяк',g=>g.lit=true],
  purple:['mushroom','Элитное подземелье','10 побед',g=>g.forestWins=10],
  gold:['desert','Сокровищница','ключ',g=>{
    approach(g,g.greenPortal);use(g);
    reachDungeonRoom(g);
    crossColorHall(g,'right');
    use(g);
    crossColorHall(g,'left');
    use(g);
    assert.equal(g.coins,10);
  }],
  red:['depths','Владения босса','глубин',g=>g.miniWins.add('depths')],
  black:['sky','Секретная аномалия','8 мини-боссов',g=>g.miniWins=new Set(g.miniSites.map(p=>p.biome))],
};
for(const [color,[biome,name,condition,unlock]] of Object.entries(cases)){
  test(color+' shows purpose, refuses locked entry, resumes and exits at the original gate',()=>{
    let g=scene();
    const p=g.gates.find(p=>p.color===color);
    assert.equal(g.map.biomeAt(p.x,p.y-1),biome);
    approach(g,p);
    assert.ok(promptFor(g).label.includes(name));
    assert.ok(promptFor(g).label.includes(condition));
    use(g);
    assert.ok(!g.expedition);
    assert.equal(g.h.x,p.x);
    unlock(g);
    approach(g,p);
    g=reload(g);
    use(g);
    assert.equal(g.expedition.portal.color,color);
    g=reload(g);
    assert.equal(g.expedition.portal.color,color);
    if(color!=='red'){
      reachDungeonRoom(g);
      g=reload(g);
      assert.equal(g.expedition.portal.color,color);
      assert.ok(!g.expedition.trail);
    }
    use(g);
    assert.ok(!g.expedition);
    assert.equal(g.h.x,p.x);
    assert.equal(g.h.y,p.y);
    assert.equal(g.coins,color==='gold'?10:0);
  });
}
test('only kills inside the mushroom forest count, persisted and capped at ten',()=>{
  let g=scene();
  addStock(g,'bow',1);addStock(g,'arrow',20);
  const defeat=biome=>{
    const p=g.miniSites.find(s=>s.biome===biome);
    approach(g,p);
    const m=creature('slime',p.x+Math.sign(p.offset)*16,p.y,biome);
    Object.assign(m,{hp:1,freeze:10});
    g.slimes=[m];
    tick(g,STEP,{cast:{kind:'arrow',x:m.x,y:m.y-16}});
    for(let i=0;i<8;i++)tick(g,STEP);
    assert.equal(m.hp,0);
  };
  defeat('valley');
  assert.equal(g.forestWins,0);
  for(let i=0;i<9;i++)defeat('mushroom');
  g=reload(g);
  assert.equal(g.forestWins,9);
  approach(g,g.gates.find(p=>p.color==='purple'));
  use(g);
  assert.ok(!g.expedition);
  defeat('mushroom');defeat('mushroom');
  assert.equal(g.forestWins,10);
  approach(g,g.gates.find(p=>p.color==='purple'));
  use(g);
  assert.equal(g.expedition.portal.color,'purple');
});
test('six different portal cores',()=>{
  const cores=new Set();
  for(const color of [undefined,...Object.keys(cases)]){
    const b=new Screen(128,128);
    drawGreenPortal(b,64,100,0,color);
    cores.add(b.data[75*128+64]);
  }
  assert.equal(cores.size,6);
});
test('all eight red gates have a realm title and require their own local win',async()=>{
  const {title,unlocked}=await import('../game/gates.js');
  const g=scene(),gates=g.gates.filter(p=>p.color==='red');
  assert.equal(new Set(gates.map(p=>p.biome)).size,8);
  for(const p of gates){
    assert.notEqual(title(p),'Каменная пещера');
    g.miniWins=new Set([p.biome]);
    assert.deepEqual(gates.filter(other=>unlocked(g,other)),[p]);
  }
});

test('#510 · preserve a partial gate list and forest wins without generating entrances',()=>{
  for(const generatorVersion of [8,9]){
    const raw=snapshot(createGame(undefined,'fox',{generatorVersion,size:'small',seed:42}));
    const {x,y}=raw.gates.find(p=>p.biome==='depths');
    for(const gates of [undefined,[],[{x,y,color:'red'}],raw.gates.slice(2)]){
      const g=createGame({...raw,gates,forestWins:7});
      assert.ok(g.used);
      const again=reload(g);
      assert.ok(again.used);
      assert.equal(again.forestWins,7);
      assert.deepEqual(again.gates,gates?.length===1?[{x,y,color:'red',biome:'depths'}]:gates??[]);
    }
  }
});
