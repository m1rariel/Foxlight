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
  fiber:'Волокно', berry:'Ягода', sand:'Песок', crystal:'Кристалл', coal:'Уголь', glass:'Стекло', vial:'Флакон',
  floor:'Пол', cloth:'Ткань', healingPotion:'Зелье исцеления', soup:'Овощной суп', lens:'Линза',
  deepAlloy:'Глубинный сплав', enchantBlank:'Заготовка для чар',
  bed:'Кровать', teleporter:'Телепорт',
  gravel:'Гравий', ice:'Лёд', snow:'Снег',
  bucket:'Ведро', waterBucket:'Вода', lavaBucket:'Лава', poisonBucket:'Ядовитая жижа', honeyBucket:'Мёд', dewBucket:'Звёздная роса',
  pump:'Насос', pipe:'Труба', tank:'Резервуар',
  obsidian:'Обсидиан', amberBlock:'Янтарный блок', astralGlass:'Астральное стекло', healingResin:'Лечебная смола',
};
export const workshopCategories = {fiber:'produce', berry:'produce', sand:'building', crystal:'ores',
  coal:'ores', glass:'building', vial:'alchemy', floor:'building', cloth:'building', healingPotion:'alchemy',
  soup:'produce', lens:'building', deepAlloy:'ores', enchantBlank:'alchemy', bed:'fixtures', teleporter:'fixtures',
  gravel:'building', ice:'building', snow:'building',
  obsidian:'building', amberBlock:'building', astralGlass:'building', healingResin:'building',
  bucket:'fixtures', pump:'fixtures', pipe:'fixtures', tank:'fixtures',
  waterBucket:'fixtures', lavaBucket:'fixtures', poisonBucket:'fixtures', honeyBucket:'fixtures', dewBucket:'fixtures'};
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
  recipe('R021','forge','deepAlloy',2,{titanium:1,cobalt:1,coal:1}),
  recipe('R029','furnace','coal',2,{wood:2}),
  recipe('R031','loom','cloth',1,{fiber:3}),
  recipe('R032','furnace','glass',2,{sand:2,wood:1}),
  recipe('R033','furnace','vial',2,{glass:1,wood:1}),
  recipe('R037','jeweler','lens',1,{glass:2,silver:1}),
  recipe('R124','alchemy','healingPotion',1,{vial:1,berry:2}),
  recipe('R129','kitchen','soup',1,{crop:2}),
  recipe('R140','sawmill','bed',1,{plank:5,cloth:3}),
  recipe('R134','sawmill','floor',4,{plank:2}),
  recipe('R160','enchanting','enchantBlank',1,{crystal:2,lens:1}),
  recipe('R163','enchanting','teleporter',1,{enchantBlank:1,crystal:2}),
  recipe('R164','anvil','bucket',1,{iron:2}),
  recipe('R165','anvil','pipe',4,{iron:1}),
  recipe('R166','anvil','pump',1,{iron:3,nail:2}),
  recipe('R167','anvil','tank',1,{iron:2,glass:2}),
];
