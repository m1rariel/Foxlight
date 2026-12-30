import { biomeCreatures } from './biome-creatures.js';
import { hash } from './strata.js';

export const huntMaterials = {
  slimeGel:'Слизь', wildFur:'Дикий мех', wingDown:'Мягкий пух', shellChip:'Осколок панциря', spiritDust:'Духовная пыль',
  boarTusk:'Загнутый клык', marshPearl:'Болотная жемчужина', spiralShell:'Спираль улитки',
  sunScute:'Солнечное надкрылье', frostCore:'Ядро голема', geodeHeart:'Зародыш жеода',
  emberSeal:'Печать углей', skySpring:'Небесная пружина',
};

export const mobNames = {
  slime:'Искристый слизень', hedgehog:'Ежевичный ёж', wasp:'Жёлудевая оса', boar:'Корнерыл',
  magpie:'Сорока-серпохвост', stump:'Пень-бродяга', frog:'Жаба-пузырница', leech:'Круглорот',
  heron:'Цапля-камышница', crab:'Омутный отшельник', dragonfly:'Стрекоза-фонарщица', doll:'Торфяная кукла',
  amanita:'Мухомор-прыгун', snail:'Трутовая улитка', jelly:'Медуза-зонтик', mantis:'Лисичковый богомол',
  mole:'Сморчковый крот', puffball:'Звёздный дождевик', mimic:'Мимик руин', scorpion:'Скорпион-обелиск',
  cobra:'Солнечная кобра', vulture:'Гриф в маске', scarab:'Скарабей-каменщик', hound:'Гончая из черепков',
  ibex:'Ледорог', owl:'Сова-клинок', golem:'Сланцевый голем', leopard:'Двухвостый барс',
  bat:'Хрустальный ушан', centipede:'Панцирная сколопендра',
  ...Object.fromEntries(Object.values(biomeCreatures).flat()),
};

// Each column rolls separately. The rarest item gets the first free cell.
// The second material can be a species-specific crafting part.
function row(material, percent, rare, extra, chance) {
  return {material,percent,rare,extra,chance};
}
const rows = {
  slime:row('slimeGel',80,2),
  hedgehog:row('wildFur',38,2,'berry',15),
  wasp:row('shellChip',34,2,'wingDown',12),
  boar:row('wildFur',90,5,'boarTusk',35),
  magpie:row('wingDown',45,2,'fiber',20),
  stump:row('spiritDust',48,3,'wood',24),

  frog:row('spiritDust',42,2,'fiber',20),
  leech:row('spiritDust',34,2,'shellChip',12),
  heron:row('wingDown',52,3,'fiber',18),
  crab:row('shellChip',90,5,'marshPearl',32),
  dragonfly:row('wingDown',38,2,'spiritDust',15),
  doll:row('spiritDust',55,3,'fiber',28),

  amanita:row('spiritDust',40,2,'mushroom',25),
  snail:row('shellChip',92,5,'spiralShell',32),
  jelly:row('spiritDust',50,3,'mushroom',18),
  mantis:row('shellChip',55,3,'wingDown',18),
  mole:row('wildFur',50,3,'mushroom',25),
  puffball:row('spiritDust',48,3,'wingDown',25),

  scorpion:row('shellChip',56,3,'sand',25),
  cobra:row('shellChip',45,3,'spiritDust',20),
  vulture:row('wingDown',55,3,'wildFur',18),
  scarab:row('shellChip',94,6,'sunScute',35),
  hound:row('wildFur',52,3,'shellChip',24),

  ibex:row('wildFur',95,6,'ice',45),
  owl:row('wingDown',60,3,'snow',30),
  golem:row('shellChip',95,6,'frostCore',38),
  leopard:row('wildFur',65,4,'snow',28),
  bat:row('wingDown',45,3,'spiritDust',20),
  centipede:row('shellChip',62,4,'ice',30),

  'crystal-crab':row('shellChip',95,6,'crystal',42),
  'prism-moth':row('wingDown',48,3,'spiritDust',22),
  'glass-spider':row('shellChip',54,3,'fiber',28),
  'floating-eye':row('spiritDust',56,3,'crystal',18),
  'living-geode':row('shellChip',65,4,'geodeHeart',28),
  'shadow-spirit':row('spiritDust',58,3,'crystal',20),

  'ash-imp':row('spiritDust',52,3,'coal',25),
  'abyss-eye':row('spiritDust',61,4,'shellChip',24),
  'cursed-knight':row('shellChip',96,6,'coal',48),
  'weeping-soul':row('spiritDust',60,4,'crystal',25),
  'hell-hound':row('wildFur',68,4,'coal',32),
  'ember-keeper':row('spiritDust',96,6,'emberSeal',38),

  'winged-guard':row('wingDown',65,4,'shellChip',32),
  'storm-spirit':row('spiritDust',58,4,'wingDown',22),
  'cloud-drake':row('wingDown',55,3,'shellChip',25),
  'sky-automaton':row('shellChip',96,6,'skySpring',38),
  'star-deer':row('wildFur',68,4,'spiritDust',32),
  'moon-phantom':row('spiritDust',63,4,'wingDown',24),
};

export function huntTable(id,heavy,modifiers=0) {
  if (!Object.hasOwn(rows,id)) return [];
  const {material,percent,rare,extra,chance}=rows[id];
  return [
    {item:'trophy-'+id,percent:rare*(1+modifiers/2),max:1},
    ...(extra?[{item:extra,percent:chance,max:1}]:[]),
    {item:material,percent,max:heavy?3:1},
  ];
}

// The coin has advanced the saved combat stream once. Mix separate salts
// into its new state so loot never shifts the next combat roll or Mimic.
export function huntDrop(seed,id,heavy,modifiers) {
  const loot=[];
  for (const [i,{item,percent,max}] of huntTable(id,heavy,modifiers).entries()) {
    if (hash(seed,568,i)/2**32 >= percent/100) continue;
    const count=max===1 ? 1 : 1+Math.floor(hash(seed,569,i)/2**32*max);
    loot.push({item,count});
  }
  return loot.length ? {source:id,loot} : {};
}

export function validHuntDrop(drop,stats) {
  const {source,loot}=drop;
  if (source===undefined && loot===undefined) return true;
  if (typeof source!=='string' || !Array.isArray(loot) || !loot.length || loot.length>3 ||
      drop.treasure!==undefined || (drop.spark && source!=='slime') ||
      (drop.coin===false)!==(drop.amount===undefined)) return false;
  const table=huntTable(source,stats[source]?.heavy);
  const seen=new Set();
  for (const stack of loot) {
    const entry=table.find(e=>e.item===stack?.item);
    if (!entry || seen.has(entry.item) || !Number.isInteger(stack.count) ||
        stack.count<1 || stack.count>entry.max) return false;
    seen.add(entry.item);
  }
  return true;
}
