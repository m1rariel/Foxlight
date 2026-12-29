import assert from 'node:assert/strict';
import {createGame,snapshot} from '../game/world.js';
import {materials} from '../game/stock.js';
import {addStock,itemName,stockCount} from '../game/inventory.js';
import {RECIPES,makeFixture,recipeKnown} from '../game/craft.js';
import {stationNames} from '../game/workshop.js';
import {discoverMaterial,learnRecipe,recipeHint} from '../game/recipe-discovery.js';
import {relicNames} from '../game/relics.js';
import {mimicItems} from '../game/gear.js';
import {ancientItems} from '../game/ancient-items.js';

const fresh=()=>createGame(undefined,'cat',{seed:42,size:'small',generatorVersion:9});
const starter=fresh().pack.cells.filter(Boolean).map(c=>c.item);
const catalog=new Set([...materials,...starter,...Object.keys(relicNames),...Object.keys(ancientItems)]);
for(const old of ['ore','rareOre'])catalog.delete(old);
const groups={
  'Природные ресурсы':'dirt stone wood spark apple mushroom waterBucket lavaBucket poisonBucket honeyBucket dewBucket gravel ice snow fiber berry sand fish rareFish legendaryFish starShard',
  'Руда, металлы, минералы':'copperOre tinOre ironOre silverOre goldOre cobaltOre titaniumOre copper tin iron silver gold cobalt titanium bronze steel deepAlloy coal crystal',
  'Инструменты':'pickaxe axe bucket torch fishingRod',
  'Боевое снаряжение':'sword fangBlade bow arrow poisonArrow yesterdayLight dawnThread hollowStar',
  'Броня':'springBoots goldGlove',
  'Аксессуары':'catCharm greedRing mimicNecklace mimicHeart ribbon beaconLens heartRing trailRing',
  'Зелья':'healingPotion clarityPotion staminaPotion defensePotion windPotion',
  'Блюда':'soup bakedApple stew berryPie mintSalad',
  'Семена и растения':'seeds crop mintSeeds mint',
  'Строительные блоки':'obsidian amberBlock astralGlass healingResin plank nail fence paving window door ladder slope platform roof paint glass vial floor cloth brick thread lens enchantBlank wall gate',
  'Мебель и станции':'workbench chest furnace anvil campfire pump pipe tank bed teleporter table shelf sign rack mannequin sawmill loom alchemy kitchen jeweler enchanting forge chair wardrobe frame carpet curtains lamp bench lantern flowerBox vane',
  'Реликвии':Object.keys(relicNames).join(' '),
};
const categories=Object.values(groups).map(s=>s.split(' '));
for(const id of catalog)if(id.startsWith('gearR')){
  const n=Number(id.slice(5));
  categories[n<59?3:n<79?2:n<109?4:5].push(id);
}
assert.equal(categories.length,12);
assert.ok(categories.every(c=>c.length));
assert.deepEqual(new Set(categories.flat()),catalog);
assert.equal(categories.flat().length,catalog.size);
assert.equal(new Set([...catalog].map(itemName)).size,catalog.size);
assert.ok(catalog.size>=200 && catalog.size<=350);

const sources=new Map();
function source(id,route,...needs){sources.set(id,{route,needs});}
for(const id of starter)source(id,'Стартовый рюкзак');
source('apple','Стартовый рюкзак или сбор обычного урожая');
source('crop','Посеять семена и собрать урожай','seeds');
source('mintSeeds','Собрать на берегу водоёма');
source('mint','Посеять мяту и дождаться урожая','mintSeeds');
source('spark','Победить слизня','sword');
source('fish','Подсечь обычную рыбу у открытой воды','fishingRod');
source('rareFish','Рыбалка ур. 2 · удерживать рыбу в зоне ловли','fishingRod','fish');
source('legendaryFish','Рыбалка ур. 5 · утомить рыбу и подтянуть к берегу','fishingRod','fish');
source('starShard','Подобрать упавший осколок во время звёздного дождя');
const beacon=['crop','stone','wood','spark'];
source('yesterdayLight','Зажжённый маяк · Искра и боевые навыки ур. 5',...beacon);
source('dawnThread','Зажжённый маяк · Искра, боевые навыки ур. 7 и атлетика ур. 5',...beacon);
source('hollowStar','Зажжённый маяк · Искра и магия ур. 5',...beacon);
source('wood','Срубить дерево','axe');
source('fiber','Собрать у дома справа');
source('berry','Собрать у дома слева');
source('mushroom','Собрать в Грибном лесу');
source('sand','Точка сбора в пустыне');
source('crystal','Точка добычи в Кристальных пещерах');
source('catCharm','Котом победить мини-босса Грибного леса','sword');
for(const id of Object.keys(mimicItems))source(id,'Победить Мимика и подобрать случайный трофей','sword');
for(const [id,zone] of Object.entries({
  stone:'под почвой',dirt:'поверхность долины',ice:'Морозные вершины',snow:'Морозные вершины',
  gravel:'под землёй с ряда 26',copperOre:'склоны долины',tinOre:'верх Грибного леса под землёй',
  ironOre:'ниже меди в долине',silverOre:'пещеры Морозных вершин',goldOre:'под пустыней',
  cobaltOre:'Кристальные пещеры',titaniumOre:'Огненные глубины',
}))source(id,'Добыть киркой · '+zone,'pickaxe');
for(const [fluid,zone] of Object.entries({water:'озеро',lava:'глубины',honey:'джунгли',poison:'Грибной лес',dew:'небеса'}))
  source(fluid+'Bucket','Набрать ведром · '+zone,'bucket');
for(const [id,a,b] of [['obsidian','waterBucket','lavaBucket'],['amberBlock','waterBucket','honeyBucket'],
  ['astralGlass','dewBucket','lavaBucket'],['healingResin','honeyBucket','poisonBucket']])
  source(id,'Соединить жидкости и добыть блок · '+itemName(a)+' + '+itemName(b),a,b,'pickaxe');
const rooms={127:'Подземная деревня',128:'Древняя библиотека',129:'Гробница',131:'Грибная колония',133:'Логово зверя'};
for(const id of Object.keys(relicNames)){
  const room=id.slice(5,8);
  assert.ok(rooms[room]);
  source(id,rooms[room]+' · осматривать находки при повторных посещениях');
}

// Independent world interactions. Material and linked unlocks run through game code.
const events=[
  ['R010 R163'],['R011 R021'],['R136 R137 R138 R139 R152 R171'],['R038 R154 R153'],
  ['R125 R133','mint'],['R126'],['R127 R148','crystal'],['R130','apple'],['R131','mushroom'],['R132','berry'],
  ['R142 R155','workbench'],['R143 R145 R151 R156 R159'],['R158','crop'],
  ['R150','workbench'],['R124','berry'],['R129','crop'],['R110 R115','lens'],
  ['R157','crop','stone','wood','spark'],['R120','crop','stone','wood','spark','lens'],
];
const g=fresh(), have=new Set(), made=new Set();
const station=r=>Object.keys(stationNames).find(k=>stationNames[k]===r.station);
const has=id=>have.has(id);
function gain(id){
  have.add(id);
  discoverMaterial(g,id,false);
}
function craft(r){
  const trial=fresh(),place=station(r),at={x:248,y:208};
  trial.used=true;
  Object.assign(trial.h,{x:264,y:208,grounded:true});
  if(place==='workbench')trial.workbenches=[at];
  else if(place)trial.stations=[{...at,item:place}];
  trial.knownRecipes=new Set(g.knownRecipes);
  for(const {item,count} of r.inputs)assert.equal(addStock(trial,item,count),count,r.id);
  assert.ok(makeFixture(trial,r.output.item,1,r.id),r.id);
  const loaded=createGame(JSON.parse(JSON.stringify(snapshot(trial))));
  assert.equal(stockCount(loaded,r.output.item),r.output.count,r.id);
}
let before;
do {
  before=have.size+made.size;
  for(const [id,{needs}] of sources)if(!has(id)&&needs.every(has))gain(id);
  for(const [ids,...needs] of events)if(needs.every(has))
    for(const id of ids.split(' '))learnRecipe(g,id,false);
  for(const r of RECIPES){
    if(made.has(r.id)||!recipeKnown(g,r.id)||(r.station&&!has(station(r)))||!r.inputs.every(i=>has(i.item)))continue;
    craft(r);
    made.add(r.id);
    gain(r.output.item);
  }
} while(before<have.size+made.size);
assert.deepEqual(have,catalog);
assert.equal(made.size,RECIPES.length);

const products=new Set(RECIPES.map(r=>r.output.item));
const alternatives=[...products].filter(id=>RECIPES.filter(r=>r.output.item===id).length>1);
assert.deepEqual(alternatives.sort(),['healingPotion','steel']);
assert.equal(RECIPES.length,167);
assert.equal(products.size,165);
assert.equal(catalog.size,230);
const found=[...catalog].filter(id=>!products.has(id));
assert.equal(found.length,65);

const lines=[
  '# Foxlight · Каталог предметов',
  '',
  catalog.size+' видов в '+categories.length+' категориях. '+made.size+' рецептов дают '+products.size+' разных изделий. Ещё '+found.length+' видов доступны без изготовления.',
  '',
  'Повторные рецепты, свойства и редкость не увеличивают число видов. Проверка использует подготовленные материалы и станции. События открытия рецептов и добыча заданы как условия.',
];
for(const [i,label] of Object.keys(groups).entries()){
  lines.push('','## '+label+' · '+categories[i].length,'','|Вид|Код|Как получить|','|---|---|---|');
  for(const id of categories[i]){
    const paths=RECIPES.filter(r=>r.output.item===id).map(r=>
      r.id+' · '+(r.station??'вручную')+' · '+(recipeHint(r.id)??'известно со старта')+' · '+
      r.inputs.map(x=>itemName(x.item)+' ×'+x.count).join(' + '));
    if(sources.has(id))paths.push(sources.get(id).route);
    assert.ok(paths.length && itemName(id)!==id,id);
    lines.push('|'+itemName(id)+'|'+id+'|'+paths.join('<br>')+'|');
  }
}
console.log(lines.join('\n'));
