import { landscapeAt } from './biomes.js';
import { blocked, vertical } from './terrain.js';
import { filled } from './water.js';

export const bossNames={
  frost:'Белый пожиратель',valley:'Корневой исполин',mushroom:'Матерь спор',desert:'Погребённый царь',
  jungle:'Сердце чащи',depths:'Пепельный титан',sky:'Хранитель затмения',
  crystal:'Зеркальный змей',
};
export const gateId=p=>p.biome?'red-'+p.biome:p.color??p.room;
const gates={
  blue:['valley','Испытание','зажги первый маяк',g=>g.lit],
  purple:['mushroom','Элитное подземелье','10 побед в Грибном лесу',g=>g.forestWins>=10],

  gold:['desert','Сокровищница','ключ из зелёной пещеры',g=>g.greenPortal.claimed],
  black:['sky','Секретная аномалия','8 мини-боссов',g=>g.miniWins.size===8],
  126:['crystal','Заброшенная шахта'],
  127:['crystal','Подземная деревня'],
  128:['desert','Древняя библиотека'],
  129:['desert','Гробница'],
  130:['jungle','Затопленный храм'],
  131:['mushroom','Грибная колония'],
  132:['frost','Ледяная крепость'],
  133:['valley','Логово зверя'],
  134:['frost','Разрушенная обсерватория'],
  135:['sky','Небесный город'],
  136:['depths','Подземная кузница'],
  137:['depths','Сердце вулкана'],
};
for(const biome of ['depths','valley','mushroom','desert','frost','jungle','crystal','sky'])
  gates['red-'+biome]=[biome,'Владения босса',biome==='depths'?'победи мини-босса глубин':'победи местного мини-босса',g=>g.miniWins.has(biome)];
export const title=p=>bossNames[p?.biome]??gates[p && gateId(p)]?.[1]??'Каменная пещера';
export const unlocked=(g,p)=>!p.color || gates[gateId(p)][3](g);
export function gateLabel(g,p) {
  if(!p.color)return title(p)+' · обычное подземелье без ключа';
  const gate=gates[gateId(p)];
  return gate[1]+' · '+(unlocked(g,p)?(bossNames[p.biome]??'войти'):gate[2]);
}
export function noteForestWin(g,m,y) {
  if(g.map.biomeAt?.(m.x,y-1)==='mushroom')g.forestWins=Math.min(10,(g.forestWins||0)+1);
}
function findGate(g,id) {
  const biome=gates[id][0],site=g.miniSites.find(p=>p.biome===biome);
  if(!site)return;
  const {map}=g;
  for(let dx=80;dx<map.east-map.west;dx+=16)for(const x of [site.x+dx,site.x-dx]){
    if(x<map.west+24 || x>map.east-24)continue;
    const surface=map.ground(x);
    const [lo,hi]=biome==='depths'?[83*16,map.bottom-16]:biome==='sky'?[-384,-208]:biome==='crystal'?[27*16,100*16]:[surface,surface];
    for(let y=lo;y<=hi;y+=16){
      if(landscapeAt(g,x,y-1)!==biome || !map.baseAt(x,y,'front') || blocked(g,x,y,10,48) ||
         vertical(g,{x,y},y)!==y || filled(g,x,y-1) ||
         [g.greenPortal,g.recipeSites.cache,...g.miniSites,...g.gates,...g.workshopSites].some(p=>p && Math.hypot(p.x-x,p.y-y)<72))continue;
      if(id.startsWith('red-'))return {x,y,color:'red',biome};
      return {x,y,...(Number(id)?{room:Number(id)}:{color:id})};
    }
  }
}
export function restoreGates(g,save){
  g.gates=[];
  g.forestWins=0;
  if(!g.greenPortal)return;
  if(!save){
    // Append new sites last so established entrances keep their coordinates.
    for(const id of [...Object.keys(gates).filter(k=>k!=='132' && k!=='126'),'132','126']){
      const p=findGate(g,id);
      if(p)g.gates.push(p);
    }
    return;
  }
  if(!Array.isArray(save.gates))return;
  for(const p of save.gates.slice(0,Object.keys(gates).length)){
    if(!p)continue;
    const id=p.color==='red'?'red-'+(p.biome??'depths'):p.color??p.room;
    if(!Object.hasOwn(gates,id) || !Number.isInteger(p.x) || !Number.isInteger(p.y) ||
      p.x<g.map.west || p.x>=g.map.east || p.y<g.map.top || p.y>=g.map.bottom ||
      landscapeAt(g,p.x,p.y-1)!==gates[id][0] || g.gates.some(v=>gateId(v)===id))continue;
    if(p.color==='red')g.gates.push({color:'red',biome:gates[id][0],x:p.x,y:p.y});
    else if(typeof p.color==='string' && gates[id][3])g.gates.push({color:id,x:p.x,y:p.y});
    else if(Number.isInteger(p.room) && id===p.room)g.gates.push({room:id,x:p.x,y:p.y});
  }
  if(Number.isSafeInteger(save.forestWins))g.forestWins=Math.min(10,Math.max(0,save.forestWins));
}
