import { mod } from './art.js';
import { CELL } from './grid.js';
import { rates } from './encounter-rates.js';
import { text } from './type.js';
import { itemName } from './inventory.js';
import { packItem } from './item-art.js';
import { stationNames } from './workshop.js';
import { drawTreasure } from './treasure-art.js';
import { jewelEffect } from './hunt-gear.js';
import { treasureById, treasureRows, treasurePairs, activeTreasurePairs } from './treasure-table.js';
import { takeTreasure, treasureLeft, waitingTreasures } from './treasure.js';

const zones=Object.keys(rates);
const pages=zones.map(zone=>treasureRows.filter(r=>r.zone===zone));
const gold='ffcb62',mint='a4e6cc',cream='fff1c8',tan='d8b7a0',blue='95cdff';
const slots={ring1:'Кольцо',amulet:'Амулет',accessory1:'Брошь'};

export function browseTreasures(app,id,g) {
  const page=app.huntPage??0, rows=pages[page];
  const pending=waitingTreasures(g);
  if(id==='hunt-treasures' || id==='hunt-waiting'){
    if(id==='hunt-treasures' && app.treasureId){
      delete app.treasureId;
      return;
    }
    const index=pending.findIndex(r=>r.id===app.treasureId);
    const row=pending[index+1]??pending[0]??rows[0];
    app.huntPage=zones.indexOf(row.zone);
    app.treasureId=row.id;
  }else if(id==='hunt-prev' || id==='hunt-next'){
    app.huntPage=mod(page+(id==='hunt-prev'?-1:1),pages.length);
    app.treasureId=pages[app.huntPage][0].id;
  }else if(id==='hunt-up' || id==='hunt-down'){
    const i=rows.findIndex(r=>r.id===app.treasureId);
    app.treasureId=rows[mod(i+(id==='hunt-up'?-1:1),rows.length)].id;
  }else if(id==='hunt-claim'){
    if(!treasureLeft(g.treasureLoot[app.treasureId]))return;
    const n=takeTreasure(g,app.treasureId);
    if(treasureLeft(g.treasureLoot[app.treasureId]))app.huntMessage='Освободи место в рюкзаке';
    return n>0;
  }else if(id==='hunt-hint')app.huntMessage=direction(g,treasureById[app.treasureId]);
  else if(id.startsWith('hunt-box-')){
    const row=rows.find(r=>'hunt-box-'+r.id===id);
    if(row)app.treasureId=row.id;
  }
}

function siteFor(g,r){
  if(r.field)return g.treasureSites.find(p=>p.id===r.id);
  if(r.id==='green')return g.greenPortal;
  return g.gates?.find(p=>String(p.room??p.color)===r.id);
}
function direction(g,r){
  const p=siteFor(g,r);
  if(!p)return 'В этом мире нет такой точки';
  const dx=Math.round((p.x-g.h.x)/CELL),dy=Math.round((p.y-g.h.y)/CELL);
  const parts=[r.field?'Сундук':'Портал'];
  if(dx)parts.push(Math.abs(dx)+' бл. '+(dx>0?'вправо':'влево'));
  if(dy)parts.push(Math.abs(dy)+' бл. '+(dy>0?'ниже':'выше'));
  if(parts.length===1)parts.push('рядом');
  return parts.join(' · ');
}
function hint(r){
  if(r.field)return 'На карте биома · открой клавишей E';
  if(r.id==='green')return 'Справа в зале · внутри золотой ключ';
  if(r.id==='126')return 'Правее вагонетки в дальней штольне';
  if(r.id==='132')return 'В правой части внутреннего двора';
  if(Number(r.id))return 'В дальнем зале · осмотри цель справа';
  return 'За последней дверью · справа в зале';
}
export function treasureBook(b,app,g,button,action,x,y){
  const rows=pages[app.huntPage??0], row=treasureById[app.treasureId];
  for(const [i,r] of rows.entries()){
    const top=y+49+i*38, active=r===row, items=g.treasureLoot[r.id], rest=treasureLeft(items);
    const hover=button(b,app,'hunt-box-'+r.id,x+18,top,186,36,'plain')===gold;
    b.r(x+18,top,186,36,active?'573747':hover?'412e46':'291f32');
    if(active)b.r(x+18,top,2,36,gold);
    drawTreasure(b,x+38,top+32,r.id,!!items);
    text(b,r.title,x+57,top+7,active?gold:cream);
    const state=rest?'Забрать':items?'Открыт':r.field?'Биом':'Зал';
    text(b,state,x+57,top+21,rest?mint:tan);
    text(b,r.coins+' мон.',x+191,top+21,gold,1);
  }
  if(rows.length<5){
    const count=treasureRows.filter(r=>g.treasureLoot[r.id]).length;
    text(b,'Открыто · '+count+' из '+treasureRows.length,x+25,y+219,tan);
  }
  const left=x+209,right=x+488,items=g.treasureLoot[row.id];
  const owned=items?.[0].item;
  const {gear,item,part,percent}=row;
  const iconLine=(key,label,top,chance)=>{
    packItem(b,left+8,y+top+4,key);
    text(b,label,left+22,y+top,owned===key?mint:owned?tan:blue);
    text(b,chance+'%',right,y+top,gold,1);
  };
  iconLine(item,slots[gear.slots[0]]+' · '+gear.name,53,percent);
  text(b,gear.effect,left+22,y+67,cream);
  iconLine(part,'или · '+row.material,85,100-percent);
  b.r(left,y+99,282,31,'302840');
  text(b,row.recipe+' · Из детали · '+stationNames[row.station],left+5,y+104,gold);
  text(b,'+ '+Object.entries(row.costs).map(([k,n])=>itemName(k)+' ×'+n).join(' + '),left+5,y+117,cream);
  for(const [i,s] of row.supplies.entries()){
    const top=y+138+i*18,got=items?.find(c=>c.item===s.item);
    const qty=s.min===s.max?s.min:s.min+'–'+s.max;
    packItem(b,left+8,top+3,s.item);
    text(b,itemName(s.item),left+22,top,items&&!got?tan:cream);
    if(items)text(b,got?'×'+got.count:'—',right-112,top,got?mint:tan,1);
    text(b,'×'+qty,right-53,top,tan,1);
    text(b,s.percent+'%',right,top,s.percent===100?mint:gold,1);
  }
  b.r(left,y+189,281,1,'775065');
  const active=activeTreasurePairs(g.gear).has(row.zone);
  const partner=row.field?'любая находка из зала биома':treasureById[row.zone].gear.name;
  text(b,(active?'Пара надета · ':'Пара · ')+jewelEffect(treasurePairs[row.zone]),left,y+195,active?mint:gold);
  text(b,'Вместе · '+partner,left,y+207,cream);
  const next=items?.find(c=>c.left);
  const state=next?'Ждёт · '+itemName(next.item)+' ×'+next.left:
    items?'Получено · '+itemName(owned):siteFor(g,row)?hint(row):'В этом мире нет такой точки';
  text(b,app.huntMessage??state,left,y+226,app.huntMessage?gold:items?mint:tan);
  b.r(x+19,y+243,473,1,'775065');
  if(next)action('hunt-claim','Забрать · Enter',18,250,116);
  else action('hunt-hint','Где искать · H',18,250,116);
  const rest=waitingTreasures(g).filter(r=>r!==row).length;
  if(rest)action('hunt-waiting','Ещё сундуки · '+rest,140,250,113);
  else text(b,'Стрелки · выбор',x+150,y+257,cream);
  action('hunt-treasures',app.huntBosses?'Боссы · T':'Мобы · T',260,250,107);
  action('hunt-toggle',app.huntBosses?'Мобы · Tab':'Боссы · Tab',374,250,117);
}
