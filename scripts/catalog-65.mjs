import { regaliaRows,miniNames } from '../game/regalia-table.js';
import { treasureRows } from '../game/treasure-table.js';
import { anglerRows, anglerItems } from '../game/angler-table.js';
import { names } from '../game/biomes.js';
import { series } from '../game/series.js';
import { requiredPickaxe } from '../game/series-tools.js';
import { bossNames } from '../game/gates.js';
import {huntGear} from '../game/hunt-gear.js';
import {huntMaterials,huntTable,mobNames} from '../game/hunt-loot.js';
import assert from 'node:assert/strict';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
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
categories[0].push(...Object.keys(huntMaterials));
for(const r of regaliaRows){
  categories[0].push(r.part);
  categories[3].push(r.weapon);
  categories[4].push(r.armor);
}
categories[5].push(...Object.keys(huntGear));
for(const row of treasureRows){
  categories[0].push(row.part);
  categories[5].push(row.item);
}
for(const row of anglerRows){
  categories[0].push(row.fish,row.part);
  categories[5].push(row.item);
  categories[7].push(row.dish);
}
for(const id of catalog)if(id.startsWith('gearR')){
  const n=Number(id.slice(5));
  categories[n<59?3:n<79?2:n<109?4:5].push(id);
}
assert.equal(categories.length,12);
assert.ok(categories.every(c=>c.length));
assert.deepEqual(new Set(categories.flat()),catalog);
assert.equal(categories.flat().length,catalog.size);
assert.equal(new Set([...catalog].map(itemName)).size,catalog.size);
// Q15 covered the base game. The owner approved exactly 25 new jewels
// and 25 unique components for #573 in addition to those 346 items.
const chests=new Set(treasureRows.flatMap(r=>[r.item,r.part]));
const base=[...catalog].filter(id=>!chests.has(id) && !Object.hasOwn(anglerItems,id));
assert.ok(base.length>=200 && base.length<=350);
assert.equal(base.length,346);
assert.equal(chests.size,50);
assert.equal(base.length+chests.size,396);
assert.equal(Object.keys(anglerItems).length,32);
assert.equal(catalog.size,428);

const sources=new Map();
function source(id,route,...needs){sources.set(id,{route,needs});}
for(const row of treasureRows){
  const place=(row.field?'Сундук биома':'Сундук в подземелье')+' · '+names[row.zone]+' · '+row.title+' · ';
  source(row.item,place+row.percent+'% вместо детали','sword');
  source(row.part,place+(100-row.percent)+'% вместо украшения','sword');
}
for(const row of regaliaRows){
  const from=(row.mini?'Мини-босс · '+miniNames[row.zone]:'Босс · '+bossNames[row.zone])+' · ';
  source(row.guaranteed,from+'100%', 'sword');
  source(row.extra,from+row.percent+'% вместо детали', 'sword');
  source(row.part,from+(100-row.percent)+'% вместо готовой вещи', 'sword');
}
for(const id of starter)source(id,'Стартовый рюкзак');
source('apple','Стартовый рюкзак или сбор обычного урожая');
source('crop','Посеять семена и собрать урожай','seeds');
source('mintSeeds','Собрать на берегу водоёма');
source('mint','Посеять мяту и дождаться урожая','mintSeeds');
source('spark','Победить слизня','sword');
source('fish','Подсечь обычную рыбу у открытой воды','fishingRod');
source('rareFish','Рыбалка ур. 2 · удерживать рыбу в зоне ловли','fishingRod','fish');
source('legendaryFish','Рыбалка ур. 5 · утомить рыбу и подтянуть к берегу','fishingRod','fish');
for(const row of anglerRows){
  const place='Рыбалка · '+names[row.zone]+' · ';
  const chance=field=>Object.values(row.odds).map(m=>m[field]+'%').join(' / ');
  source(row.fish,place+chance('local'),'fishingRod');
  source(row.part,place+chance('pieces'),'fishingRod');
  source(row.item,place+chance('ready'),'fishingRod');
}
source('starShard','Подобрать упавший осколок во время звёздного дождя');
for (const item of [...Object.keys(huntMaterials), ...Object.keys(huntGear).filter(id=>id.startsWith('trophy-'))]) {
  const mobs=Object.keys(mobNames).filter(id=>huntTable(id).some(e=>e.item===item));
  assert.ok(mobs.length,item);
  source(item,'Добыча · '+mobs.map(id=>mobNames[id]).join(', '),'sword');
}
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
const mining=fresh();
mining.h.tool=1;
mining.quickSlot=-1;
const picks=['pickaxe',...Object.keys(series).filter(id=>series[id].kind==='pickaxe')];
for(const [id,zone] of Object.entries({
  stone:'под почвой',dirt:'поверхность долины',ice:'Морозные вершины',snow:'Морозные вершины',
  gravel:'под землёй с ряда 26',copperOre:'склоны долины',tinOre:'верх Грибного леса под землёй',
  ironOre:'ниже меди в долине',silverOre:'пещеры Морозных вершин',goldOre:'под пустыней',
  cobaltOre:'Кристальные пещеры',titaniumOre:'Огненные глубины',
})){
  const tool=picks.find(key=>{
    mining.h.seriesTool=series[key];
    return !requiredPickaxe(mining,id);
  });
  assert.ok(tool,id);
  source(id,itemName(tool)+' · '+zone,tool);
}
for(const [fluid,zone] of Object.entries({water:'озеро',lava:'глубины',honey:'джунгли',poison:'Грибной лес',dew:'небеса'}))
  source(fluid+'Bucket','Набрать ведром · '+zone,'bucket');
for(const [id,a,b] of [['obsidian','waterBucket','lavaBucket'],['amberBlock','waterBucket','honeyBucket'],
  ['astralGlass','dewBucket','lavaBucket'],['healingResin','honeyBucket','poisonBucket']])
  source(id,'Соединить жидкости и добыть блок · '+itemName(a)+' + '+itemName(b),a,b,'pickaxe');
const rooms={127:'Подземная деревня',128:'Древняя библиотека',129:'Гробница',131:'Грибная колония',133:'Логово зверя'};
for(const id of Object.keys(relicNames)){
  const room=id.slice(5,8);
  assert.ok(rooms[room]);
  source(id,rooms[room]+' #'+room+' · осматривать находки при повторных посещениях');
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
  const previous=series[r.output.item]?.previousTool;
  if(previous)assert.equal(addStock(trial,previous,1),1,r.id);
  for(const {item,count} of r.inputs)assert.equal(addStock(trial,item,count),count,r.id);
  assert.ok(makeFixture(trial,r.output.item,1,r.id),r.id);
  const loaded=createGame(JSON.parse(JSON.stringify(snapshot(trial))));
  assert.equal(stockCount(loaded,r.output.item),r.output.count,r.id);
  if(previous)assert.equal(stockCount(loaded,previous),1,r.id);
}
let before;
do {
  before=have.size+made.size;
  for(const [id,{needs}] of sources)if(!has(id)&&needs.every(has))gain(id);
  for(const [ids,...needs] of events)if(needs.every(has))
    for(const id of ids.split(' '))learnRecipe(g,id,false);
  for(const r of RECIPES){
    const previous=series[r.output.item]?.previousTool;
    if(previous && !has(previous))continue;
    if(made.has(r.id)||!recipeKnown(g,r.id)||(r.station&&!has(station(r)))||!r.inputs.every(i=>has(i.item)))continue;
    craft(r);
    made.add(r.id);
    gain(r.output.item);
  }
} while(before<have.size+made.size);
assert.deepEqual(have,catalog);
assert.equal(made.size,RECIPES.length);
console.log(have.size,made.size,categories.map(c=>c.length));

const lines=[
  '# Foxlight · Каталог #65',
  '',
  '**'+catalog.size+' разных видов в 12 категориях.** Новый мир v9. В зачёт идёт вид предмета в рюкзаке. Учитывается доступность за подходящего героя, включая оберег Кота.',
  '',
  'В #576 [рыбалка в восьми биомах](../../docs/hunt-loot.md#рыбалка) добавила 32 вида. Для каждого биома можно поймать местную рыбу, найти деталь и снасть, приготовить блюдо. Шансы указаны для обычного, редкого и легендарного улова по порядку. Снасть также можно собрать из деталей.',
  '',
  'В базовом наборе 346 видов. По решению игрока от 28.12.2026 в #573 появились ещё 25 украшений и 25 деталей из [сундуков биомов и подземелий](../../docs/hunt-loot.md). Для каждого сундука достаточно одного открытия. Если выпала деталь, украшение собирается по рецепту R202–226.',
  '',
  'Из 85 изделий R039–123 четыре уже были в игре. В #184 добавился 81 вид к 121 прежнему. Ещё 20 видов добавили #185 и #186. Устаревшие ore и rareOre исключены. Редкость, свойства, экземпляры, размер стопки и способ получения счёт не меняют. У некоторых предметов несколько рецептов. [Шансы добычи и рецепты охотника](../../docs/hunt-loot.md). Промежуточные заготовки отнесены к строительным блокам, сапоги и перчатка Мимика к броне по слотам.',
  '',
  '## Как проверить на Mac',
  '',
  '1. В новом мире за Кота проверьте рюкзак, урожай и сбор материалов. Сверяйте найденные виды с таблицами. Для реликвий вернитесь в каждую из пяти комнат за третьим видом.',
  '2. Пройдите [маршруты мастерских и снаряжения](recipes.md). Сравните одинаковые изделия с разными свойствами. Изготовьте сталь по R020 и R172, зелье по R124 и R173. У каждой пары один вид в каталоге.',
  '3. После проверки источников, числа видов и отсутствия повторов подтвердите #65 в приложении Foxlight Tracker. Если что-то недоступно, укажите вид, героя и зерно мира.',
  '',
  '## Что проверяет скрипт',
  '',
  'Запуск из корня проекта — `node scripts/catalog-65.mjs`. Обновление таблицы — тот же запуск с `--write`.',
  '',
  'Скрипт сверяет состав рюкзака и каталог с таблицами, проверяет уникальность видов и названий. От стартовых вещей и перечисленных источников он последовательно открывает доступные рецепты. Для каждого из '+made.size+' рецептов проверяет достижимость станции и материалов, изготовление с подготовленным запасом и результат после загрузки. География, победы и события изучения заданы как условия. Полное прохождение одним героем скрипт не моделирует.',
  '',
  'Отдельные проверки охватывают [руды](../../scripts/ore-v9.test.mjs), [сбор](../../scripts/workshop-route.test.mjs), [мяту](../../scripts/mint-ring-route.test.mjs), [жидкости](../../scripts/fluids.test.mjs), [вёдра](../../scripts/buckets.test.mjs), [Мимика](../../scripts/mimic-loot.test.mjs), [получение оберега](../../scripts/wolf-mine-charm.test.mjs), [применение оберега](../../scripts/cat-charm.test.mjs), [реликвии](../../scripts/relics.test.mjs), [открытие серий](../../scripts/series-discovery.test.mjs) и [экипировку](../../scripts/series-crafting.test.mjs).',
];
for(const [i,label] of Object.keys(groups).entries()){
  lines.push('','## '+label+' · '+categories[i].length,'','|Вид|Код|Как получить|','|---|---|---|');
  for(const id of categories[i]){
    const paths=RECIPES.filter(r=>r.output.item===id).map(r=>
      r.id+' · '+(r.station??'вручную')+' · '+(recipeHint(r.id)??'известно со старта')+' · '+
      r.inputs.map(x=>itemName(x.item)+' ×'+x.count).join(' + ')+
      (series[id]?.previousTool?(series[id].kind==='axe'?' · нужен ':' · нужна ')+itemName(series[id].previousTool)+' (остаётся)':''));
    if(sources.has(id))paths.push(sources.get(id).route);
    assert.ok(paths.length && itemName(id)!==id,id);
    lines.push('|'+itemName(id)+'|'+id+'|'+paths.join('<br>')+'|');
  }
}
const report=new URL('../work/tickets/catalog-65.md',import.meta.url);
const markdown=lines.join('\n')+'\n';
if(process.argv.includes('--write')){
  mkdirSync(new URL('.',report),{recursive:true});
  writeFileSync(report,markdown);
}else if(!existsSync(report))console.log(markdown);
else assert.ok(readFileSync(report,'utf8')===markdown,'Обновите каталог после сверки источников');
