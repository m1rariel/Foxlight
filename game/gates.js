import { CELL } from './grid.js';
import { hash } from './strata.js';
import { SPAWN, BEACON } from './valley.js';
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
  const entrances=[g.greenPortal,...g.gates];
  const obstacles=[...g.miniSites,...g.workshopSites,...Object.values(g.recipeSites),
    ...[SPAWN,BEACON].map(x=>({x,y:map.ground(x)}))].filter(Boolean);
  const columns=(map.east-map.west)/CELL;
  const start=hash(g.mapSpec.seed ^ g.gates.length,site.x,site.y);
  const target=64*CELL;
  let best,score=0;
  // 137 is coprime to all three map widths. Visit distant columns first,
  // then fill the gaps if a narrow or flooded biome has little dry ground.
  for(let i=0;i<columns;i++){
    const x=map.west+((start+i*137)%columns)*CELL+CELL/2;
    if(x<map.west+24 || x>map.east-24)continue;
    // Keep the finale playable with one tower. Reserve the sign's island
    // for the red gate and send the other sky entrances to different islands.
    if(biome==='sky' && (Math.abs(x-site.x)<32*CELL)!==(id==='red-sky'))continue;
    const surface=map.ground(x);
    const [lo,hi]=biome==='depths'?[83*CELL,map.bottom-CELL]:biome==='sky'?[-384,-208]:biome==='crystal'?[27*CELL,100*CELL]:[surface,surface];
    const rows=(hi-lo)/CELL+1;
    const first=hash(start,x,g.gates.length)%rows;
    for(let j=0;j<rows;j++){
      const y=lo+((first+j)%rows)*CELL;
      if(landscapeAt(g,x,y-1)!==biome || !map.baseAt(x,y,'front') || map.baseAt(x,y-1,'front') ||
         blocked(g,x,y,10,48) || vertical(g,{x,y},y)!==y || filled(g,x,y-1))continue;
      const gap=Math.min(...entrances.map(p=>Math.hypot(p.x-x,p.y-y)));
      const clearance=Math.min(...obstacles.map(p=>Math.hypot(p.x-x,p.y-y)));
      if(gap<72 || clearance<72)continue;
      const value=Math.min(gap,clearance*3);
      if(value<=score)continue;
      best={x,y};
      score=value;
      if(score>=target)break;
    }
    if(score>=target)break;
  }
  if(!best)return;
  if(id.startsWith('red-'))return {...best,color:'red',biome};
  return {...best,...(Number(id)?{room:Number(id)}:{color:id})};
}
const gateCount=Object.keys(gates).length;
export function readableGates(map,{gates:list,forestWins,mapSpec}) {
  if(forestWins!==undefined && (!Number.isInteger(forestWins) || forestWins<0 || forestWins>10))return false;
  if(list===undefined)return true;
  if(!Array.isArray(list) || list.length>gateCount)return false;
  const seen=new Set(),world={map,mapSpec};
  for(const p of list){
    if(!Number.isInteger(p?.x) || !Number.isInteger(p.y) ||
       p.x<map.west || p.x>=map.east || p.y<map.top || p.y>=map.bottom)return false;
    let id;
    if(p.color==='red'){
      // The first red entrance led only to the depths.
      if(p.room!==undefined || (p.biome!==undefined && typeof p.biome!=='string'))return false;
      id='red-'+(p.biome??'depths');
    }else{
      if(p.biome!==undefined)return false;
      if(p.color!==undefined){
        if(p.room!==undefined || typeof p.color!=='string' || p.color.startsWith('red-') ||
           !Object.hasOwn(gates,p.color) || !gates[p.color][3])return false;
        id=p.color;
      }else if(Number.isInteger(p.room))id=p.room;
      else return false;
    }
    if(!Object.hasOwn(gates,id) || seen.has(id) || !map.biomeAt ||
       landscapeAt(world,p.x,p.y-1)!==gates[id][0])return false;
    seen.add(id);
  }
  return true;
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
  // The entire list passed readableGates before any progress was applied.
  g.forestWins=save.forestWins??0;
  if(!save.gates)return;
  for(const {color,biome,room,x,y} of save.gates){
    if(color==='red')g.gates.push({color,biome:biome??'depths',x,y});
    else if(color)g.gates.push({color,x,y});
    else g.gates.push({room,x,y});
  }
}
