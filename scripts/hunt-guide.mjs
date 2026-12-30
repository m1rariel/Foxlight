import { writeFileSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { encodePNG } from '../pixelfx/tools/lib/png.mjs';
import { Screen } from '../game/art.js';
import { drawCreature } from '../game/creature-art.js';
import { miniPortrait } from '../game/mini-portrait.js';
import { drawBoss } from '../game/boss-portrait.js';
import { packItem } from '../game/item-art.js';
import { rates } from '../game/encounter-rates.js';
import { names } from '../game/biomes.js';
import { mobStats } from '../game/mob-ai.js';
import { gearSlots, mimicItems } from '../game/gear.js';
import { coinRange } from '../game/mimic-loot.js';
import { huntTable, mobNames } from '../game/hunt-loot.js';
import { huntGear, jewelEffect } from '../game/hunt-gear.js';
import { treasureRows, treasureGear, treasurePairs } from '../game/treasure-table.js';
import { drawTreasure } from '../game/treasure-art.js';
import { anglerRows, anglerGear } from '../game/angler-table.js';
import { catchModes, catchItems } from '../game/fishing-items.js';
import { consumable, descriptionOfEffect } from '../game/consumables.js';
import { itemName } from '../game/inventory.js';
import { workshopRecipes } from '../game/workshop.js';
import { regaliaRows, miniNames } from '../game/regalia-table.js';
import { regalia, pairEffects } from '../game/regalia.js';
import { bossNames } from '../game/gates.js';

const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function image(b,style,id) {
  assert.ok(b.data.some(Boolean),id);
  const png=encodePNG(b.w,b.h,b.data).toString('base64');
  return '<img alt="" class="'+style+'" src="data:image/png;base64,'+png+'">';
}
function icon(id,mob=false) {
  const b=mob?new Screen(96,80):new Screen(16,16);
  if(mob) drawCreature(b,id,'idle',0,48,72);
  else packItem(b,8,8,id);
  return image(b,mob?'mob':'item',id);
}
function portrait({mini,zone,source}) {
  const b=new Screen(512,512);
  if (mini) b.blit(miniPortrait({biome:zone,phase:'idle',time:0,x:0,hitAt:-1},0),240,240);
  else drawBoss(b,zone,256,320,.35,1);
  return croppedImage(b,'portrait',source);
}

function croppedImage(b,style,source) {
  // The same anchor can sit well outside the visible silhouette (wings, staff, tail).
  let left=b.w,top=b.h,right=-1,bottom=-1;
  for (let i=0;i<b.data.length;i++) {
    if (!b.data[i]) continue;
    const x=i%b.w,y=Math.floor(i/b.w);
    left=Math.min(left,x);
    top=Math.min(top,y);
    right=Math.max(right,x);
    bottom=Math.max(bottom,y);
  }
  assert.ok(right>=left && left>0 && top>0 && right<b.w-1 && bottom<b.h-1,source);
  const cropped=new Screen(right-left+3,bottom-top+3);
  cropped.blit(b,1-left,1-top);
  return image(cropped,style,source);
}
function itemLine(item,qty,prob) {
  return '<div class="line">'+icon(item)+'<span>'+escape(itemName(item))+(qty?' ×'+qty:'')+'</span>'+
    (prob?'<strong>'+prob+'</strong>':'')+'</div>';
}
const body=[],recipes=[],minis=[],bosses=[],fields=[],dungeons=[],fisheries=[];
const huntRecipes=workshopRecipes.filter(r=>r.id>='R175'&&r.id<='R185');
const sources=new Map();
function sourceFor(r,id,name) {
  if(!sources.has(r.id)) sources.set(r.id,[]);
  sources.get(r.id).push({id,name});
}
for (const [zone,{weights}] of Object.entries(rates)) {
  for (const id of Object.keys(weights)) {
    const heavy=mobStats[id]?.heavy, mimic=id==='mimic';
    const kind=mimic?'Особый':heavy?'Тяжёлый':'Обычный';
    const [rare,...materials]=huntTable(id,heavy);
    if(id==='slime')materials.unshift({item:'spark',percent:100,max:1});
    const range=mimic?[15,30]:coinRange(zone,heavy);
    const resource=materials.reverse().map(p=>itemLine(p.item,p.max>1?'1–'+p.max:'',p.percent+'%')).join('');
    const prize=mimic?'<b>Одна из шести вещей</b><details><summary>Показать все шесть</summary>'+
      Object.entries(mimicItems).map(([item,g])=>itemLine(item,'','1/6')+'<small>'+escape(g.effect)+'</small>').join('')+'</details>'
      :itemLine(rare.item,'',rare.percent+'%')+'<small>'+escape(huntGear[rare.item].effect)+'</small>';
    const crafts=huntRecipes.filter(r=>materials.some(p=>p.item===r.inputs[0].item));
    for (const r of crafts) sourceFor(r,'mob-'+id,mobNames[id]);
    body.push('<tr id="mob-'+id+'" data-crafts="'+crafts.map(r=>r.id).join(' ')+'" data-zone="'+zone+'" data-kind="'+kind+'"><th scope="row"><div class="actor">'+icon(id,true)+
      '<div>'+escape(mobNames[id])+'<small>'+names[zone]+'</small></div></div></th><td><span class="'+(heavy?'heavy':'')+'">'+
      kind+'</span><small>'+range.join('–')+' мон.</small></td><td>'+(resource||'Особая награда')+'</td><td>'+prize+'</td></tr>');
  }
}

function equipment(item,percent) {
  const g=regalia[item];
  const type=({sword:'Меч',dagger:'Кинжал',spear:'Копьё'})[g.kind]??gearSlots.find(s=>s.id===g.kind).label;
  return itemLine(item,'',percent+'%')+'<small>'+escape(type+' · '+g.effect)+'</small>';
}
for (const row of regaliaRows) {
  const {mini,zone,source,guaranteed,extra,part,percent,recipe}=row;
  const name=mini?miniNames[zone]:bossNames[zone], kind=mini?'Мини-босс':'Босс';
  const r=workshopRecipes.find(r=>r.id===recipe);
  assert.equal(r.output.item,extra);
  assert.equal(r.inputs[0].item,part);
  sourceFor(r,source,name);
  (mini?minis:bosses).push('<tr id="'+source+'" data-crafts="'+recipe+'" data-zone="'+zone+'" data-kind="'+kind+'">'+
    '<th scope="row"><div class="actor">'+portrait(row)+'<div>'+escape(name)+'<small>'+names[zone]+' · '+(mini?10:30)+' мон.</small></div></div></th>'+
    '<td>'+equipment(guaranteed,100)+'</td><td>'+equipment(extra,percent)+'<div class="or">или</div>'+
    itemLine(part,'',(100-percent)+'%')+'<small><a href="#'+recipe+'">Рецепт '+recipe+'</a> · '+escape(r.station)+'</small></td>'+
    '<td><b>Бонус пары</b><div>'+escape(pairEffects[source])+'</div><small>'+(mini?'С обеими вещами':'После усиленной победы')+'</small></td></tr>');
}
const colors={green:'Зелёный',blue:'Синий',purple:'Фиолетовый',gold:'Золотой',black:'Чёрный'};
for (const row of treasureRows) {
  const {id,field,zone,title,item,gear,part,coins,percent,supplies,recipe}=row;
  const r=workshopRecipes.find(r=>r.id===recipe);
  assert.deepEqual(r.output,{item,count:1});
  assert.deepEqual(r.inputs[0],{item:part,count:1});
  assert.equal(supplies.length,3);
  const source='chest-'+id, kind=field?'Сундук биома':'Сундук подземелья';
  sourceFor(r,source,title);
  const b=new Screen(40,40);
  drawTreasure(b,20,34,id,false);
  const chest=croppedImage(b,'chest',source);
  const location=field?'':(colors[id]?colors[id]+' портал':'Зал №'+id)+' · ';
  const slot=gearSlots.find(s=>s.id===gear.slots[0]).label.replace(/ \d+$/,'');
  const stock=supplies.map(s=>itemLine(s.item,s.min===s.max?s.min:s.min+'–'+s.max,s.percent+'%')).join('');
  const partners=treasureRows.filter(p=>p.zone===zone && p.field!==field);
  assert.ok(partners.length,source);
  const links=partners.map(p=>'<a href="#chest-'+p.id+'">'+escape(p.gear.name)+'</a>').join(' или ');
  (field?fields:dungeons).push('<tr id="'+source+'" data-crafts="'+recipe+'" data-zone="'+zone+'" data-kind="'+kind+'">'+
    '<th scope="row"><div class="actor">'+chest+'<div>'+escape(title)+'<small>'+location+names[zone]+
    '</small><small>'+coins+' мон.'+(id==='green'?' · Золотой ключ':'')+'</small></div></div></th>'+
    '<td>'+stock+'</td><td>'+itemLine(item,'',percent+'%')+'<small>'+escape(slot+' · '+gear.effect)+'</small>'+
    '<div class="or">или</div>'+itemLine(part,'',(100-percent)+'%')+'<small><a href="#'+recipe+'">Рецепт '+recipe+
    '</a> · '+escape(r.station)+'</small></td><td><b>Бонус пары</b><div>'+escape(jewelEffect(treasurePairs[zone]))+
    '</div><small class="partners">'+links+'</small></td></tr>');
}
function catchOdds(odds) {
  const row=(label,cell)=>'<div role="row"><span role="rowheader">'+label+'</span>'+
    catchModes.map(m=>'<span role="cell">'+cell(odds[m.id],m.id)+'</span>').join('')+'</div>';
  return '<div class="odds" role="table" aria-label="Шансы по режимам"><div role="row"><span role="columnheader">Режим</span>'+
    catchModes.map(m=>'<span role="columnheader">'+escape(m.name)+'<small>ур. '+m.level+'</small></span>').join('')+'</div>'+
    row('Всегда · 100%',(_,id)=>escape(itemName(catchItems[id]))+' ×1')+
    row('Местный вид',o=>o.local+'%')+row('Снасть',o=>o.ready+'%')+
    row('Деталь',o=>o.pieces+'% ×'+o.quantity)+row('Ни то ни другое',o=>(100-o.ready-o.pieces)+'%')+
    row('Припасы',o=>o.extra+'%')+'</div>';
}
const fishingRecipes=[];
const dishes=new Map();
for(const {zone,fish,part,item,dish,gear,recipe,food,supply,odds} of anglerRows) {
  const source='fishing-'+zone;
  dishes.set(dish,descriptionOfEffect(consumable(dish)));
  for(const [id,output,key] of [[recipe,item,part],[food.recipe,dish,fish]]) {
    const r=workshopRecipes.find(r=>r.id===id);
    assert.deepEqual(r.output,{item:output,count:1});
    assert.equal(r.inputs[0].item,key);
    sourceFor(r,source,'Рыбалка · '+names[zone]);
    fishingRecipes.push(id);
  }
  const slot=gearSlots.find(s=>s.id===gear.slots[0]).label.replace(/ \d+$/,'');
  fisheries.push('<tr id="'+source+'" data-crafts="'+recipe+' '+food.recipe+'" data-zone="'+zone+'" data-kind="Рыбалка">'+
    '<th scope="row">'+names[zone]+(zone==='crystal'?'<small>Включая '+names.sandstone+'</small>':'')+
    itemLine(fish,1)+itemLine(supply.item,supply.min+'–'+supply.max)+
    '<div class="meal"><small>Блюдо на кухне</small>'+itemLine(dish)+'<small>'+escape(dishes.get(dish))+
    ' · <a href="#'+food.recipe+'">Рецепт '+food.recipe+'</a></small></div></th>'+
    '<td>'+itemLine(item,1)+'<small>'+escape(slot+' · '+gear.effect)+'</small><div class="or">или</div>'+
    itemLine(part)+'<small><a href="#'+recipe+'">Рецепт '+recipe+'</a></small></td>'+
    '<td>'+catchOdds(odds)+'</td></tr>');
}
for(const recipe of [...regaliaRows.map(row=>row.recipe),...huntRecipes.map(r=>r.id),...treasureRows.map(row=>row.recipe),...fishingRecipes.sort()]) {
  const r=workshopRecipes.find(r=>r.id===recipe);
  const item=r.output.item, key=r.inputs[0].item;
  const from=sources.get(r.id);
  const origin=from.length===1 ? '<a href="#'+from[0].id+'">'+escape(from[0].name)+'</a>' : 'Несколько видов';
  recipes.push('<tr id="'+r.id+'"><th scope="row">'+itemLine(item,r.output.count===1?'':r.output.count)+
    '<small>'+escape(regalia[item]?.effect??huntGear[item]?.effect??treasureGear[item]?.effect??anglerGear[item]?.effect??
      dishes.get(item)??r.title)+'</small></th><td>'+r.id+'<small>'+escape(r.station??'Вручную')+
    '</small></td><td>'+itemLine(key,r.inputs[0].count)+'<small>'+origin+'</small></td><td>'+
    (r.inputs.slice(1).map(p=>itemLine(p.item,p.count)).join('')||'—')+'</td></tr>');
}
assert.equal(body.length,48);
assert.equal(minis.length,8);
assert.equal(bosses.length,8);
assert.equal(fields.length,8);
assert.equal(dungeons.length,17);
assert.equal(fisheries.length,8);
assert.equal(recipes.length,68);
const template=readFileSync(new URL('./hunt-guide.html',import.meta.url),'utf8');
const output=template.replace('<!--zones-->',Object.keys(rates).map(zone=>'<option value="'+zone+'">'+names[zone]+'</option>').join(''))
  .replace('<!--mobs-->',body.join('\n')).replace('<!--crafts-->',recipes.join('\n'))
  .replace('<!--fields-->',fields.join('\n')).replace('<!--dungeons-->',dungeons.join('\n'))
  .replace('<!--fisheries-->',fisheries.join('\n'))
  .replace('<!--minis-->',minis.join('\n')).replace('<!--bosses-->',bosses.join('\n'));
const ids=Array.from(output.matchAll(/ id="([^"]+)"/g),m=>m[1]);
assert.equal(new Set(ids).size,ids.length,'Повторяющийся идентификатор');
for (const [,id] of output.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(id),id);
for (const [,crafts,zone,kind] of output.matchAll(/data-crafts="([^"]*)" data-zone="([^"]+)" data-kind="([^"]+)"/g)) {
  assert.ok(Object.hasOwn(rates,zone),zone);
  assert.ok(output.includes('<option>'+kind+'</option>'),kind);
  for (const id of crafts.split(' ').filter(Boolean)) assert.ok(ids.includes(id),id);
}
const url=new URL('../outputs/Foxlight-Loot.html',import.meta.url);
if(process.argv.includes('--write'))writeFileSync(url,output);
else assert.ok(readFileSync(url,'utf8')===output,'Обновите справочник через node scripts/hunt-guide.mjs --write');
