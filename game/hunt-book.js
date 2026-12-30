import { victoryBook } from './victory-book.js';
import { browseTreasures, treasureBook } from './treasure-book.js';
import { anglerBook, browseFishing } from './angler-book.js';
import { waitingCatches } from './angler-loot.js';
import { waitingTreasures } from './treasure.js';
import { collectVictoryLoot, waitingPrizes } from './victory-loot.js';
import { names } from './biomes.js';
import { rates } from './encounter-rates.js';
import { mobStats } from './mob-ai.js';
import { coinRange } from './mimic-loot.js';
import { mimicItems } from './gear.js';
import { huntTable, mobNames } from './hunt-loot.js';
import { huntGear } from './hunt-gear.js';
import { itemName } from './inventory.js';
import { workshopRecipes } from './workshop.js';
import { packItem } from './item-art.js';
import { text } from './type.js';
import { mod } from './art.js';

const zones=Object.keys(rates);
const members=zones.map(zone=>Object.keys(rates[zone].weights));
const gold='ffcb62', mint='a4e6cc', cream='fff1c8', tan='d8b7a0', blue='95cdff';

export function browseHunt(app,id,g) {
  const page=app.huntPage??0, row=app.huntRow??0;
  delete app.huntMessage;
  if(id==='hunt-toggle' || id==='hunt-treasures')delete app.huntFishing;
  if(id==='hunt-fishing' || id==='hunt-rod' || app.huntFishing){
    delete app.treasureId;
    return browseFishing(app,id,g);
  }
  if(id==='hunt-toggle')delete app.treasureId;
  if(id==='hunt-treasures' || app.treasureId)return browseTreasures(app,id,g);
  if(id==='hunt-toggle' || (app.huntBosses && id==='hunt-waiting')){
    if(id==='hunt-toggle')app.huntBosses=!app.huntBosses;
    if(app.huntBosses){
      const pending=waitingPrizes(g);
      const current=id==='hunt-toggle'?-1:pending.findIndex(r=>r.zone===zones[page] && r.mini!==!!app.huntMajor);
      const next=pending[current+1]??pending[0];
      if(next){
        app.huntPage=zones.indexOf(next.zone);
        app.huntRow=0;
        app.huntMajor=!next.mini;
      }
    }
    return;
  }
  if (id==='hunt-prev' || id==='hunt-next') {
    app.huntPage=mod(page+(id==='hunt-next'?1:-1),zones.length);
    app.huntRow=0;
  } else if(app.huntBosses) {
    if(id==='hunt-up' || id==='hunt-down')app.huntMajor=!app.huntMajor;
    else if(id==='hunt-boss' || id==='hunt-mini')app.huntMajor=id==='hunt-boss';
    else if(id==='hunt-claim'){
      const source=(app.huntMajor?'boss-':'mini-')+zones[page];
      const record=g.victoryLoot[source];
      if(!record || record.taken>=2)return;
      const n=collectVictoryLoot(g,source);
      if(record.taken<2)app.huntMessage='Освободи место в рюкзаке · осталось '+(2-record.taken);
      return n>0;
    }
  } else if (id==='hunt-up' || id==='hunt-down') {
    app.huntRow=mod(row+(id==='hunt-down'?1:-1),members[page].length);
  } else if (/^hunt-row-[0-5]$/.test(id)) app.huntRow=Number(id.at(-1));
}

function mimicPanel(b,x,y) {
  text(b,'Всегда одна вещь · по 1/6',x,y,gold);
  for (const [i,[item,gear]] of Object.entries(mimicItems).entries()) {
    const top=y+16+i*23;
    packItem(b,x+10,top+9,item);
    text(b,gear.name,x+26,top,blue);
    text(b,gear.effect,x+26,top+10,cream);
  }
  text(b,'Кровавая луна даёт второй шанс',x,y+160,tan);
  text(b,'на редкий или лучший клинок.',x,y+171,tan);
}

export function huntBook(b,app,panel,button,g) {
  const x=Math.floor(b.w/2)-256, y=Math.floor(b.h/2)-144;
  const page=app.huntPage??0, selected=app.huntRow??0;
  const zone=zones[page], ids=members[page], id=ids[selected];
  b.shade(0,0,b.w,b.h,'150f25',.72);
  panel(b,x+6,y+5,500,278);
  function action(key,label,left,top,w) {
    const color=button(b,app,key,x+left,y+top,w,21,'thin');
    text(b,label,x+left+w/2,y+top+7,color,.5);
  }
  text(b,app.huntFishing?'Рыбалка':app.treasureId?'Сундуки':app.huntBosses?'Боссы':'Добыча',x+20,y+10,gold,0,2);
  const pending=waitingCatches(g).length;
  const link=app.huntFishing?(app.huntBosses?'Боссы · F':'Мобы · F'):'Рыбалка · F'+(pending?' · '+pending:'');
  const ink=button(b,app,'hunt-fishing',x+18,y+26,99,14,'thin');
  text(b,link,x+67,y+29,ink===gold?gold:mint,.5);
  action('hunt-prev','<',125,14,30);
  text(b,names[zone]+'  '+(page+1)+'/'+zones.length,x+250,y+21,cream,.5);
  action('hunt-next','>',345,14,30);
  action('hunt-back','Назад · Esc',396,14,95);
  b.r(x+19,y+42,473,1,'775065');
  if(app.huntFishing)return anglerBook(b,app,g,action,x,y);
  if(app.treasureId)return treasureBook(b,app,g,button,action,x,y);
  const waiting=waitingTreasures(g).length;
  action('hunt-treasures','Сундуки · T'+(waiting?' · '+waiting:''),256,250,104);
  if(app.huntBosses)return victoryBook(b,app,g,button,action,zone,x,y);
  for (const [i,mob] of ids.entries()) {
    const top=y+51+i*31, heavy=mobStats[mob]?.heavy;
    const active=i===selected;
    const hover=button(b,app,'hunt-row-'+i,x+18,top,178,29,'plain')===gold;
    b.r(x+18,top,178,29,active?'573747':hover?'412e46':'291f32');
    if (active) b.r(x+18,top,2,29,gold);
    const range=mob==='mimic'?[15,30]:coinRange(zone,heavy);
    text(b,mobNames[mob],x+26,top+5,active?gold:cream);
    text(b,mob==='mimic'?'Особый':heavy?'Тяжёлый':'Обычный',x+26,top+17,heavy?'ffa589':tan);
    text(b,range.join('–')+' мон.',x+188,top+17,gold,1);
  }
  const left=x+209;
  if (id==='mimic') mimicPanel(b,left,y+53);
  else {
    const heavy=mobStats[id]?.heavy;
    const [rare,...materials]=huntTable(id,heavy);
    if (id==='slime') materials.unshift({item:'spark',percent:100,max:1});
    text(b,'Материалы · отдельные шансы',left,y+54,tan);
    for (const [i,part] of materials.reverse().entries()) {
      const top=y+69+i*21;
      packItem(b,left+9,top+6,part.item);
      text(b,itemName(part.item),left+24,top+3,cream);
      text(b,part.max>1?'×1–'+part.max:'×1',x+425,top+3,tan,1);
      text(b,part.percent+'%',x+487,top+3,mint,1);
    }
    b.r(left,y+114,282,43,'302840');
    packItem(b,left+12,y+126,rare.item);
    text(b,itemName(rare.item),left+26,y+123,blue);
    text(b,rare.percent+'%',x+487,y+123,gold,1);
    text(b,huntGear[rare.item].effect,left+6,y+141,cream);
    const craft=workshopRecipes.find(r=>r.output.item==='hunt-'+zone);
    packItem(b,left+9,y+176,craft.output.item);
    text(b,itemName(craft.output.item)+' · '+craft.station,left+24,y+173,gold);
    text(b,huntGear[craft.output.item].effect,left,y+192,cream);
    const [part,...rest]=craft.inputs;
    const from=ids.find(mob=>huntTable(mob,mobStats[mob]?.heavy).some(e=>e.item===part.item));
    text(b,itemName(part.item)+' · '+mobNames[from],left,y+210,mint);
    text(b,rest.map(p=>itemName(p.item)+' ×'+p.count).join(' + '),left,y+224,tan);
  }
  b.r(x+19,y+243,473,1,'775065');
  text(b,'Стрелки · выбор врага и биома',x+20,y+251,cream);
  text(b,id==='mimic'?'Элита не меняет добычу Мимика.':'Элита · трофей ×1,5 / ×2 · мон. ×3 / ×5',x+20,y+264,tan);
  const count=waitingPrizes(g).length;
  action('hunt-toggle','Боссы · Tab'+(count?' · '+count:''),367,250,124);
}
