// #243. Independent trips from the same fresh v7 world using input only.
import {bronzePick} from './pickaxe-route.mjs';
import assert from 'node:assert/strict';
import {createGame,snapshot,promptFor,STEP} from '../game/world.js';
import {stockCount} from '../game/inventory.js';
import {materialAt} from '../game/grid.js';
import {editPack} from '../game/pack-controls.js';
import {gearItems} from '../game/gear.js';
import {armorPoints} from '../game/armor.js';
import {run,walk,act,craft,logs} from './material-route.mjs';

const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
function use(g,type){
  assert.equal(promptFor(g)?.type,type);
  run(g,1,{press:true,use:true});
  run(g,90);
}
function travel(g,x){
  for(let i=0;i<9000 && Math.abs(g.h.x-x)>10;i++)
    run(g,1,{left:g.h.x>x,right:g.h.x<x,jump:g.h.grounded,slash:true});
  run(g,100,{slash:true});
  assert.ok(Math.abs(g.h.x-x)<16);
}
function mine(g){
  const dig=(x,y)=>{if(materialAt(g.grid,x,y,'front',g.map.baseAt))act(g,x,y);};
  // Floor y → tunnel lengths in cells to the left and right of the shaft.
  const widths={272:[2,6],288:[0,2],384:[3,0],416:[3,0],448:[1,2],560:[3,0],592:[3,2],688:[3,6],704:[0,2],720:[12,12],752:[0,12],848:[5,12],880:[5,0],912:[2,0]};
  for(let floor=0;floor<70 && g.h.y<=928;floor++){
    const y=g.h.y;
    for(const dir of [-1,1]){
      const width=widths[y]?.[dir===-1?0:1]??0;
      for(let n=1;n<=width;n++){
        const x=264+dir*n*16;
        dig(x,y-16);dig(x,y-32);
        walk(g,x);
      }
      if(width)walk(g,264);
    }
    act(g,264,y);
    assert.ok(g.h.y>y);
  }
  for(let i=0;g.h.y>208 && i<100;i++)act(g,264,g.h.y-16,'stone',true);
  assert.equal(g.h.y,208);
}
const g=createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:7});
assert.equal(g.rules.mode,1);
assert.equal(g.map.biomeAt(g.h.x,g.h.y),'valley');
assert.equal(armorPoints(g),0);
assert.equal(stockCount(g,'sword'),1);
console.log('valley',g.h.x,g.h.y,g.h.hp,'sword');
const x=g.recipeSites.abandoned.x;
walk(g,x+10);use(g,'abandoned');walk(g,x-14);use(g,'modelLadder');walk(g,x+10);use(g,'abandoned');
logs(g,46);walk(g,56);
for(let i=0;i<27;i++){
  if(i)run(g,53/STEP);
  use(g,'workshop');
}
walk(g,264);craft(g,'R001',true);bronzePick(g);mine(g);
assert.ok(stockCount(g,'ironOre')>=42,String(stockCount(g,'ironOre')));
assert.ok(stockCount(g,'copperOre')>=26);
console.log('ores',stockCount(g,'copperOre'),stockCount(g,'ironOre'));
run(g,1,{left:g.workbenches[0].x>g.h.x,right:g.workbenches[0].x<g.h.x});run(g,20);
assert.ok(g.stations.some(s=>s.item==='furnace'));
function repeat(g,id,n){for(let i=0;i<n;i++)craft(g,id);}
function equip(g,id){
  const item='gear'+id,ui={packFilter:'equipment'};
  editPack(g,ui,'cell:'+g.pack.cells.findIndex(c=>c?.item===item));
  assert.ok(editPack(g,ui,'wear:'+gearItems[item].slots[0]),id);
}
for(const [zone,target,sword,armor,defense] of [
  ['jungle',1800,'R039',['R081'],1],
  ['mushroom',-900,'R047',['R081'],1],
  ['desert',4200,'R047',['R079','R080','R081','R082','R083','R084'],10],
  ['frost',-3600,'R051',['R091','R092','R093','R094','R095','R096'],22],
]){
  let f=reload(g);
  repeat(f,'R012',{jungle:4,mushroom:1,desert:13,frost:0}[zone]);
  repeat(f,'R014',{jungle:0,mushroom:7,desert:7,frost:21}[zone]);
  if(zone==='frost'){craft(f,'R029');repeat(f,'R020',2);}
  if(zone!=='jungle'){
    walk(f,272);run(f,1,{right:true});run(f,20);craft(f,'R004',true);
  }
  if(armor.length===6){
    walk(f,256);run(f,1,{left:true});run(f,20);craft(f,'R006',true);
    repeat(f,'R031',7);
  }
  craft(f,'R036');
  for(const id of [sword,...armor]){craft(f,id);equip(f,id);}
  f=reload(f);
  assert.equal(armorPoints(f),defense);
  assert.equal(f.gear.mainHand,'gear'+sword);
  if(zone==='desert')travel(f,1800);
  if(zone==='frost')travel(f,-900);
  travel(f,target);
  assert.equal(f.map.biomeAt(f.h.x,f.h.y),zone);
  assert.equal(armorPoints(f),defense);
  for(const id of [sword,...armor])assert.equal(f.gear[gearItems['gear'+id].slots[0]],'gear'+id);
  console.log(zone,f.h.x,f.h.y,f.h.hp,f.gear);
}
