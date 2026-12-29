import { ancientItem, isAncient } from './ancient-items.js';

// The recipe number is stable across saves, languages and discovery order.
const metals=['copper','bronze','iron','steel','deepAlloy'];
const labels=['медь','бронза','железо','сталь','глубинный сплав'];
const stations=['workbench','workbench','anvil','anvil','forge'];
const armor=[
  [2,3,1,2,1,1],
  [3,5,2,3,2,1],
  [4,7,2,4,3,2],
  [5,9,3,5,3,3],
  [6,11,4,6,4,3],
];
const types=[
  [39,[
    ['sword','Меч',3,{wood:1},0],['shield','Щит',2,{plank:3}],
    ['spear','Копьё',2,{wood:3},0],['dagger','Кинжал',1,{thread:1},0],
  ]],
  [59,[
    ['pickaxe','Кирка',3,{wood:2},1],['axe','Топор',3,{wood:1},2],
    ['hammer','Молот',2,{wood:2},1],['shovel','Лопата',1,{wood:2},1],
  ]],
  [79,[
    ['head','Шлем',2,{cloth:1}],['body','Нагрудник',4,{cloth:2}],
    ['gloves','Перчатки',1,{thread:1}],['legs','Поножи',3,{cloth:1}],
    ['feet','Сапоги',2,{thread:2}],['cloak','Плащ',1,{cloth:3}],
  ]],
];
export const series=Object.create(null);
function register(n,data) {
  const id='R'+String(n).padStart(3,'0'), item='gear'+id;
  series[item]={id,item,...data};
}
for (const [base,parts] of types) {
  metals.forEach((metal,tier)=>parts.forEach(([kind,label,count,extra,tool],i)=>{
    const defense=base===79?armor[tier][i]:0;
    const effect=defense?'Защита +'+defense : kind==='shield'?'-'+(tier+1)*10+'% толчок':
      base===59?'Время '+(100-tier*5)+'%':'Урон '+Math.round((100+10*tier)*(kind==='dagger'?.8:1))+'%';
    const slot=defense?kind:kind==='shield'?'offHand':'mainHand';
    register(base+tier*parts.length+i,{kind,tier,metal,name:label+' · '+labels[tier],
      slots:[slot],effect,defense,tool,station:stations[tier],costs:{[metal]:count,...extra}});
  }));
}

const jewels=[
  ['ring','silver',['ring1','ring2'],[null,'Кольцо росы',null,'Кольцо скалы','Кольцо ветра']],
  ['amulet','gold',['amulet'],['Амулет ягод','Амулет прилива','Амулет путника','Амулет утёса','Амулет неба']],
  ['accessory','cloth',['accessory1','accessory2','accessory3'],['Брошь',null,'Пояс','Пряжка',null]],
];
jewels.forEach(([kind,base,slots,names],row)=>names.forEach((name,tier)=>{
  if (!name) return; // R109, R111, R120 and R123 retain their original item IDs.
  const n=109+5*row+tier;
  const stat=['hp','mana','stamina','defense','walk'][tier];
  const metal=['copper','lens','bronze','steel','cobalt'][tier];
  const value=[115,116,121].includes(n)?2:stat==='defense'?1:5;
  register(n,{kind,tier,metal,name,slots,stat,value,defense:stat==='defense'?value:0,
    effect:'+'+value+[' HP',' маны',' вын.',' защиты','% ходьба'][tier],
    station:'jeweler',costs:{[base]:1,[metal]:tier===0?2:1}});
}));
Object.freeze(series);

export function activeWeapon(h) {
  return h.offHandTool ? undefined : h.seriesWeapon;
}

export function syncSeries(g) {
  for (const [slot,id] of Object.entries(g.gear)) {
    if (series[id] && !g.pack.cells.some(c=>c?.item===id && c.count>0)) delete g.gear[slot];
  }
  const ancient=ancientItem(g.gear.mainHand);
  const specimen=ancient && g.pack.cells.find(c=>c?.item===ancient.item && isAncient(c) &&
    (g.equippedAncientId===undefined || c.instanceId===g.equippedAncientId));
  if(specimen)g.equippedAncientId=specimen.instanceId;
  else {
    if(ancient)delete g.gear.mainHand;
    delete g.equippedAncientId;
  }
  const main=specimen?ancient:series[g.gear.mainHand],off=series[g.gear.offHand];
  const h=g.h;
  if(g.ancient && h.seriesWeapon!==main) {
    delete g.ancient.strokes;
    delete g.ancient.mark;
  }
  if(h.offHandTool!==g.gear.offHand || !main) delete h.offHandTool;
  if(main?.tool===0) h.seriesWeapon=main;
  else delete h.seriesWeapon;
  if(main?.tool>0) h.seriesTool=main;
  else delete h.seriesTool;
  if(off?.kind==='shield') h.seriesShield=off;
  else delete h.seriesShield;
}
