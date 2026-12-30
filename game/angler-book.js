import { mod } from './art.js';
import { CELL } from './grid.js';
import { text } from './type.js';
import { packItem } from './item-art.js';
import { itemName } from './inventory.js';
import { stationNames } from './workshop.js';
import { consumable } from './consumables.js';
import { FISHING_XP, MAX_XP, levelFor } from './professions.js';
import { catchModes } from './fishing-items.js';
import { fishingSpot } from './fishing.js';
import { anglerRows } from './angler-table.js';
import { fishingZone, hasCatch, takeCatch, waitingCatches } from './angler-loot.js';

const gold='ffcb62',mint='a4e6cc',cream='fff1c8',tan='d8b7a0',blue='95cdff';
const slots={ring1:'Кольцо',amulet:'Амулет',accessory1:'Брошь'};

function direction(g,zone){
  const water=fishingSpot(g,zone);
  if(!water)return g.water?'Нет открытой воды · принеси воду в ведре и оставь сухой берег':'В этом мире нет водоёмов';
  const dx=Math.round((water.x-g.h.x)/CELL),dy=Math.round((water.y-g.h.y)/CELL);
  const parts=['Вода'];
  if(dx)parts.push(Math.abs(dx)+' бл. '+(dx>0?'вправо':'влево'));
  if(dy)parts.push(Math.abs(dy)+' бл. '+(dy>0?'ниже':'выше'));
  if(parts.length===1)parts.push('рядом');
  if(!water.bank)parts.push('подготовь сухой берег');
  return parts.join(' · ');
}

export function browseFishing(app,id,g){
  const page=app.huntPage??0, {zone}=anglerRows[page];
  if(id==='hunt-fishing' || id==='hunt-rod' || id==='hunt-waiting'){
    if(id==='hunt-fishing' && app.huntFishing){
      delete app.huntFishing;
      return;
    }
    const waiting=waitingCatches(g);
    const i=id==='hunt-waiting'?waiting.findIndex(r=>r.zone===zone):-1;
    const local=id==='hunt-rod'?fishingZone(g,g.h.x,g.h.y-1):zone;
    const row=waiting[i+1]??waiting[0]??anglerRows.find(r=>r.zone===local);
    app.huntFishing=true;
    app.huntPage=anglerRows.indexOf(row);
  }else if(id==='hunt-prev' || id==='hunt-next'){
    app.huntPage=mod(page+(id==='hunt-prev'?-1:1),anglerRows.length);
  }else if(id==='hunt-hint')app.huntMessage=direction(g,zone);
  else if(id==='hunt-claim' && hasCatch(g,zone)){
    const n=takeCatch(g,zone);
    app.huntMessage=hasCatch(g,zone)?'Освободи место в рюкзаке':'Улов в рюкзаке · '+n+' шт.';
    return n>0;
  }
}

const price=costs=>Object.entries(costs).map(([k,n])=>itemName(k)+' ×'+n).join(' + ');
export function anglerBook(b,app,g,action,x,y){
  const r=anglerRows[app.huntPage??0],{zone,item,part,fish,supply,food,gear}=r;
  const log=g.fishingLog[zone],xp=g.professions.fishing.xp,level=levelFor(xp);
  const gain=Math.min(FISHING_XP,MAX_XP-xp);
  text(b,'Рыба ×1 · '+(gain?'+'+gain+' опыта':'опыт на пределе'),x+23,y+50,gold);
  text(b,'Ур. '+level+' · поймано по режимам',x+23,y+63,tan);
  const columns=[247,342,440];
  for(const [i,m] of catchModes.entries()){
    const u=x+columns[i],count=log?.[m.id]??0;
    text(b,m.name,u,y+50,level>=m.level?mint:tan,.5);
    text(b,'Ур. '+m.level+' · '+count,u,y+63,cream,.5);
  }
  const lines=[
    [item,slots[gear.slots[0]]+' · '+gear.name,'ready'],
    [part,'или · '+r.material,'pieces'],
    [fish,r.species,'local'],
    [supply.item,itemName(supply.item)+' ×'+supply.min+'–'+supply.max,'extra'],
  ];
  for(const [i,[key,label,stat]] of lines.entries()){
    const top=y+76+19*i;
    b.r(x+19,top,473,18,i<2?'3b2b46':'2a2a3e');
    packItem(b,x+30,top+9,key);
    text(b,label,x+44,top+5,i===0?blue:cream);
    for(const [j,m] of catchModes.entries()){
      const odds=r.odds[m.id],chance=odds[stat];
      const qty=stat==='pieces'?' ×'+odds.quantity:'';
      text(b,chance+'%'+qty,x+columns[j],top+5,chance===100?mint:gold,.5);
    }
  }
  text(b,r.recipe+' · '+stationNames[r.station]+' · '+price(r.costs),x+23,y+158,cream);
  text(b,gear.effect,x+23,y+171,blue);
  b.r(x+19,y+184,473,1,'775065');
  packItem(b,x+30,y+197,r.dish);
  text(b,food.recipe+' · '+food.name+' · '+food.label+' · '+consumable(r.dish).duration+' с',x+44,y+193,mint);
  text(b,'Кухня · '+price(food.costs),x+23,y+207,cream);
  const next=Object.entries(log?.pending??{})[0];
  const hint=next?'Ждёт · '+itemName(next[0])+' ×'+next[1]:'Биом по поплавку · нужна открытая вода и сухой берег';
  text(b,app.huntMessage??hint,x+23,y+226,app.huntMessage?gold:next?mint:tan);
  b.r(x+19,y+243,473,1,'775065');
  if(next)action('hunt-claim','Забрать · Enter',18,250,116);
  else action('hunt-hint','Где ловить · H',18,250,116);
  const rest=waitingCatches(g).filter(c=>c!==r).length;
  if(rest)action('hunt-waiting','Ещё улов · '+rest,140,250,113);
  else text(b,'Стрелки · биом',x+150,y+257,cream);
  action('hunt-treasures','Сундуки · T',260,250,107);
  action('hunt-toggle',app.huntBosses?'Мобы · Tab':'Боссы · Tab',374,250,117);
}
