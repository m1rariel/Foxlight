import { writeFileSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { rates } from '../game/encounter-rates.js';
import { names } from '../game/biomes.js';
import { mobStats } from '../game/mob-ai.js';
import { gearSlots, mimicItems } from '../game/gear.js';
import { coinRange } from '../game/mimic-loot.js';
import { huntTable, mobNames } from '../game/hunt-loot.js';
import { huntGear, jewelEffect } from '../game/hunt-gear.js';
import { treasureRows, treasurePairs } from '../game/treasure-table.js';
import { anglerRows } from '../game/angler-table.js';
import { catchModes, catchItems } from '../game/fishing-items.js';
import { consumable, descriptionOfEffect } from '../game/consumables.js';
import { itemName } from '../game/inventory.js';
import { workshopRecipes } from '../game/workshop.js';
import { regaliaRows, miniNames } from '../game/regalia-table.js';
import { regalia, pairEffects } from '../game/regalia.js';
import { bossNames } from '../game/gates.js';

const cost=({item,count})=>itemName(item)+' ×'+count;
const gearLabel=item=>itemName(item)+' · '+regalia[item].effect;
const lines=[
  '# Foxlight · Добыча и рецепты',
  '',
  '[Открыть справочник с поиском и портретами](https://foxlight-bg8.pages.dev/#wiki) · [Мини-боссы](#мини-боссы) · [Боссы](#боссы) · [Сундуки биомов](#сундуки-биомов) · [Сундуки подземелий](#сундуки-подземелий) · [Рецепты сундуков](#украшения-из-деталей-сундуков) · [Рыбалка](#рыбалка) · [Снасти и блюда](#снасти-и-блюда) · [Мобы](#мобы)',
  '',
  'В игре откройте **Esc → Добыча**. Стрелки влево и вправо меняют биом, вверх и вниз выбирают противника. **Tab** переключает страницы мобов и боссов, **T** открывает сундуки, **F** — рыбалку. Кольцо жадности добавляет 20% к указанным монетам за врагов. На монеты в сундуках бонус не действует.',
  '',
  '## Как собрать пару',
  '',
  '- За первую победу над каждым мини-боссом и боссом вы получаете две награды. Первая вещь гарантирована. В дополнение к ней выпадает **либо** готовая вторая вещь, **либо** уникальная деталь для её изготовления. Оба исхода открывают рецепт.',
  '- Награда выдаётся один раз за мир. Зерно мира задаёт результат. Повторный бой и загрузка его не меняют.',
  '- Вещи сразу попадают в рюкзак. Если места не хватило или победа была до обновления, освободите место и откройте **Esc → Добыча → Боссы** клавишей **Tab**. Выберите противника и нажмите **Enter**.',
  '- Для бонуса пары наденьте броню и возьмите соответствующее оружие в основную руку. Для пар боссов требуется ещё и первая победа над усиленной версией.',
];
for (const mini of [true,false]) {
  const rows=regaliaRows.filter(row=>row.mini===mini);
  assert.equal(rows.length,8);
  lines.push('',mini?'## Мини-боссы':'## Боссы','',
    mini?'Победа приносит 10 монет и открывает красный портал биома. Повторного вызова нет.':
    'За первую победу вы получите 30 монет. На том же алтаре бесплатно вызовите усиленного босса. Первая победа над ним даёт 60 монет, золотой портрет и бонус пары. За следующие победы вещей и монет нет.',
    '',mini?'| Биом | Мини-босс | Броня · 100% | Оружие | Или деталь | Бонус пары |':
    '| Биом | Босс | Оружие · 100% | Броня | Или деталь | Бонус пары |',
    '|---|---|---|---|---|---|');
  for (const {zone,source,guaranteed,extra,part,percent} of rows) {
    lines.push('| '+[names[zone],mini?miniNames[zone]:bossNames[zone],gearLabel(guaranteed),
      gearLabel(extra)+' · **'+percent+'%**',itemName(part)+' · **'+(100-percent)+'%**',pairEffects[source]].join(' | ')+' |');
  }
  lines.push('',mini?'### Оружие из деталей мини-боссов':'### Броня из деталей боссов','',
    '| Рецепт | Изделие | Станция | Материалы |','|---|---|---|---|');
  for (const row of rows) {
    const r=workshopRecipes.find(r=>r.id===row.recipe);
    assert.equal(r.output.item,row.extra);
    assert.equal(r.inputs[0].item,row.part);
    lines.push('| '+[r.id,itemName(r.output.item),r.station,r.inputs.map(cost).join(' + ')].join(' | ')+' |');
  }
}
lines.push('','## Сундуки биомов','',
  'В новых мирах v8 и v9 есть по сундуку в каждом из восьми биомов. В старом сохранении сундук появится, если для него осталось свободное место.',
  '',
  '- Нажмите **Esc → L → T**, выберите сундук стрелками и нажмите **H**. Подсказка укажет направление и расстояние до сундука или входа в подземелье. У самого сундука нажмите **E**.',
  '- Открыть каждый сундук можно один раз за мир. Зерно мира определяет награду. Загрузка её не меняет.',
  '- Вы получаете монеты и одну основную награду — украшение или его деталь. Оба исхода открывают рецепт. Первые припасы гарантированы, шансы остальных независимы. Все целые количества в диапазоне равновероятны.',
  '- Если в рюкзаке не хватило места, освободите его, откройте **Esc → Добыча → Сундуки** клавишей **T**, выберите сундук и нажмите **Enter**.',
  '- Для бонуса пары наденьте украшение из сундука биома и любое украшение из сундука подземелья того же биома. Бонус действует один раз на биом.');
const colors={green:'Зелёный',blue:'Синий',purple:'Фиолетовый',gold:'Золотой',black:'Чёрный'};
for (const field of [true,false]) {
  const rows=treasureRows.filter(row=>row.field===field);
  assert.equal(rows.length,field?8:17);
  if (!field) lines.push('','## Сундуки подземелий','',
    'В пяти цветных залах сундук справа. В Каменной пещере вместе с 10 монетами вы получите Золотой ключ от Сокровищницы. Если вы забрали ключ до обновления, получите новые вещи через **Esc → Добыча → Сундуки → Enter**.',
    '',
    'В шахте пройдите правее вагонетки, а в крепости доберитесь до внутреннего двора. В храме, обсерватории, Небесном городе и Сердце вулкана осмотрите цель на дальней платформе и вернитесь немного влево. В остальных залах сундук стоит слева от последней точки осмотра на верхней полке.');
  lines.push('','| Биом | '+(field?'Сундук':'Подземелье')+' | Монеты | Припасы | Украшение и эффект | Или деталь | Бонус пары |',
    '|---|---|---:|---|---|---|---|');
  for (const {id,zone,title,coins,supplies,gear,percent,part,recipe} of rows) {
    const location=field?'':(colors[id]?colors[id]+' портал':'Зал №'+id)+' · ';
    const slot=gearSlots.find(s=>s.id===gear.slots[0]).label.replace(/ \d+$/,'');
    const stock=supplies.map(s=>itemName(s.item)+' ×'+(s.min===s.max?s.min:s.min+'–'+s.max)+' · '+s.percent+'%');
    const pair=treasureRows.filter(p=>p.zone===zone && p.field!==field)
      .map(p=>'['+p.gear.name+'](#chest-'+p.id+')').join(' или ');
    lines.push('| '+[names[zone],'<a id="chest-'+id+'"></a>'+location+title,coins,stock.join('<br>'),
      gear.name+' · **'+percent+'%**<br>'+slot+' · '+gear.effect,
      itemName(part)+' · **'+(100-percent)+'%**<br>['+recipe+'](#'+recipe+')',
      jewelEffect(treasurePairs[zone])+'<br>'+pair].join(' | ')+' |');
  }
}
lines.push('','## Украшения из деталей сундуков','',
  '| Рецепт | Изделие | Источник | Станция | Материалы |','|---|---|---|---|---|');
assert.deepEqual(treasureRows.map(r=>r.recipe).sort(),Array.from({length:25},(_,i)=>'R'+(202+i)));
for (const row of treasureRows) {
  const r=workshopRecipes.find(r=>r.id===row.recipe);
  assert.deepEqual(r.output,{item:row.item,count:1});
  assert.deepEqual(r.inputs[0],{item:row.part,count:1});
  lines.push('| '+['<a id="'+r.id+'"></a>'+r.id,itemName(r.output.item),'['+row.title+'](#chest-'+row.id+')',
    r.station,r.inputs.map(cost).join(' + ')].join(' | ')+' |');
}
lines.push('','## Рыбалка','',
  '- С первой доской откроется рецепт удочки **R174**. На верстаке соедините две доски и два волокна. Выберите удочку на поясе. Откройте «Улов и шансы» или нажмите **Esc → L → F**. Стрелки **← →** меняют биом, **H** показывает направление к воде.',
  '- В новых мирах v9 есть пруды. В старых мирах с водой её можно перенести ведром.',
  '- Встаньте на сухой берег и забросьте удочку в открытую воду. Лёд, лава, мёд, ядовитая жижа и звёздная роса для ловли не подходят. Биом определяется по поплавку. Песчаные пещеры относятся к Кристальным.',
  '- До заброса выберите режим стрелками на панели удочки. Нажмите ЛКМ на воде и ещё раз при поклёвке. Редкую рыбу удерживайте в зелёной зоне клавишами A и D. Для легендарной зажимайте и отпускайте ЛКМ, следите за натяжением до самого берега.',
  '- За успешный улов вы получаете одну основную рыбу и 5 XP рыбалки до предела в 90 XP. Если для основной рыбы нет места, улов сорвётся. Дополнительные награды, которые не поместились в рюкзак, можно забрать в разделе **Esc → L → F**. Выберите биом и нажмите **Enter**.',
  '- С каждым уловом независимо разыгрываются местная рыба для блюда, снасть или деталь и припасы. Снасть и деталь вместе не выпадают. В легендарном режиме гарантированы местная рыба и либо готовая снасть, либо две детали. Все целые количества припасов в диапазоне равновероятны.',
  '',
  '| Биом | Режим | Основная рыба · 100% | Местный вид | Снасть | Или деталь | Ни снасти, ни детали | Припасы |',
  '|---|---|---|---|---|---|---:|---|');
assert.equal(anglerRows.length,8);
assert.deepEqual(anglerRows.flatMap(r=>[r.recipe,r.food.recipe]).sort(),Array.from({length:16},(_,i)=>'R'+(227+i)));
for(const {zone,fish,part,item,supply,odds,recipe,food} of anglerRows) {
  for(const [index,{id,name,level}] of catchModes.entries()) {
    const {local,ready,pieces,quantity,extra}=odds[id];
    const title=index?names[zone]:'<a id="fishing-'+zone+'"></a>**'+names[zone]+'**';
    const prize=(key,count,chance)=>itemName(key)+' ×'+count+' · **'+chance+'%**';
    lines.push('| '+[title,name+' · ур. '+level,itemName(catchItems[id])+' ×1',
      prize(fish,1,local)+'<br>['+food.recipe+'](#'+food.recipe+')',
      prize(item,1,ready)+'<br>['+recipe+'](#'+recipe+')',prize(part,quantity,pieces),
      (100-ready-pieces)+'%',prize(supply.item,supply.min+'–'+supply.max,extra)].join(' | ')+' |');
  }
}
lines.push('','### Снасти и блюда','',
  'Первый экземпляр снасти или её деталь открывает рецепт изготовления. Наденьте снасть в указанный слот. Местная рыба открывает рецепт блюда. Бонусы к здоровью, мане и выносливости увеличивают их максимальный запас.',
  '',
  '| Рецепт | Биом | Изделие | Свойства | Станция | Материалы |',
  '|---|---|---|---|---|---|');
for (const {zone,gear,recipe,costs,item,food,dish} of anglerRows) {
  const slot=gearSlots.find(s=>s.id===gear.slots[0]).label.replace(/ \d+$/,'');
  for(const [id,key,materials,effect] of [[recipe,item,costs,slot+' · '+gear.effect],
    [food.recipe,dish,food.costs,descriptionOfEffect(consumable(dish))]]) {
    const r=workshopRecipes.find(r=>r.id===id);
    assert.deepEqual(r.output,{item:key,count:1});
    assert.deepEqual(r.inputs,Object.entries(materials).map(([item,count])=>({item,count})));
    lines.push('| '+['<a id="'+id+'"></a>'+id,'['+names[zone]+'](#fishing-'+zone+')',itemName(key),
      effect,r.station,r.inputs.map(cost).join(' + ')].join(' | ')+' |');
  }
}
lines.push(
  '',
  '## Мобы',
  '',
  '- Одна победа даёт отдельный шанс на каждую позицию. Материалы и трофей могут выпасть вместе. Если количество не указано, выпадает одна штука. В диапазонах все целые значения равновероятны.',
  '- Все 47 синих трофеев привязаны к своему виду. Дубликат не удваивает эффект. Мимик выдаёт одну из шести вещей по отдельным правилам.',
  '- За один модификатор элиты монеты умножаются на 3, шанс трофея на 1,5. За два модификатора монеты умножаются на 5, шанс на 2. Для Мимика и материалов множителей нет.',
  '- Монеты указаны до бонуса Кольца жадности. В проходах подземелий монет за мобов нет. Материалы и трофеи попадают в рюкзак сразу, излишки ждут снаружи у входа. В открытом мире подойдите к награде. Если места мало, можно вернуться за остатком после загрузки.',
  '- Для первого крафта подберите особую деталь из таблицы рецептов. У каждого биома она своя. Редкие украшения расходовать не придётся.',
  '',
  '## Восемь изделий охотника',
  '',
  '| Биом | Особая деталь ×1 | Единственный источник | Остальные материалы | Станция | Изделие | Эффект |',
  '|---|---|---|---|---|---|---|',
);
for (const [zone,{weights}] of Object.entries(rates)) {
  const {inputs,station,output}=workshopRecipes.find(r=>r.output.item==='hunt-'+zone);
  const [part,...rest]=inputs;
  const mob=Object.keys(weights).find(id=>huntTable(id).some(e=>e.item===part.item));
  const source=huntTable(mob).find(e=>e.item===part.item);
  const gear=huntGear[output.item];
  lines.push('| '+[names[zone],itemName(part.item),mobNames[mob]+' · '+source.percent+'%',rest.map(cost).join(' + '),station,gear.name,gear.effect].join(' | ')+' |');
}
lines.push('','### Расходные припасы','');
for (const r of workshopRecipes.filter(r=>['R183','R184','R185'].includes(r.id))) {
  lines.push('- **'+r.title+'** · '+(r.station??'вручную')+' · '+r.inputs.map(cost).join(' + ')+' → '+cost(r.output));
}
for (const [zone,{weights}] of Object.entries(rates)) {
  lines.push('','## '+names[zone],'',
    '| Вид | Класс | Монеты | Материал | Дополнительно | Только с этого вида | Эффект |',
    '|---|---|---:|---|---|---|---|');
  for (const id of Object.keys(weights)) {
    if (id==='mimic') {
      lines.push('| Мимик руин | Особый | 15–30 | — | — | Одна из шести вещей · 100% | См. ниже |');
      continue;
    }
    const heavy=mobStats[id]?.heavy;
    const [rare,...materials]=huntTable(id,heavy);
    const gear=huntGear[rare.item];
    const label=({item,percent,max})=>itemName(item)+(max>1?' ×1–'+max:'')+' · '+percent+'%';
    lines.push('| '+[mobNames[id],heavy?'Тяжёлый':'Обычный',coinRange(zone,heavy).join('–'),
      label(materials.at(-1)),id==='slime'?'Искра · 100%':label(materials[0]),label(rare),gear.effect].join(' | ')+' |');
  }
  if (zone==='desert') {
    lines.push('','### Сокровища Мимика','','| Вещь | Базовый шанс | Эффект |','|---|---:|---|');
    for (const gear of Object.values(mimicItems)) lines.push('| '+gear.name+' | 1/6 | '+gear.effect+' |');
    lines.push('','Во время Кровавой луны, если выпала другая вещь, с шансом 1/24 игра проверяет следующий Зубастый клинок. Он заменяет награду только при редкости «Редкая» или выше.');
  }
}
lines.push('','Сверка с игровыми данными — `node scripts/hunt-table.mjs`. Обновление после изменения баланса — `node scripts/hunt-table.mjs --write`.','');
const url=new URL('../docs/hunt-loot.md',import.meta.url);
if (process.argv.includes('--write')) writeFileSync(url,lines.join('\n'));
else assert.equal(readFileSync(url,'utf8'),lines.join('\n'));
