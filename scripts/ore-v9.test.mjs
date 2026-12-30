import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { generateMap, GENERATOR_VERSION, SIZES } from '../game/generator.js';
import { ORES, oreVeins, oreZone } from '../game/ore-veins.js';
import { createGame } from '../game/world.js';
import { CELL } from '../game/grid.js';
import { fluidAt } from '../game/water.js';

const oldDigests = [
  '26a45d08127d2a31da78adc49d3a84f20d97e51717f4c57dc27ab08e829e3230',
  '852703b560ae86f1d9a2ef48c05b0cef3c23f99d816a84d0e8d0ad117740af40',
  '0164f1e3a2075e26d073421736a0e67b4bea422e68a9a757b865dde122749c06',
  '1d1d6f2dcef1b566c29315bf7e6fc5bbbcd0b8cc88b26c612ce40382a6c7af1e',
  'c72367e6d0f69db89fe491dddf39390a3406934091d7129093d716df42d3c5ad',
  'e10a48cb39cbf5af3f1a844511e4bfa248d2ce2f91b7b29455c7f31c761c1e12',
  '437fa0ec4f97bfb83358e5aec1e4b250a1cdd83224e766203b47b2175f214767',
  '6e0ff359baaf00bd7d2e08fa323bda965ebcc29aa51258733277b3d4fad470eb',
];
const at = (map,x,y) => map.baseAt(x,y,'front');
const directions=[[-CELL,0],[CELL,0],[0,-CELL],[0,CELL]];

test('v9 is the new-world default; sampled v1–8 geology stays unchanged',()=>{
  assert.equal(GENERATOR_VERSION,9);
  for(let generatorVersion=1;generatorVersion<=8;generatorVersion++) {
    const map=generateMap({size:'small',seed:42,generatorVersion});
    const hash=createHash('sha256');
    // Pre-v9 capture, both layers throughout the full map at 7x11-cell steps.
    for(let x=map.west;x<map.east;x+=7*CELL)
      for(let y=map.top;y<map.bottom;y+=11*CELL)
        hash.update(`${map.ground(x)}:${at(map,x,y)}:${map.baseAt(x,y,'back')};`);
    assert.equal(hash.digest('hex'),oldDigests[generatorVersion-1],`v${generatorVersion}`);
  }
});

for(const size of Object.keys(SIZES))for(const seed of [0,1,42,999999])
  test(`v9 ${size}/${seed}: slope copper, dry standing ledges, preserved openings and repeatability`,t=>{
    const parameters={size,seed,generatorVersion:9};
    const game=createGame(undefined,'fox',parameters), map=game.map;
    const copy=generateMap(parameters);
    const old=generateMap({...parameters,generatorVersion:8});
    const counts=Object.fromEntries(ORES.map(id=>[id,0]));
    function check(x,y) {
      const id=at(map,x,y), previous=at(old,x,y);
      assert.equal(id,at(copy,x,y));
      assert.equal(!!id,!!previous,'v9 must not fill or carve terrain');
      assert.equal(map.baseAt(x,y,'back'),old.baseAt(x,y,'back'));
      if(!ORES.includes(id))return;
      assert.equal(id,oreZone(map.biomeAt,map.ground,x,y));
      assert.ok(directions.some(([dx,dy])=>at(map,x+dx,y+dy)===id),'connected seam');
      if(id==='copperOre')assert.ok(map.ground(x-CELL)!==map.ground(x) || map.ground(x+CELL)!==map.ground(x),'copper column must touch a surface step');
      if(id==='titaniumOre') {
        assert.equal(map.biomeAt(x,y),'depths');
        for(const airY of [y-CELL,y-2*CELL]) {
          assert.equal(at(map,x,airY),null,'two natural air cells above support');
          assert.equal(fluidAt(game,x,airY),null,'standing volume must be dry');
        }
      }
    }
    // Exhaustive across all columns in the first 150 rows, then a documented
    // 17x29-cell deep sample. The standalone traversal covers all 84 walks.
    for(let x=map.west;x<map.east;x+=CELL)for(let y=0;y<150*CELL;y+=CELL) {
      const id=at(map,x,y);if(id in counts)counts[id]++;
      check(x,y);
    }
    for(let x=map.west;x<map.east;x+=17*CELL)for(let y=150*CELL;y<map.bottom;y+=29*CELL)check(x,y);
    for(const id of ORES)assert.ok(counts[id]>0,`${id} must exist in the checked upper region`);
    for(let x=map.west;x<map.east;x+=CELL)assert.equal(at(map,x,map.bottom-CELL),'stone');
    t.diagnostic(JSON.stringify({size,seed,counts}));
  });

test('v9 titanium rejects a fluid source even when there is enough standing room',()=>{
  // A synthetic unbroken ledge isolates the fluid predicate from cave layout.
  const rockAt=(x,y)=>y>=103;
  const biomeAt=()=> 'depths', ground=()=>0;
  const dry=oreVeins(42,biomeAt,ground,rockAt,{generatorVersion:9});
  const wet=oreVeins(42,biomeAt,ground,rockAt,{generatorVersion:9,dryAt:()=>false});
  let exposed=0;
  for(let x=-2000;x<2000;x++) {
    if(dry(x,103)==='titaniumOre')exposed++;
    assert.equal(wet(x,103),null);
    assert.equal(dry(x,104),null,'buried cells have no standing room');
  }
  assert.ok(exposed>0,'the fixture must exercise real seams');
});

test('#272 · a sector samples rock once per candidate and survives eviction at negative x',()=>{
  const counts=new Map();
  const rock=(x,y)=>{
    const key=x+','+y;
    counts.set(key,(counts.get(key)??0)+1);
    return true;
  };
  const ore=oreVeins(42,()=> 'valley',()=>0,rock);
  const sector=()=>Array.from({length:100},(_,i)=>ore(-10+i%10,30+Math.floor(i/10)));
  const first=sector();
  assert.ok(first.includes('copperOre'));
  assert.ok([...counts.values()].every(n=>n===1));
  assert.deepEqual(sector(),first);
  assert.ok([...counts.values()].every(n=>n===1));
  for(let n=0;n<512;n++)ore(n*10,30);
  counts.clear();
  assert.deepEqual(sector(),first);
  assert.ok(counts.size>0);
  assert.ok([...counts.values()].every(n=>n===1));
});
