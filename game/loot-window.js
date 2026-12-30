import { drawTreasure } from './treasure-art.js';
import { treasureById } from './treasure-table.js';
import { takeTreasure, treasureLeft } from './treasure.js';
import { stackName } from './inventory.js';
import { text } from './type.js';

const gold='ffcb62', cream='fff1c8', mint='a4e6cc';
const pageSize=30;

// Selection is a reference only. Nothing leaves the chest before a valid drop.
export function lootAction(g,app,action,quick=false,one=false) {
  const box=app.loot, items=g.treasureLoot[box.id];
  const [kind,value]=action.split(':'), i=Number(value);
  app.packHint='';
  if(kind==='page'){
    if(i>=0 && i*pageSize<g.pack.cells.length)box.page=i;
    return;
  }
  if(!treasureLeft(items))return;
  let source=app.packSelection?.slot, target;
  if(kind==='loot'){
    const c=items[i];
    if(!c?.left)return;
    if(!quick && !one){
      app.packSelection=source===i ? null : {slot:i,item:c.item,count:c.left};
      return;
    }
    source=i;
  } else if(kind==='bag'){
    if(source===undefined)return;
    target=i;
  } else if(kind==='collect')source=undefined;
  else return;
  const moved=takeTreasure(g,box.id,source,target,one);
  app.packSelection=null;
  if(!moved)app.packHint=target===undefined?'Рюкзак полон':'Выбери пустую ячейку или такую же стопку';
  else if(kind==='collect' && treasureLeft(items))app.packHint='Рюкзак полон · остаток в сундуке';
  return moved;
}

export function lootWindow(b,g,app,panel,button,cell) {
  const x=Math.floor((b.w-496)/2), y=Math.floor((b.h-272)/2);
  const {id,coins,key,page}=app.loot, items=g.treasureLoot[id], bag=g.pack.cells;
  const left=treasureLeft(items), held=app.packSelection;
  panel(b,x,y,496,272);
  drawTreasure(b,x+30,y+39,id,true);
  text(b,'Сундук',x+55,y+10,gold,0,2);
  text(b,treasureById[id].title,x+55,y+32,cream);
  text(b,'Рюкзак',x+244,y+12,mint,0,2);
  text(b,bag.filter(Boolean).length+' / '+bag.length,x+337,y+18,cream);
  function label(action,str,dx,dy,w,style='thin'){
    const color=button(b,app,action,x+dx,y+dy,w,22,style);
    text(b,str,x+dx+w/2,y+dy+7,color,.5);
  }
  label('pack','Закрыть',401,10,82);
  b.r(x+12,y+49,471,1,'85534b');
  b.r(x+230,y+57,1,181,'654254');
  let hover;
  for(const [i,c] of items.entries()){
    if(!c.left)continue;
    const top=y+57+i*38, active=held?.slot===i;
    const hot=button(b,app,'loot:'+i,x+12,top,207,34,'plain')===gold;
    b.shade(x+12,top,207,34,active?'995a32':hot?'684557':'191324',.8);
    b.r(x+12,top,2,34,active||hot?gold:i===0?mint:'805266');
    cell(b,x+17,top+3,33,28,{item:c.item,count:c.left},hot,active);
    text(b,stackName(c),x+58,top+13,hot?gold:cream);
    if(active)text(b,'>',x+210,top+13,gold,1);
  }
  if(!left)text(b,'Сундук пуст',x+115,y+126,mint,.5);
  for(const [i,c] of bag.slice(page*pageSize,(page+1)*pageSize).entries()){
    const cx=x+244+i%6*40,cy=y+57+Math.floor(i/6)*30;
    const hot=button(b,app,'bag:'+(page*pageSize+i),cx,cy,38,28,'plain')===gold;
    cell(b,cx,cy,38,28,c,hot,hot && !!held);
    if(hot && c)hover=stackName(c);
  }
  if(left)label('collect','Забрать всё · Enter',12,215,207,'box');
  if(bag.length>pageSize)label('page:'+(1-page),page?'<  2 / 2':'1 / 2  >',401,215,82);
  if(coins || key)text(b,(key?'Золотой ключ · ':'')+'+'+coins+' мон.',x+244,y+222,gold);
  b.r(x+12,y+244,471,1,'654254');
  text(b,app.packHint || hover || (left?'Перетащи в рюкзак · ПКМ по одному · Shift + клик всю стопку':'Всё забрано · Esc для выхода'),
    x+248,y+254,app.packHint?gold:cream,.5);
  if(held && app.px>=0 && app.py>=0)
    cell(b,Math.min(b.w-38,app.px+9),Math.min(b.h-28,app.py+9),38,28,held,false,true);
}
