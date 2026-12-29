import { blueprintCost } from './blueprint.js';
import { itemName } from './inventory.js';
import { text } from './type.js';
import { missingTradeConditions, tradeConditions, villageSellersPresent } from './village-trade.js';

const cream='fff1c8', amber='ffcb62', tan='d9b28e', mint='a4e6cc', coral='ff807c';
const figure=[
  '..#....#..',
  '..##..##..',
  '.#cccccc#.',
  '.#hhhhhh#.',
  '.#hHhhHh#.',
  '..#hhhh#..',
  '..######..',
  '.#cccccc#.',
  '.#cllccc#.',
  '.#cllccc#.',
  '.#cllccc#.',
  '..#cccc#..',
  '..##..##..',
];
const colors={
  architect:{'#':'302337',c:'6886ad',h:'daab7e',H:'845859',l:'fff0b7'},
  merchant:{'#':'302337',c:'936e83',h:'d59970',H:'714755',l:'bd8b53'},
};

export function drawVillageSellers(b,g,cam) {
  for (const {role,x,y} of villageSellersPresent(g)) {
    const at=Math.round(x-cam);
    if (at < -10 || at >= b.w+10 || y+b.offsetY < 0 || y+b.offsetY >= b.h+18) continue;
    b.oval(at,y-1,6,1,'533349');
    b.stamp(at-5,y-figure.length,figure,colors[role],role==='merchant');
  }
}

export function paintVillageTrade(b,g,app,panel,button) {
  const menu=app.villageTrade;
  const {seller,quote,error}=menu;
  const w=380, h=44+seller.offers.length*69+38;
  const x=Math.floor((b.w-w)/2), y=Math.floor((b.h-h)/2);
  b.shade(0,0,b.w,b.h,'151123',.60);
  panel(b,x,y,w,h);
  text(b,seller.name,x+13,y+13,amber);
  text(b,seller.role==='architect'?'Каждый день':'Нечётные дни · 06:00–20:00',x+13,y+26,tan);
  text(b,'Монеты '+g.coins,x+w-14,y+14,cream,1);
  for (const [i,offer] of seller.offers.entries()) {
    const row=y+44+i*69, owned=g.acquiredBlueprints.has(offer.id);
    const pending=quote?.id===offer.id, locked=!owned && missingTradeConditions(g,offer).length>0;
    const choice=owned?'Разместить':pending?'Подтвердить':offer.price?'Купить':'Получить';
    const id=(pending?'trade-confirm:':'trade-project:')+offer.id;
    const material=Object.entries(blueprintCost(offer.plan)).map(([item,n])=>itemName(item)+' '+n).join(' · ');
    b.r(x+12,row-4,w-24,1,'8a533c');
    text(b,offer.name+' · '+offer.plan.width+'×'+offer.plan.height,x+13,row,cream);
    text(b,owned?'Проект получен':offer.price?'Цена проекта · '+offer.price+' монет':'Награда · бесплатно',
      x+13,row+12,owned?mint:amber);
    text(b,'Стройка · '+material,x+13,row+24,tan);
    if (offer.kind==='unique') for (const [j,condition] of tradeConditions.entries()) {
      const known=g.knownRecipes.has(condition.id);
      text(b,condition.label+(known?' · готово':''),x+13,row+36+j*11,known?mint:tan);
    }
    const ink=button(b,app,id,x+w-108,row-1,95,22);
    text(b,choice,x+w-60,row+6,locked?tan:ink,.5);
  }
  if (error) text(b,error,x+13,y+h-21,coral);
  const ink=button(b,app,'trade-close',x+w-86,y+h-30,73,22);
  text(b,'Выйти',x+w-49,y+h-23,ink,.5);
}
