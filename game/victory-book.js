import { surface } from './art.js';
import { text } from './type.js';
import { packItem } from './item-art.js';
import { itemName } from './inventory.js';
import { gearSlots } from './gear.js';
import { bossNames } from './gates.js';
import { miniPortrait } from './mini-portrait.js';
import { drawBoss } from './boss-portrait.js';
import { regalia, pairEffects, regaliaPairActive } from './regalia.js';
import { miniNames, regaliaBySource } from './regalia-table.js';
import { stationNames } from './workshop.js';
import { waitingPrizes } from './victory-loot.js';

const gold='ffcb62', mint='a4e6cc', cream='fff1c8', tan='d8b7a0';
const portraits=new Map();
const types={sword:'Меч',spear:'Копьё',dagger:'Кинжал',...Object.fromEntries(gearSlots.map(s=>[s.id,s.label]))};

function portrait(row) {
  if(portraits.has(row.source))return portraits.get(row.source);
  let face;
  if(row.mini)face=miniPortrait({biome:row.zone,phase:'idle',time:0},0);
  else {
    // Sample the full pose, including any raised weapons, once per page.
    const b=surface(360,256);
    drawBoss(b,row.zone,180,200,.35,1);
    let l=b.w,r=0,t=b.h,base=0;
    for(let i=0;i<b.data.length;i++)if(b.data[i]){
      const x=i%b.w,y=Math.floor(i/b.w);
      l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);base=Math.max(base,y);
    }
    const w=r-l+1,h=base-t+1,k=Math.max(w/110,h/48);
    face=surface(Math.round(w/k),Math.round(h/k));
    for(let y=0;y<face.h;y++)for(let x=0;x<face.w;x++){
      const sx=l+Math.floor((x+.5)*w/face.w),sy=t+Math.floor((y+.5)*h/face.h);
      face.data[x+y*face.w]=b.data[sx+sy*b.w];
    }
  }
  portraits.set(row.source,face);
  return face;
}

function encounter(b,app,g,button,row,selected,x,y) {
  const hover=button(b,app,row.mini?'hunt-mini':'hunt-boss',x,y,171,91,'plain')===gold;
  b.r(x,y,171,91,selected?'513349':hover?'412e46':'291f32');
  if(selected)b.r(x,y,2,91,gold);
  const center=x+86, pic=portrait(row), entry=g.victoryLoot?.[row.source];
  const name=row.mini?miniNames[row.zone]:bossNames[row.zone];
  const note=!entry?'':entry.taken<2?' · Забрать '+(2-entry.taken):' · Победа';
  text(b,(row.mini?'Мини-босс':'Босс')+note,center,y+6,entry?mint:tan,.5);
  b.blit(pic,center-Math.floor(pic.w/2),y+16+Math.floor((48-pic.h)/2));
  text(b,name,center,y+66,selected?gold:cream,.5);
  text(b,row.mini?'10 монет':'30 монет',center,y+78,tan,.5);
}

export function victoryBook(b,app,g,button,action,zone,x,y) {
  const mini=regaliaBySource['mini-'+zone],boss=regaliaBySource['boss-'+zone];
  const row=app.huntMajor?boss:mini, record=g.victoryLoot?.[row.source];
  encounter(b,app,g,button,mini,row===mini,x+18,y+49);
  encounter(b,app,g,button,boss,row===boss,x+18,y+146);

  const left=x+202, right=x+486;
  function piece(id,top,chance) {
    const gear=regalia[id];
    packItem(b,left+9,y+top+5,id);
    text(b,types[gear.kind]+' · '+gear.name,left+22,y+top,row.mini?'95cdff':'ffb46f');
    text(b,chance+'%',right,y+top,gold,1);
    text(b,gear.effect,left+22,y+top+13,cream);
  }
  piece(row.guaranteed,53,100);
  b.r(left,y+81,289,1,'775065');
  piece(row.extra,90,row.percent);
  packItem(b,left+9,y+126,row.part);
  text(b,'или деталь · '+row.material,left+22,y+123,mint);
  text(b,(100-row.percent)+'%',right,y+123,mint,1);
  b.r(left,y+138,289,39,'302840');
  text(b,'Из детали · '+stationNames[row.station],left+6,y+143,gold);
  text(b,'+ '+Object.entries(row.costs).map(([id,n])=>itemName(id)+' ×'+n).join(' + '),left+6,y+157,cream);
  const active=regaliaPairActive(g,row.source);
  const unlocked=row.mini || g.bossRematchWins?.has(zone);
  text(b,'Бонус пары · '+pairEffects[row.source],left,y+185,active?mint:gold);
  text(b,!unlocked?'За победу над усиленным боссом · +60 мон.':
    active?'Комплект надет · бонус действует':'Возьми оружие и надень броню этой пары',left,y+199,tan);
  const pending=waitingPrizes(g);
  const status=app.huntMessage??(!record?'Награда за первую победу':
    record.taken<2?'Ждёт · '+itemName(record.taken?record.second:row.guaranteed):
      'Получено · '+itemName(row.guaranteed)+' + '+itemName(record.second));
  text(b,status,left,y+222,record?mint:cream);
  b.r(x+19,y+243,473,1,'775065');
  if(record?.taken<2)action('hunt-claim','Забрать · Enter',18,250,112);
  else text(b,'Вверх и вниз · выбор',x+20,y+257,cream);
  const rest=pending.filter(p=>p!==row).length;
  if(rest)action('hunt-waiting','Ещё награды · '+rest,136,250,113);
  else text(b,'Влево/вправо · биом',x+140,y+257,tan);
  action('hunt-toggle','Мобы · Tab',367,250,124);
}
