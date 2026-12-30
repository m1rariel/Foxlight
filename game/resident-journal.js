import { stories } from './resident-stories.js';
import { minutesAt } from './calendar.js';
import { BEACON, beds } from './valley.js';
import { CELL } from './grid.js';
import { stockCount } from './stock.js';
import { itemName } from './inventory.js';
import { modelComplete } from './village.js';

export const roles=Object.keys(stories);
export const residentName=role=>stories[role][0];
export const yardPeople={R130:'baker',R131:'picker',R133:'gardener'};
export function speaker(target) {
  if(!target)return;
  if(target.type==='villageTrade' || target.type==='resident')return target.entity.role;
  if(target.type==='yard')return yardPeople[target.entity.id];
  if(target.type==='workshop')return ['farmer','herbalist'].includes(target.entity.item)?target.entity.item:null;
  if(['villager','dyer','carpenter','tailor'].includes(target.type))return target.type;
}

export function originalDone(g,person) {
  return person.reward ? person.reward.split(' ').every(id=>g.knownRecipes.has(id)) : !!g.scarfGift;
}

// Early maps lack some biomes, benches and ingredients. Only offer reachable chapters.
export function chapters(g,role) {
  const all=stories[role][1];
  if(g.mapSpec?.generatorVersion>=7 && g.workshopSites.some(s=>s.item==='mintSeeds'))return all;
  return all.filter(([, ,q])=>{
    if(q.choices)return true;
    if(q.contact)return q.contact!=='picker'||!!g.recipeSites.picker;
    if(q.route)return q.route.every(id=>['fire','beacon','east','west','beds','nightBeacon'].includes(id));
    if(q.items)return Object.keys(q.items).every(item=>['plank','wood','paint','sign','nail','fiber','mushroom'].includes(item));
    return ['note','rows','paint','scarf','camp','baking','bench'].includes(q.key);
  });
}

export function restoreJournal(g,save) {
  g.residentJournal={};
  g.trails=[];
  const data=save?.residentJournal;
  for(const role of roles) {
    const row=data?.[role];
    if(!row || !Number.isInteger(row.step))continue;
    const list=chapters(g,role);
    if(row.step<0 || row.step>list.length)continue;
    const goal=list[row.step]?.[2];
    const accepted=!!goal && row.accepted===true;
    const max=goal?.route?.length??(goal?.contact?1:0);
    const marks=accepted && Number.isInteger(row.marks) && row.marks>=0 && row.marks<=max ? row.marks : 0;
    g.residentJournal[role]={step:row.step,accepted,marks};
    if(accepted && goal.route && marks<max)g.trails.push(role);
  }
  g.legacyResidents=new Set();
  for(const p of g.residents??[]) {
    if(originalDone(g,p) && save && (data===undefined ||
        (Array.isArray(save.settledBeforeJournal) && save.settledBeforeJournal.includes(p.role))))
      g.legacyResidents.add(p.role);
  }
}
export function journalDelta(g) {
  const residentJournal={};
  for(const [role,row] of Object.entries(g.residentJournal))residentJournal[role]={...row};
  return {residentJournal,...(g.legacyResidents.size?{settledBeforeJournal:[...g.legacyResidents]}:{})};
}

export const finished=(g,role)=>g.residentJournal[role]?.step===chapters(g,role).length;
export function meet(g,role) {
  g.residentJournal[role]??={step:0,marks:0,accepted:false};
  const greetings=[];
  for(const [sender,row] of Object.entries(g.residentJournal)) {
    if(!row.accepted || row.marks)continue;
    const goal=chapters(g,sender)[row.step][2];
    if(goal.contact===role) {
      row.marks=1;
      greetings.push({sender,line:goal.line});
    }
  }
  return greetings;
}

const places={
  fire:'Костёр справа от дома',west:'Западный костёр долины',east:'Первый костёр за маяком',
  beds:'Грядки у дома',beacon:'Маяк',nightBeacon:'Горящий маяк ночью (20–05)',
  model:'Мастерская за маяком',mintSeeds:'Берег с семенами мяты',
  dawnMint:'Мятный берег на рассвете (05–08)',
  nightForest:'Грибной лес ночью (20–05)',mushroom:'Грибной лес',desert:'Пустыня',jungle:'Джунгли',
  scarfFrost:'Морозные вершины в шарфе',scarfForest:'Грибной лес в шарфе',
};
function reached(g,id) {
  const {x,y}=g.h;
  const near=u=>Math.abs(x-u)<=32 && Math.abs(y-g.map.ground(u))<=40;
  const minute=minutesAt(g.clock)%1440;
  const night=minute>=1200 || minute<300;
  switch(id) {
    case 'west':return near(g.fires[0]);
    case 'fire':return near(g.fires[1]);
    case 'east':return near(g.fires[2]);
    case 'beacon':return near(BEACON);
    case 'nightBeacon':return g.lit && night && near(BEACON);
    case 'beds':return near(beds[1]);
    case 'model':return near(g.recipeSites.abandoned.x);
    case 'dawnMint':
    case 'mintSeeds':return (id==='mintSeeds'||minute>=300 && minute<480) &&
      g.workshopSites.some(s=>s.item==='mintSeeds' && near(s.x));
  }
  const zone=g.map.biomeAt?.(x,y-1);
  if(id==='nightForest')return night && zone==='mushroom';
  if(id==='scarfForest'||id==='scarfFrost')return g.h.cosmeticScarf && zone===(id==='scarfForest'?'mushroom':'frost');
  return zone===id;
}
export function followTrails(g) {
  if(!g.trails.length || g.expedition || g.noclip || g.fallen || g.respawn>0 || g.h.hp<=0)return;
  for(let i=g.trails.length-1;i>=0;i--) {
    const role=g.trails[i],row=g.residentJournal[role];
    const {route}=chapters(g,role)[row.step][2];
    if(!reached(g,route[row.marks]))continue;
    row.marks++;
    if(row.marks===route.length)g.trails.splice(i,1);
    if(!g.toastTime || g.toastTime<=0) {
      g.toast=residentName(role)+' · '+row.marks+' / '+route.length+'\n'+
        (places[route[row.marks]]??'Вернись к жителю');
      g.toastTime=3;
    }
  }
}
function hasProof(g,key) {
  const placed=item=>g.decor.some(d=>d.item===item);
  const knows=(...ids)=>ids.every(id=>g.knownRecipes.has(id));
  switch(key) {
    case 'note':return g.keeperNoteRead;
    case 'rows':return g.crops.every(age=>age>=0);
    case 'scarf':return !!g.scarfGift && g.scarfGift===g.h.cosmeticScarf;
    case 'model':return modelComplete(g);
    case 'paint':return g.finishes.size>0;
    case 'herbs':return knows('R124','R125');
    case 'garden':return knows('R133','R158');
    case 'baking':return knows('R130','R132');
    case 'home':return placed('table') && placed('bed');
    case 'pie':return placed('table') && stockCount(g,'berryPie')>0;
    case 'camp':return g.decor.some(d=>d.item==='torch' && (
      g.fires.some(x=>Math.hypot(x-d.x-8,g.map.ground(x)-d.y-CELL)<=4*CELL) ||
      g.decor.some(f=>f.item==='campfire' && Math.hypot(f.x-d.x,f.y-d.y)<=4*CELL)));
    case 'bench':case 'curtains':case 'flowerBox':case 'carpet':
      return placed(key) || stockCount(g,key)>0;
    default:return false;
  }
}
export function evidence(g,goal,row) {
  if(goal.choices)return {objective:'Выбери один из трёх ответов.'};
  if(goal.items) {
    const entries=Object.entries(goal.items);
    const ready=entries.every(([id,n])=>stockCount(g,id)>=n);
    const list=entries.map(([id,n])=>itemName(id)+' '+Math.min(stockCount(g,id),n)+'/'+n);
    return {ready,objective:'Покажи из рюкзака · '+list.join(' · ')+' (вещи останутся у тебя)'};
  }
  if(goal.route) {
    const done=row.marks===goal.route.length;
    return {ready:done,objective:done?'Маршрут пройден. Вернись к жителю.':
      'Путь '+(row.marks+1)+'/'+goal.route.length+' · '+places[goal.route[row.marks]]};
  }
  if(goal.contact)return {ready:row.marks===1,objective:row.marks?goal.line:
    'Поговори с другим жителем · '+residentName(goal.contact)};
  return {ready:hasProof(g,goal.key),objective:goal.label};
}
