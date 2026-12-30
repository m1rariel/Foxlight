import { jewelEffect } from './hunt-gear.js';

// Each field jewel fits next to every dungeon jewel of its region.
// Several dungeons can complete the same pair, but its bonus applies once.
export const treasurePairs={
  valley:{walk:4}, jungle:{mud:100}, mushroom:{mana:3}, desert:{magnet:36},
  frost:{hp:8}, crystal:{mining:15}, depths:{ward:3}, sky:{attack:6},
};
const ring=['ring1','ring2'], amulet=['amulet'], pin=['accessory1','accessory2','accessory3'];
const supply=(item,min,max,percent=100)=>({item,min,max,percent});
function chest(n,id,zone,title,coins,percent,name,slots,bonuses,material,station,costs,...supplies){
  const item='find-'+id, part='shard-'+id;
  return {id,zone,title,field:id===zone,coins,percent,item,part,material,recipe:'R'+n,station,costs,supplies,
    gear:{name,slots,bonuses,effect:jewelEffect(bonuses)}};
}

// Permanent recipe numbers double as independent roll keys. Contents are
// rolled once for the world. The component replaces only the finished jewel.
export const treasureRows=[
  chest(202,'valley','valley','Луговой сундук',3,10,'Шпилька росы',pin,{woodcut:20,stamina:1},
    'Капля росы','workbench',{fiber:3,wood:4},
    supply('torch',4,8),supply('arrow',6,12,55),supply('bakedApple',1,2,18)),
  chest(203,'jungle','jungle','Ларец в лианах',4,12,'Змеиный узел',ring,{venom:1,walk:3},
    'Виток чешуи','workbench',{copper:2,fiber:4},
    supply('fiber',5,9),supply('poisonArrow',4,8,50),supply('mintSalad',1,1,16)),
  chest(204,'mushroom','mushroom','Споровый ларец',5,13,'Лунный гриб',amulet,{fatigue:100,mana:2},
    'Лунная шляпка','workbench',{mushroom:3,thread:2},
    supply('mushroom',3,6),supply('vial',1,3,52),supply('clarityPotion',1,1,18)),
  chest(205,'desert','desert','Зарытый кофр',6,14,'Игла бархана',pin,{blind:100,stamina:2},
    'Песчаное остриё','jeweler',{gold:1,glass:2},
    supply('sand',7,14),supply('glass',2,5,45),supply('lens',1,1,15)),
  chest(206,'frost','frost','Сундук в инее',7,16,'Кольцо наледи',ring,{frost:100,hp:8},
    'Звонкая льдинка','jeweler',{silver:2,ice:4},
    supply('ice',4,8),supply('snow',6,12,56),supply('defensePotion',1,2,18)),
  chest(207,'crystal','crystal','Гранёный ларец',8,18,'Кварцевое ухо',amulet,{magnet:48,mana:3},
    'Кварцевая друза','jeweler',{crystal:3,cobalt:1},
    supply('crystal',2,4),supply('vial',2,5,48),supply('enchantBlank',1,1,12)),
  chest(208,'depths','depths','Обугленный сейф',9,20,'Искра в базальте',amulet,{ward:3,lastStand:12},
    'Тлеющий базальт','jeweler',{obsidian:2,titanium:1},
    supply('coal',5,9),supply('staminaPotion',1,2,50),supply('obsidian',1,2,18)),
  chest(209,'sky','sky','Облачный кофр',10,22,'Брошь стрижа',pin,{stamina:4,unhurt:9},
    'Перо стрижа','jeweler',{wingDown:4,crystal:3},
    supply('arrow',13,24),supply('windPotion',1,2,58),supply('astralGlass',1,2,20)),

  chest(210,'green','desert','Каменная пещера',10,18,'Кольцо искателя',ring,{magnet:40,stamina:2},
    'Бородка ключа','workbench',{copper:2,coal:2},
    supply('torch',6,10),supply('copperOre',2,5,52),supply('healingPotion',1,1,20)),
  chest(211,'blue','valley','Испытание',12,22,'Узел лабиринта',amulet,{mana:3,drained:9},
    'Плита лабиринта','workbench',{bronze:2,thread:2},
    supply('arrow',10,18),supply('clarityPotion',1,1,55),supply('berryPie',1,2,20)),
  chest(212,'purple','mushroom','Элитное подземелье',22,30,'Печать вызова',ring,{hp:10,attack:7},
    'Рог печати','jeweler',{silver:3,spiritDust:4},
    supply('poisonArrow',10,16),supply('defensePotion',1,2,60),supply('stew',1,2,25)),
  chest(213,'gold','desert','Сокровищница',32,36,'Златая пчела',pin,{hp:12,magnet:54},
    'Золотое крыло','jeweler',{gold:3,lens:1},
    supply('crystal',5,9),supply('amberBlock',2,4,75),supply('enchantBlank',1,2,28)),
  chest(214,'black','sky','Секретная аномалия',40,42,'Чёрное солнце',amulet,{mana:5,rush:15},
    'Осколок диска','jeweler',{deepAlloy:2,spiritDust:5},
    supply('crystal',5,9),supply('clarityPotion',2,3,70),supply('astralGlass',2,4,32)),

  chest(215,'126','crystal','Заброшенная шахта',12,21,'Шахтёрский свет',pin,{mining:25,magnet:30},
    'Стекло шахтёра','workbench',{iron:2,torch:4},
    supply('coal',5,10),supply('copperOre',4,8,65),supply('crystal',2,4,20)),
  chest(216,'127','crystal','Подземная деревня',12,21,'Домашний очаг',pin,{hp:12,woodcut:25},
    'Домовой уголёк','workbench',{plank:5,cloth:2},
    supply('plank',6,12),supply('nail',4,8,65),supply('soup',1,2,22)),
  chest(217,'128','desert','Древняя библиотека',14,23,'Строка луны',ring,{mana:4,unhurt:7},
    'Уголок книги','jeweler',{silver:2,thread:3},
    supply('vial',2,4),supply('clarityPotion',1,2,55),supply('lens',1,2,18)),
  chest(218,'129','desert','Гробница',15,24,'Око фараона',amulet,{ward:3,blind:100},
    'Зрачок статуи','jeweler',{gold:2,glass:3},
    supply('brick',5,9),supply('torch',7,12,62),supply('defensePotion',1,2,21)),
  chest(219,'130','jungle','Затопленный храм',13,22,'Жабры прилива',pin,{air:40,stamina:3},
    'Жаберная пластина','workbench',{shellChip:3,fiber:4},
    supply('fiber',6,10),supply('staminaPotion',1,2,54),supply('healingResin',1,2,18)),
  chest(220,'131','mushroom','Грибная колония',14,23,'Фонарик спор',pin,{venom:1,mana:4},
    'Споровый колпачок','workbench',{mushroom:4,glass:2},
    supply('mushroom',5,9),supply('stew',1,2,55),supply('healingPotion',1,2,22)),
  chest(221,'132','frost','Ледяная крепость',16,26,'Крепостной зубец',ring,{ward:4,stamina:3},
    'Ледяной зубец','jeweler',{steel:2,ice:4},
    supply('glass',4,8),supply('ice',7,12,62),supply('defensePotion',1,2,24)),
  chest(222,'133','valley','Логово зверя',10,19,'Коготь стаи',amulet,{attack:5,wounded:9},
    'Коготь вожака','workbench',{wildFur:4,thread:2},
    supply('arrow',8,16),supply('bakedApple',1,2,60),supply('staminaPotion',1,1,18)),
  chest(223,'134','frost','Разрушенная обсерватория',17,27,'Астролябия',pin,{mana:4,magnet:44},
    'Дуга астролябии','jeweler',{lens:2,silver:2},
    supply('glass',3,6),supply('lens',1,2,58),supply('enchantBlank',1,1,24)),
  chest(224,'135','sky','Небесный город',20,31,'Перстень ветра',ring,{stamina:4,walk:6},
    'Облачный завиток','jeweler',{cobalt:2,wingDown:4},
    supply('windPotion',1,2),supply('arrow',15,25,66),supply('astralGlass',2,3,25)),
  chest(225,'136','depths','Подземная кузница',18,28,'Щипцы кузнеца',pin,{mining:20,ward:3},
    'Губка клещей','jeweler',{steel:2,coal:5},
    supply('coal',6,10),supply('nail',6,12,70),supply('obsidian',2,4,26)),
  chest(226,'137','depths','Сердце вулкана',22,32,'Сердце кальдеры',ring,{hp:14,lastStand:14},
    'Сгусток магмы','jeweler',{titanium:2,obsidian:3},
    supply('obsidian',2,4),supply('healingResin',2,4,62),supply('enchantBlank',1,2,27)),
];
export const treasureById=Object.fromEntries(treasureRows.map(r=>[r.id,r]));
export const treasureGear=Object.fromEntries(treasureRows.map(r=>[r.item,r.gear]));
export const treasureParts=Object.fromEntries(treasureRows.map(r=>[r.part,r.material]));
export const treasureItems=Object.fromEntries(treasureRows.flatMap(r=>[[r.item,r],[r.part,r]]));

export function activeTreasurePairs(gear) {
  const items=Object.values(gear);
  const pairs=new Set();
  for(const item of items) {
    const r=treasureItems[item];
    if(r && item===r.item && !r.field && items.includes('find-'+r.zone))pairs.add(r.zone);
  }
  return pairs;
}
