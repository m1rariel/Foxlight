// Build the offline encyclopedia from the same tables and drawing routines as the game.
import {readFileSync,writeFileSync} from 'node:fs';
import {build} from 'esbuild';
import assert from 'node:assert/strict';
import {encodePNG} from '../pixelfx/tools/lib/png.mjs';
import {Screen} from '../game/art.js';
import {drawCreature} from '../game/creature-art.js';
import {miniPortrait} from '../game/mini-portrait.js';
import {drawBoss} from '../game/boss-portrait.js';
import {drawPortrait} from '../game/hero.js';
import {drawGreenPortal} from '../game/portal-art.js';
import {packItem} from '../game/item-art.js';
import {rates} from '../game/encounter-rates.js';
import {names} from '../game/biomes.js';
import {mobStats} from '../game/mob-ai.js';
import {health} from '../game/encounters.js';
import {miniHP} from '../game/combat-scale.js';
import {gearSlots,gearItems,mimicItems} from '../game/gear.js';
import {coinRange} from '../game/mimic-loot.js';
import {huntTable,mobNames} from '../game/hunt-loot.js';
import {jewelEffect} from '../game/hunt-gear.js';
import {treasureRows,treasurePairs} from '../game/treasure-table.js';
import {drawTreasure} from '../game/treasure-art.js';
import {anglerRows} from '../game/angler-table.js';
import {catchModes,catchItems} from '../game/fishing-items.js';
import {consumable,descriptionOfEffect} from '../game/consumables.js';
import {itemName,materials} from '../game/inventory.js';
import {stationNames} from '../game/workshop.js';
import {regaliaRows,miniNames} from '../game/regalia-table.js';
import {pairEffects} from '../game/regalia.js';
import {bossNames,title} from '../game/gates.js';
import {RECIPES} from '../game/craft.js';
import {recipeHint} from '../game/recipe-discovery.js';
import {characters} from '../game/characters.js';
import {paths} from '../game/talent-menu.js';
import {talents} from '../game/talents.js';
import {relicNames} from '../game/relics.js';
import {hybrids} from '../game/seeds.js';
import {sources,stations} from './sources.mjs';
import {routes} from './routes.mjs';
import {manual} from './manual.mjs';
import {village} from './village.mjs';
import {tactics} from './tactics.mjs';
import {dungeonRosters,dungeonEnemies} from '../game/dungeon-enemies.js';

function sprite(size,draw){
  const b=new Screen(size,size);
  draw(b,size/2);
  let l=size,t=size,r=0,d=0;
  b.data.forEach((v,i)=>{
    if(!v)return;
    const x=i%size,y=Math.floor(i/size);
    l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);d=Math.max(d,y);
  });
  assert(l<size,'Пустая иллюстрация');
  const box=new Screen(r-l+3,d-t+3);
  box.blit(b,1-l,1-t);
  return 'data:image/png;base64,'+encodePNG(box.w,box.h,box.data).toString('base64');
}

const pages=[...routes,...manual,...village];
const drop=(item,percent=100,qty=1,note='')=>({item,percent,qty,note});
const range=(min,max)=>min===max?min:min+'–'+max;
const colors={green:'Зелёный',blue:'Синий',purple:'Фиолетовый',gold:'Золотой',black:'Чёрный',red:'Красный'};
for(const [zone,{weights}] of Object.entries(rates)){
  for(const id of Object.keys(weights)){
    const heavy=!!mobStats[id]?.heavy, mimic=id==='mimic';
    const drops=huntTable(id,heavy).map(({item,percent,max},i)=>drop(item,percent,range(1,max),i?'':'Трофей'));
    if(id==='slime')drops.push(drop('spark'));
    if(mimic)for(const item of Object.keys(mimicItems))drops.push(drop(item,100/6,1,'Один из шести'));
    const coins=mimic?[15,30]:coinRange(zone,heavy);
    const notes=mimic?['Мимик прячется в руинах Пустыни. За победу достанется одна вещь. В Кровавую луну возможна дополнительная замена на редкий Зубастый клинок. Здесь указаны базовые шансы.']:
      ['Каждая строка проверяется отдельно. За одну победу можно получить сразу несколько предметов.',
       ...(['valley','jungle','mushroom','desert','frost'].includes(zone)?
         ['Один элитный модификатор повышает шанс трофея до '+(drops[0].percent*1.5)+'% и утраивает монеты.'+
          (zone==='frost'?' Два модификатора дают '+(drops[0].percent*2)+'% и в пять раз больше монет.':'')]:[])];
    const lairs=Object.keys(dungeonRosters).filter(k=>dungeonRosters[k].includes(id));
    const sections=[['Как сражаться',tactics[id]],['Как выпадает добыча',...notes]];
    if(lairs.length){
      const [hp,damage]=dungeonEnemies[id];
      sections.push(['В подземельях','В проходах у этого вида '+hp+' базовых HP, базовый урон — '+damage+'. Добыча остаётся той же, но монет нет. Итоговый состав прохода зависит от его планировки.']);
    }
    pages.push({id:'mob-'+id,title:mobNames[id],zone,category:'Противники',drops,
      lead:[mimic?'Особый':heavy?'Тяжёлый':'Обычный',health(id)+' базовых HP','Монеты · '+range(...coins)].join(' · '),
      icon:sprite(128,(b,x)=>drawCreature(b,id,'idle',0,x,90)),sections,
      related:['guard','elite',...lairs.map(k=>'chest-'+k)]});
  }
}
for(const {source,zone,mini,guaranteed,extra,part,percent} of regaliaRows){
  const name=mini?miniNames[zone]:bossNames[zone];
  pages.push({id:source,title:name,zone,category:mini?'Мини-боссы':'Боссы',
    icon:sprite(512,(b,x)=>mini?b.blit(miniPortrait({biome:zone,phase:'idle',time:0,x:0,hitAt:-1},0),240,240):drawBoss(b,zone,x,320,.35,1)),
    lead:mini?miniHP(zone)+' базовых HP · 10 монет · Победа открывает красный портал биома.':'30 монет · Красный портал открывается после победы над мини-боссом этого биома.',
    drops:[drop(guaranteed),drop(extra,percent,1,'Готовая вещь'),drop(part,100-percent,1,'Вместо готовой вещи')],
    related:[mini?'mini-bosses':'bosses',mini?'boss-'+zone:'mini-'+zone,'portals'],
    sections:[['Первая победа','Награда выдаётся один раз за мир. Вторая вещь и деталь исключают друг друга. Оба исхода открывают рецепт. Загрузка не меняет результат. При полном рюкзаке освободи место и открой Esc → Добыча → Tab. Выбери противника и нажми Enter.'],
      ['Бонус пары',pairEffects[source], 'Надень броню и возьми парное оружие в основную руку.'+(mini?'':' Дополнительно победи усиленную версию босса.')]]});
}
for(const {id,field,zone,title:name,item,part,coins,percent,supplies} of treasureRows){
  pages.push({id:'chest-'+id,title:field?'Сундук · '+names[zone]:name,zone,category:'Сундуки',
    lead:(field?'На поверхности или в толще биома':colors[id]?colors[id]+' портал':'Обычное подземелье')+' · '+coins+' монет'+(id==='green'?' · Золотой ключ':''),
    icon:sprite(64,(b,x)=>drawTreasure(b,x,44,id,false)),
    drops:[...supplies.map(s=>drop(s.item,s.percent,range(s.min,s.max),'Припасы')),drop(item,percent,1,'Украшение'),drop(part,100-percent,1,'Вместо украшения')],
    sections:[['Что внутри','Можно получить украшение или деталь для его изготовления. Припасы разыгрываются отдельно. Кольцо жадности не увеличивает число монет в сундуке.'],
      ['Бонус пары',jewelEffect(treasurePairs[zone]),'Соедини украшения из сундука биома и сундука его подземелья.']],
    related:['portals',...(field?[]:colors[id]?['portal-colors']:[127,128,129,131,133].includes(Number(id))?['dungeon-trails']:['dungeon-obstacles']),
      ...(dungeonRosters[id]??[]).map(k=>'mob-'+k),...treasureRows.filter(p=>p.zone===zone&&p.field!==field).map(p=>'chest-'+p.id)]});
}
for(const {zone,fish,part,item,dish,supply,odds} of anglerRows){
  const drops=[];
  for(const {id,name,level} of catchModes){
    const o=odds[id], mode=name+' · ур. '+level;
    for(const entry of [drop(catchItems[id]),drop(fish,o.local),drop(item,o.ready,1,'Снасть'),drop(part,o.pieces,o.quantity,'Вместо снасти'),drop(supply.item,o.extra,range(supply.min,supply.max),'Припасы')])
      drops.push({...entry,mode});
  }
  pages.push({id:'fish-'+zone,title:'Рыбалка · '+names[zone],zone,category:'Рыбалка',drops,
    icon:sprite(20,(b,x)=>packItem(b,x,x,fish)),lead:'Шансы за успешный улов. Биом определяется по поплавку.'+(zone==='crystal'?' Сюда входят Песчаные пещеры.':''),
    sections:[['Местный улов','Снасть и её детали не выпадают одновременно. Может не выпасть ни то ни другое. Для местной рыбы и припасов действуют отдельные шансы.']],
    related:['fishing','item-fishingRod','item-'+dish]});
}
const recipes=RECIPES.map(({id,station,inputs,output,title,returns})=>({id,inputs,output,title,returns,previous:gearItems[output.item]?.previousTool,
  station:Object.keys(stationNames).find(k=>stationNames[k]===station),hint:recipeHint(id)??'Известен с начала игры'}));
const other={
  sword:'Стартовый меч. Нажми X для взмаха или удерживай J с выбранным мечом для серии ударов.',
  axe:'В стартовом рюкзаке. Подойди к дереву и удерживай E.',pickaxe:'В стартовом рюкзаке. Удерживай ЛКМ на доступном блоке.',seeds:'Стартовый инструмент для посадки на грядках.',
  dirt:'Сними передний блок земли киркой.',ore:'Добывается киркой из подземных блоков руды.',rareOre:'Ищи в глубоких слоях породы. Добудь киркой.',
  starShard:'Во время Звёздного дождя встань на ровную сухую землю под открытым небом. Рядом могут упасть до трёх осколков. Подойди к ним, оставив место в рюкзаке.',
  catCharm:'Победи Спороноса за Кота. Оберег возвращает одно спасение.',
  yesterdayLight:'Боевые навыки 9 и победы над двумя разными боссами.',
  dawnThread:'Боевые навыки и атлетика 10, победы над пятью разными боссами.',
  hollowStar:'Прокачай магию до уровня 5.'
};
const gardenLinks={};
for(const {id,seed,parents,growth} of hybrids){
  const pair=parents.map(parent=>itemName(parent)).join(' + ');
  other[seed]='Рядом на одной высоте сделайте мотыгой две грядки. Посадите пару «'+pair+'». Когда оба растения созреют, соберите одно по E. Второе останется на месте.';
  other[id]='Выберите «'+itemName(seed)+'» на поясе и нажмите E у пустой грядки. Базовое время роста — '+growth+' с. На самодельной грядке вместе с цветком вы получите семя для следующей посадки.';
  gardenLinks[seed]=['gardening','item-'+id,...parents.map(parent=>'item-'+parent)];
  gardenLinks[id]=['gardening','item-'+seed];
}
for(const key of ['yesterdayLight','dawnThread','hollowStar'])other[key]+=' Изучи Искру и забери награду у горящего маяка. Нужна свободная ячейка.';
for(const id of new Set([...materials,...Object.keys(gearItems),...Object.keys(other),...Object.keys(relicNames)])){
  const gear=gearItems[id], food=consumable(id),room=relicNames[id]&&Number(id.slice(5,8));
  const slot=gearSlots.find(s=>s.id===gear?.slots?.[0])?.label.replace(/ \d+$/,'');
  const origin=room?'Ищи в подземелье «'+title({room})+'».':sources[id]??other[id];
  const sections=[];
  if(origin)sections.push(['Где найти',origin]);
  if(stations[id])sections.push(['Как пользоваться',stations[id]]);
  pages.push({id:'item-'+id,title:gear?.name??itemName(id),item:id,category:stations[id]?'Станции':gear?'Снаряжение':food?'Еда и зелья':room?'Реликвии':'Предметы',
    lead:[slot,gear?.effect,food&&descriptionOfEffect(food)].filter(Boolean).join(' · '),
    icon:sprite(22,(b,x)=>packItem(b,x,x,id)),sections,related:room?['chest-'+room,'relics']:gardenLinks[id]??[]});
}
for(const {id,name,title:role,abilities} of characters)pages.push({
  id:'hero-'+id,title:name,category:'Герои',lead:role,
  icon:sprite(72,(b,x)=>drawPortrait(b,{species:id,face:1,grounded:true,vx:0,vy:0,stride:0,tool:5,action:null,charge:0,hurt:0,land:0},0,x)),
  sections:[...abilities,...paths[id].map(([a,b],i)=>['Уровень '+(i+1)*10+' · выбери один талант','А · '+a,'Б · '+b])],related:['levels','controls']});
pages.find(p=>p.id==='levels').sections.push(['Общие таланты',...Object.values(talents).map(pair=>pair.join(' · '))]);
const portals=Object.fromEntries(Object.keys(colors).map(color=>[color,sprite(112,(b,x)=>drawGreenPortal(b,x,81,0,color))]));
const connections={
  magic:['trials','professions'],levels:['professions','trials'],controls:['guard','village','coop'],events:['seasons','upgrade'],
  menu:['coop','saves','difficulty'],coop:['menu','controls'],portals:['coop'],
  'item-fangBlade':['fang','upgrade'],fang:['upgrade','item-fangBlade'], 'item-starShard':['events'],
  'item-catCharm':['hero-cat','mini-mushroom'],'mini-mushroom':['item-catCharm'],
  'item-crystal':['magic','upgrade'],'item-fishingRod':['fishing'], 'item-workbench':['workshop'],
  'item-spark':['first'],'item-enchanting':['magic','trials','upgrade'],'item-ice':['magic'],
  'item-yesterdayLight':['events','upgrade'],'item-dawnThread':['events','upgrade'],'item-hollowStar':['events','upgrade'],
  'mini-bosses':regaliaRows.filter(x=>x.mini).map(x=>x.source),bosses:regaliaRows.filter(x=>!x.mini).map(x=>x.source)
};
for(const p of village)connections[p.id]=village.filter(v=>v!==p).map(v=>v.id);
for(const p of pages){
  if(connections[p.id])p.related=[...new Set([...(p.related??[]),...connections[p.id]])];
}
// Keep the full notices readable even when the map has never been opened.
const notices=['LICENSE','NOTICE.md'].map(name=>readFileSync(new URL('../pixelfx/'+name,import.meta.url),'utf8'));
const data={pages,recipes,names,portals,notices};
assert.equal(new Set(pages.map(p=>p.id)).size,pages.length);
for(const p of pages){
  assert(p.title,p.id);
  for(const id of p.related??[])assert(pages.some(q=>q.id===id),id);
  for(const d of p.drops??[])assert(pages.some(q=>q.item===d.item),d.item);
}
for(const {inputs,output} of recipes)for(const {item} of [...inputs,output])assert(pages.some(p=>p.item===item),item);
writeFileSync(new URL('catalog.js',import.meta.url),'const encyclopedia = '+JSON.stringify(data)+';\n');
// createGame pulls in PixelFX helpers through the world module.
await build({entryPoints:['site/atlas.mjs'],bundle:true,minify:true,globalName:'FoxAtlas',outfile:'site/map.js',
  legalComments:'inline',banner:{js:'/*! PixelFX\n'+notices.join('\n')+'\n*/'}});
console.log(pages.length,'статей',recipes.length,'рецептов',pages.filter(p=>p.item).length,'предметов');
