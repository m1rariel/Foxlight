import { hash } from './strata.js';

const collections={
  127:['Глиняная пуговица','Челнок ткача','Ключ от очага'],
  128:['Лунная закладка','Печать хранителя','Засохшее перо'],
  129:['Погребальная маска','Солнечный скарабей','Треснувший венец'],
  131:['Янтарная спора','Стеклянная шляпка','Каменный мицелий'],
  133:['Молочный клык','Сломанный бубенчик','Окаменевший след'],
};
const kind=(room,n)=>'relic'+room+'abc'[n];
export const relicNames=Object.freeze(Object.fromEntries(Object.entries(collections)
  .flatMap(([room,names])=>names.map((name,i)=>[kind(room,i),name]))));

const marks={star:'звезда',moon:'луна',leaf:'лист',wave:'волна',eye:'око'};
export function isRelic(c) {
  return typeof c?.item==='string' && Object.hasOwn(relicNames,c.item) && c.count===1 &&
    typeof c.instanceId==='string' && c.instanceId.length<=96 && !!c.instanceId.trim() &&
    Number.isInteger(c.rarity) && c.rarity>=0 && c.rarity<=3 &&
    Array.isArray(c.properties) && c.properties.length===c.rarity &&
    c.properties.every(p=>typeof p?.id==='string' && Object.hasOwn(marks,p.id) &&
      Number.isInteger(p.value) && p.value>=1 && p.value<=3) &&
    new Set(c.properties.map(p=>p.id)).size===c.rarity;
}
export function relicDescription(c) {
  if(!isRelic(c))return '';
  return c.rarity?'Клейма · '+c.properties.map(p=>marks[p.id]+' ×'+p.value).join(', '):'Без клейма';
}

function specimen(seed,room,index) {
  // Keep one kind first and shuffle the other two, avoiding repeats across triples.
  const first=hash(seed,room,60)%3;
  const offset=hash(seed,room,Math.floor(index/3))%2?1:2;
  const item=kind(room,(first+index%3*offset)%3);
  const roll=hash(seed^0x6000,room,index);
  const rarity=roll%4, pool=Object.keys(marks), properties=[];
  for(let i=0;i<rarity;i++){
    const n=hash(roll,i,60);
    properties.push({id:pool.splice(n%pool.length,1)[0],value:1+(n>>>8)%3});
  }
  return {item,count:1,instanceId:'relic:'+room+':'+index,rarity,properties};
}

export function readableRelics(saved) {
  if(saved===undefined)return true;
  if(!saved || typeof saved!=='object' || Array.isArray(saved))return false;
  for(const room of Object.keys(saved)){
    const r=saved[room];
    if(!Object.hasOwn(collections,room) || !Number.isSafeInteger(r?.next) || r.next<=0)return false;
    for(const key of Object.keys(r)){
      if(key==='next')continue;
      if((key!=='1' && key!=='3') || !Number.isSafeInteger(r[key]) || r[key]<0 || r[key]>=r.next)return false;
    }
    if(r[1]!==undefined && r[1]===r[3])return false;
  }
  return true;
}

export function restoreRelics(saved) {
  const result={};
  for(const room of Object.keys(collections)){
    const record=saved?.[room];
    if(!Number.isSafeInteger(record?.next) || record.next<=0)continue;
    const copy={next:record.next};
    for(const i of [1,3]){
      const n=record[i];
      if(Number.isSafeInteger(n) && n>=0 && n<copy.next && n!==copy[1])copy[i]=n;
    }
    result[room]=copy;
  }
  return result;
}

export function hasRelic(s,i) {
  return (i===1 || i===3) && Object.hasOwn(collections,s.portal.room) && !(s.relicTaken & (1<<i));
}

export function collectRelic(g,s,i) {
  if(!hasRelic(s,i))return;
  const room=s.portal.room;
  const record=g.relics[room]??={next:0};
  // A restored counter or reservation may predate a collected instance.
  const owned=new Set();
  function remember(cell) {
    if(cell?.instanceId)owned.add(cell.instanceId);
  }
  g.pack.cells.forEach(remember);
  for(const chest of g.chests)chest.slots.forEach(remember);
  for(const d of g.decor)remember(d.display);
  const occupied=index=>owned.has('relic:'+room+':'+index);
  // Reserve the index even if the other node is collected first on a later visit.
  if(record[i]===undefined || occupied(record[i])){
    while(record.next<Number.MAX_SAFE_INTEGER && occupied(record.next))record.next++;
    if(record.next===Number.MAX_SAFE_INTEGER)return;
    record[i]=record.next++;
  }
  const slot=g.pack.cells.indexOf(null);
  if(slot<0)return 'Рюкзак полон · E забрать позже';
  const c=specimen(g.mapSpec.seed,room,record[i]);
  g.pack.cells[slot]=c;
  delete record[i];
  s.relicTaken=(s.relicTaken??0)|(1<<i);
  g.sounds.push('loot');
  return '+ '+relicNames[c.item];
}
