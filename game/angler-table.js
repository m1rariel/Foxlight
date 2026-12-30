import { jewelEffect } from './hunt-gear.js';
import { catchModes } from './fishing-items.js';

const ring=['ring1','ring2'], amulet=['amulet'], pin=['accessory1','accessory2','accessory3'];
// Each tuple is a complete, successful catch: local species, tackle,
// component and supplies. Tackle and components share one roll, so the
// last mode guarantees progress towards the regional tackle.
function fishery(n,zone,species,material,gear,food,supply,table){
  const fish='shoal-'+zone,part='lure-'+zone,item='tackle-'+zone,dish='plate-'+zone;
  const [name,slots,trait,advantage,bonuses,station,amount,costs]=gear;
  const [title,label,meal,ingredients]=food;
  const [resource,min,max]=supply;
  const odds=Object.fromEntries(catchModes.map(({id},i)=>{
    const [local,ready,pieces,extra]=table[i];
    return [id,{local,ready,pieces,quantity:id==='legendary'?2:1,extra}];
  }));
  return {
    zone,fish,species,part,material,item,dish,station,advantage,utility:jewelEffect(bonuses),
    recipe:'R'+(227+n),costs:{[part]:amount,...costs},
    gear:{name,slots,bonuses:{...bonuses,...trait},effect:advantage+' · '+jewelEffect(bonuses)},
    food:{name:title,label,bonuses:meal,recipe:'R'+(235+n),costs:{[fish]:1,...ingredients}},
    supply:{item:resource,min,max},odds,
  };
}

export const anglerRows=[
  fishery(0,'valley','Медовый карась','Янтарный ус',
    ['Бубенец камыша',pin,{hookTime:.6},'+0,6 с на подсечку',{hp:5},'workbench',3,{fiber:3,copper:1}],
    ['Карась с яблоком','+12 HP и +1 вын.',{hp:12,stamina:1},{fish:1,apple:1}],
    ['fiber',1,3],[[32,2,24,20],[65,6,46,35],[100,15,85,55]]),
  fishery(1,'jungle','Лиановый вьюн','Витая жилка',
    ['Кольцо заводи',ring,{shoalBand:4},'Редкая · зона +8% шкалы',{air:20},'workbench',3,{fiber:4,thread:2}],
    ['Вьюн с мятой','+2 вын. и +4% ходьбы',{stamina:2,walk:4},{fish:1,mint:1}],
    ['mint',1,2],[[30,2,22,18],[62,6,44,32],[100,14,86,52]]),
  fishery(2,'mushroom','Светящийся линь','Светящийся глазок',
    ['Светляк омута',amulet,{fishSlow:25},'Редкая рыба медленнее на 25%',{mana:2},'workbench',3,{glass:2,mushroom:3}],
    ['Линь в шляпке','+3 маны и +5 HP',{mana:3,hp:5},{fish:1,mushroom:2}],
    ['mushroom',1,3],[[30,2,22,18],[62,6,44,32],[100,14,86,52]]),
  fishery(3,'desert','Стеклянный усач','Стеклянное перо',
    ['Нить миража',pin,{castCells:2},'Заброс на 2 блока дальше',{magnet:32},'jeweler',4,{glass:3,thread:2}],
    ['Усач с ягодами','+2 маны и +2 вын.',{mana:2,stamina:2},{fish:1,berry:2}],
    ['glass',1,2],[[27,2,20,16],[58,5,42,30],[100,13,87,50]]),
  fishery(4,'frost','Снежный голец','Иней плавника',
    ['Ледяная катушка',pin,{reelRate:35},'Подтягивание на 35% быстрее',{stamina:3},'jeweler',4,{ice:4,silver:2}],
    ['Копчёный голец','+2 защиты и +6 HP',{defense:2,hp:6},{rareFish:1,coal:1}],
    ['ice',2,4],[[26,1,20,16],[56,5,42,30],[100,12,88,50]]),
  fishery(5,'crystal','Опаловая рыбка','Призма чешуи',
    ['Перстень призмы',ring,{trackRate:25},'Редкая · темп +25%',{mining:12},'jeweler',4,{crystal:3,lens:1}],
    ['Опаловая уха','+4 маны и +1 защиты',{mana:4,defense:1},{rareFish:1,mint:1}],
    ['crystal',1,2],[[25,1,19,15],[55,4,40,28],[100,11,89,48]]),
  fishery(6,'depths','Угольный сом','Ус из базальта',
    ['Якорь лавника',amulet,{lineBand:8},'Зона натяжения +16% шкалы',{ward:3},'jeweler',5,{obsidian:2,steel:1}],
    ['Сом на углях','+18 HP и +2 защиты',{hp:18,defense:2},{legendaryFish:1,coal:2}],
    ['coal',2,4],[[23,1,18,14],[52,4,38,27],[100,10,90,45]]),
  fishery(7,'sky','Облачный скат','Небесный луч',
    ['Перо ветра',pin,{biteTime:.5},'До поклёвки на 0,5 с меньше',{walk:5},'jeweler',5,{wingDown:3,crystal:2}],
    ['Скат в кляре','+8% ходьбы и +3 вын.',{walk:8,stamina:3},{legendaryFish:1,crop:2}],
    ['arrow',5,9],[[22,1,18,14],[50,4,38,26],[100,10,90,45]]),
];

export const anglerByZone=Object.fromEntries(anglerRows.map(r=>[r.zone,r]));
export const anglerGear=Object.fromEntries(anglerRows.map(r=>[r.item,r.gear]));
export const anglerItems=Object.fromEntries(anglerRows.flatMap(r=>
  [r.fish,r.part,r.item,r.dish].map(key=>[key,r])));
