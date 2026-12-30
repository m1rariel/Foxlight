import { hybrids } from './seeds.js';
import { regalia } from './regalia.js';
import { regaliaParts, regaliaRows } from './regalia-table.js';
import { treasureGear, treasureParts, treasureRows } from './treasure-table.js';
import { anglerGear, anglerRows } from './angler-table.js';
import { huntGear } from './hunt-gear.js';
import { huntMaterials } from './hunt-loot.js';
import { series } from './series.js';
import { fishingRod } from './fishing-items.js';
import { mimicItems } from './gear.js';
// Canonical names double as station requirements in the recipe book.
export const stationNames = Object.freeze({
  workbench:'верстак', furnace:'печь', anvil:'наковальня', sawmill:'лесопилка', loom:'ткацкий станок',
  alchemy:'алхимический стол', kitchen:'кухня', jeweler:'ювелирный стол', enchanting:'стол зачарования', forge:'древняя кузница',
});
export const isStationKit = item => item !== 'workbench' && Object.hasOwn(stationNames,item);
const metals = [
  ['copper','Медь','Медная руда'], ['tin','Олово','Оловянная руда'], ['iron','Железо','Железная руда'],
  ['silver','Серебро','Серебряная руда'], ['gold','Золото','Золотая руда'],
  ['cobalt','Кобальт','Кобальтовая руда'], ['titanium','Титан','Титановая руда'],
];
export const workshopNames = {
  hoe:'Мотыга',
  starShard:'Звёздный осколок',
  clarityPotion:'Зелье ясности', staminaPotion:'Зелье бодрости', defensePotion:'Зелье защиты', windPotion:'Зелье ветра',
  bakedApple:'Печёное яблоко', stew:'Грибное рагу', berryPie:'Ягодный пирог', mintSalad:'Мятный салат',
  wall:'Стена', chair:'Стул', wardrobe:'Шкаф', frame:'Рама', carpet:'Ковёр', curtains:'Шторы',
  lamp:'Лампа', gate:'Калитка', bench:'Скамья', lantern:'Уличный фонарь', flowerBox:'Цветочный ящик', vane:'Флюгер',
  mushroom:'Гриб', ribbon:'Лента', beaconLens:'Линза-маяк', mintSeeds:'Семена мяты', mint:'Мята', bronze:'Бронза', heartRing:'Кольцо сердца', trailRing:'Кольцо тропы',
  torch:'Факел', bow:'Лук', arrow:'Стрела', poisonArrow:'Отравленная стрела',
  bucket:'Ведро', waterBucket:'Вода', lavaBucket:'Лава', poisonBucket:'Ядовитая жижа', honeyBucket:'Мёд', dewBucket:'Звёздная роса',
  pump:'Насос', pipe:'Труба', tank:'Резервуар',
  obsidian:'Обсидиан', amberBlock:'Янтарный блок', astralGlass:'Астральное стекло', healingResin:'Лечебная смола',
  gravel:'Гравий', ice:'Лёд', snow:'Снег',
  bed:'Кровать', teleporter:'Телепорт',
  table:'Стол', shelf:'Полка', sign:'Табличка', paint:'Краска', rack:'Стойка', mannequin:'Манекен',
  window:'Окно', door:'Дверь', ladder:'Лестница', slope:'Скос', platform:'Платформа', roof:'Крыша',
  fiber:'Волокно', berry:'Ягода', sand:'Песок', crystal:'Кристалл', coal:'Уголь', glass:'Стекло', vial:'Флакон',
  floor:'Пол', cloth:'Ткань', brick:'Кирпич', thread:'Нить', healingPotion:'Зелье исцеления', soup:'Овощной суп', lens:'Линза',
  steel:'Сталь', deepAlloy:'Глубинный сплав', enchantBlank:'Заготовка для чар', catCharm:'Кошачий оберег',
};
export const workshopCategories = {
  hoe:'weapons',
  clarityPotion:'alchemy', staminaPotion:'alchemy', defensePotion:'alchemy', windPotion:'alchemy',
  bakedApple:'produce', stew:'produce', berryPie:'produce', mintSalad:'produce',
  wall:'building', gate:'building', chair:'fixtures', wardrobe:'fixtures', frame:'fixtures', carpet:'fixtures',
  curtains:'fixtures', lamp:'fixtures', bench:'fixtures', lantern:'fixtures', flowerBox:'fixtures', vane:'fixtures',
  mushroom:'produce', ribbon:'weapons', beaconLens:'weapons', mintSeeds:'produce', mint:'produce', bronze:'ores', heartRing:'weapons', trailRing:'weapons',
  torch:'fixtures', bow:'weapons', arrow:'weapons', poisonArrow:'weapons',
  bucket:'fixtures', pump:'fixtures', pipe:'fixtures', tank:'fixtures',
  waterBucket:'fixtures', lavaBucket:'fixtures', poisonBucket:'fixtures', honeyBucket:'fixtures', dewBucket:'fixtures',
  obsidian:'building', amberBlock:'building', astralGlass:'building', healingResin:'building',
  gravel:'building', ice:'building', snow:'building',
  bed:'fixtures', teleporter:'fixtures',
  table:'fixtures', shelf:'fixtures', sign:'fixtures', paint:'building', rack:'fixtures', mannequin:'fixtures',
  window:'building', door:'building', ladder:'building', slope:'building', platform:'building', roof:'building',
  fiber:'produce', berry:'produce', sand:'building', crystal:'ores',
  brick:'building', thread:'building',
  coal:'ores', glass:'building', vial:'alchemy', floor:'building', cloth:'building', healingPotion:'alchemy',
  soup:'produce', lens:'building', steel:'ores', deepAlloy:'ores', enchantBlank:'alchemy', catCharm:'alchemy'};
for (const {id,seed,name,seedName} of hybrids) {
  workshopNames[id]=name;
  workshopNames[seed]=seedName;
  workshopCategories[id]=workshopCategories[seed]='produce';
}
for (const {item,name} of Object.values(series)) {
  workshopNames[item]=name;
  workshopCategories[item]='weapons';
}
for (const [id,item] of Object.entries({...mimicItems,...huntGear,...regalia,...treasureGear,...anglerGear})) {
  workshopNames[id]=item.name;
  workshopCategories[id]='weapons';
}
for (const [id,name] of Object.entries({...huntMaterials,...regaliaParts,...treasureParts})) {
  workshopNames[id]=name;
  workshopCategories[id]='produce';
}
for (const r of anglerRows) {
  workshopNames[r.fish]=r.species;
  workshopNames[r.part]=r.material;
  workshopNames[r.dish]=r.food.name;
  for(const key of [r.fish,r.part,r.dish])workshopCategories[key]='produce';
}
for (const [id,label] of Object.entries(stationNames)) {
  workshopNames[id] = label[0].toUpperCase()+label.slice(1);
  workshopCategories[id] = 'fixtures';
}
for (const [id,label,ore] of metals) {
  workshopNames[id] = label;
  workshopNames[id+'Ore'] = ore;
  workshopCategories[id] = workshopCategories[id+'Ore'] = 'ores';
}

const recipe = (id, station, item, count, costs) => ({
  id, station:stationNames[station], inputs:Object.entries(costs).map(([item,count])=>({item,count})), output:{item,count},
});
export const workshopRecipes = [
  recipe('R005','workbench','sawmill',1,{wood:6,iron:2}),
  recipe('R006','workbench','loom',1,{wood:4,fiber:4}),
  recipe('R007','workbench','kitchen',1,{stone:4,tin:2,wood:2}),
  recipe('R008','workbench','alchemy',1,{plank:4,glass:2,copper:1}),
  recipe('R009','workbench','jeweler',1,{plank:4,iron:2,silver:1}),
  recipe('R010','workbench','enchanting',1,{plank:4,gold:2,crystal:2}),
  recipe('R011','workbench','forge',1,{stone:8,titanium:4,cobalt:2}),
  ...metals.map(([item],i)=>recipe('R0'+(12+i),'furnace',item,1,{[item+'Ore']:2,wood:1})),
  recipe('R019','furnace','bronze',3,{copper:2,tin:1,wood:1}),
  recipe('R020','furnace','steel',2,{iron:2,coal:1}),
  recipe('R021','forge','deepAlloy',2,{titanium:1,cobalt:1,coal:1}),
  recipe('R029','furnace','coal',2,{wood:2}),
  recipe('R031','loom','cloth',1,{fiber:3}),
  recipe('R032','furnace','glass',2,{sand:2,wood:1}),
  recipe('R033','furnace','vial',2,{glass:1,wood:1}),
  recipe('R034','furnace','brick',3,{stone:3,wood:1}),
  recipe('R036','workbench','thread',3,{fiber:2}),
  recipe('R037','jeweler','lens',1,{glass:2,silver:1}),
  recipe('R038','workbench','paint',3,{berry:2,coal:1}),
  recipe('R109','jeweler','heartRing',1,{silver:1,copper:2}),
  recipe('R111','jeweler','trailRing',1,{silver:1,bronze:1}),
  recipe('R120','jeweler','beaconLens',1,{cloth:1,lens:1}),
  recipe('R123','jeweler','ribbon',1,{cloth:1,cobalt:1}),
  recipe('R124','alchemy','healingPotion',1,{vial:1,berry:2}),
  recipe('R125','alchemy','clarityPotion',1,{vial:1,mint:2}),
  recipe('R126','alchemy','staminaPotion',1,{vial:1,apple:1,mint:1}),
  recipe('R127','alchemy','defensePotion',1,{vial:1,mushroom:1,crystal:1}),
  recipe('R128','alchemy','windPotion',1,{vial:1,berry:1,mint:1}),
  recipe('R129','kitchen','soup',1,{crop:2}),
  recipe('R130','kitchen','bakedApple',1,{apple:1,berry:1}),
  recipe('R131','kitchen','stew',1,{mushroom:2,crop:1}),
  recipe('R132','kitchen','berryPie',1,{berry:2,crop:1}),
  recipe('R133','kitchen','mintSalad',1,{mint:1,apple:1,crop:1}),
  recipe('R134','sawmill','floor',4,{plank:2}),
  recipe('R135','sawmill','wall',4,{plank:2}),
  recipe('R136','sawmill','window',1,{plank:2,glass:2}),
  recipe('R137','sawmill','door',1,{plank:4,nail:2}),
  recipe('R138','sawmill','ladder',3,{plank:3,nail:2}),
  recipe('R139','sawmill','slope',2,{plank:2}),
  recipe('R140','sawmill','bed',1,{plank:5,cloth:3}),
  recipe('R141','sawmill','table',1,{plank:4,nail:2}),
  recipe('R142','sawmill','chair',1,{plank:2,nail:1}),
  recipe('R143','sawmill','wardrobe',1,{plank:6,nail:4}),
  recipe('R144','sawmill','shelf',1,{plank:2,nail:2}),
  recipe('R145','sawmill','frame',1,{plank:2,gold:1}),
  recipe('R146','loom','carpet',1,{cloth:3,paint:1}),
  recipe('R147','loom','curtains',1,{cloth:2,thread:2}),
  recipe('R148','sawmill','lamp',1,{copper:1,glass:1,coal:1}),
  recipe('R149',null,'torch',1,{wood:1}),
  recipe('R151','workbench','gate',1,{plank:3,iron:1}),
  recipe('R152','workbench','roof',4,{brick:2}),
  recipe('R154','workbench','sign',1,{plank:2,coal:1}),
  recipe('R155','workbench','bench',1,{plank:4,nail:2}),
  recipe('R156','workbench','lantern',1,{iron:2,lamp:1}),
  recipe('R158','workbench','flowerBox',1,{plank:3,fiber:2}),
  recipe('R159','workbench','vane',1,{tin:2,copper:1}),
  recipe('R160','enchanting','enchantBlank',1,{crystal:2,lens:1}),
  recipe('R161','sawmill','rack',1,{plank:4,nail:2}),
  recipe('R162','sawmill','mannequin',1,{plank:4,nail:2}),
  recipe('R163','enchanting','teleporter',1,{enchantBlank:1,crystal:2}),
  recipe('R164','anvil','bucket',1,{iron:2}),
  recipe('R165','anvil','pipe',4,{iron:1}),
  recipe('R166','anvil','pump',1,{iron:3,nail:2}),
  recipe('R167','anvil','tank',1,{iron:2,glass:2}),
  recipe('R168','workbench','bow',1,{plank:4,fiber:2}),
  recipe('R169','workbench','arrow',10,{plank:1}),
  {...recipe('R170','workbench','poisonArrow',5,{arrow:5,poisonBucket:1}), returns:[{item:'bucket',count:1}]},
  recipe('R171','sawmill','platform',4,{plank:2,nail:1}),
  {...recipe('R172','forge','steel',2,{iron:2,lavaBucket:1}),
    title:'Огненная закалка',returns:[{item:'bucket',count:1}]},
  {...recipe('R173','alchemy','healingPotion',1,{vial:1,mint:1,poisonBucket:1}),
    title:'Лечебная вытяжка',returns:[{item:'bucket',count:1}]},
  recipe('R174','workbench',fishingRod,1,{plank:2,fiber:2}),
  // The first ingredient unlocks the recipe. No rare wearable is consumed.
  recipe('R175','workbench','hunt-valley',1,{boarTusk:1,slimeGel:3,wildFur:2}),
  recipe('R176','jeweler','hunt-jungle',1,{marshPearl:1,wingDown:2,shellChip:3}),
  recipe('R177','jeweler','hunt-mushroom',1,{spiralShell:1,spiritDust:3,mushroom:2}),
  recipe('R178','workbench','hunt-desert',1,{sunScute:1,shellChip:4,wildFur:2}),
  recipe('R179','anvil','hunt-frost',1,{frostCore:1,wildFur:4,ice:2}),
  recipe('R180','jeweler','hunt-crystal',1,{geodeHeart:1,spiritDust:4,crystal:2}),
  recipe('R181','anvil','hunt-depths',1,{emberSeal:1,shellChip:4,coal:3}),
  recipe('R182','jeweler','hunt-sky',1,{skySpring:1,wingDown:4,spiritDust:3}),
  {...recipe('R183',null,'torch',4,{slimeGel:1,wood:1}),title:'Факелы со слизью'},
  {...recipe('R184','workbench','arrow',25,{wingDown:1,plank:1}),title:'Оперённые стрелы'},
  {...recipe('R185','loom','thread',4,{wildFur:2}),title:'Меховая пряжа'},
  ...regaliaRows.map(r=>recipe(r.recipe,r.station,r.extra,1,{[r.part]:1,...r.costs})),
  ...treasureRows.map(r=>recipe(r.recipe,r.station,r.item,1,{[r.part]:1,...r.costs})),
  ...anglerRows.map(r=>recipe(r.recipe,r.station,r.item,1,r.costs)),
  ...anglerRows.map(r=>recipe(r.food.recipe,'kitchen',r.dish,1,r.food.costs)),
  recipe('R243','workbench','hoe',1,{stone:2,wood:1}),
  // First ingredient discovery applies to the harvested flower, not its seed.
  ...hybrids.map(({id,recipe:code,potion,title})=>({
    ...recipe(code,'alchemy',potion,1,{[id]:1,vial:1}), title,
  })),
  ...Object.values(series).map(({id,station,item,costs})=>recipe(id,station,item,1,costs)),
];
