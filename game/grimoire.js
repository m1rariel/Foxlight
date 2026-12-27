import { trials, trialHint } from './spirit-trials.js';
import { workbenchInRange } from './craft.js';
import { stockCount, stockPlan } from './stock.js';
import { syncInventory } from './inventory.js';
import { levelFor } from './professions.js';
import { text, width } from './type.js';

const costs = [{item:'crystal',count:2}, {item:'ice',count:1}];
const cream='fff1c8', amber='ffcb62', mint='a4e6cc', muted='d3aa90';
const advanced = [
  {id:'summon',flag:'knowsSummon',name:'Дух',keys:'Y призвать / следовать · T атаковать',effect:'20 с · 2 маны',costs:[{item:'crystal',count:2},{item:'fiber',count:2}]},
  {id:'barrier',flag:'knowsBarrier',name:'Барьер',keys:'U · 5 с · урон -50% · 2 маны',costs:[{item:'crystal',count:2}]},
  {id:'heal',flag:'knowsHeal',name:'Лечение',keys:'O · +30 здоровья · 2 маны',costs:[{item:'crystal',count:2}]},
  {id:'wind',flag:'knowsWind',name:'Вихрь',keys:'[ · Воздух: отбрасывание · 2 маны',costs:[{item:'crystal',count:2},{item:'fiber',count:2}]},
  {id:'earth',flag:'knowsEarth',name:'Каменные шипы',keys:'] · Земля: преграда · 2 маны',costs:[{item:'crystal',count:2},{item:'stone',count:4}]},
];

function advancedProgress(g,spell) {
  const station=(g.stations ?? []).some(s=>s.item==='enchanting' && workbenchInRange(g,s));
  const learned=g[spell.flag]===true;
  const materials=spell.costs.map(m=>({...m,have:stockCount(g,m.item)}));
  const ready=!!(!learned && g.knowsIce && g.grimoire && station && materials.every(m=>m.have>=m.count));
  return {station,learned,materials,ready};
}

export function learnAdvanced(g,id) {
  const spell=advanced.find(s=>s.id===id);
  if (!spell || !advancedProgress(g,spell).ready) return false;
  const draft=stockPlan(g,spell.costs,[]);
  if (!draft) return false;
  g.pack=draft;
  syncInventory(g);
  g[spell.flag]=true;
  return true;
}

export function iceProgress(g) {
  const hits = Math.max(0, Math.min(10, Number.isFinite(g.sparkHits) ? Math.floor(g.sparkHits) : 0));
  const level = levelFor(g.professions?.magic?.xp);
  const altar = g.knownRecipes?.has('R010') === true;
  const stations = (g.stations ?? []).filter(s=>s.item==='enchanting');
  const station = stations.some(s=>workbenchInRange(g,s));
  const materials = costs.map(({item,count})=>({item,count,have:stockCount(g,item)}));
  const learned = g.knowsIce === true;
  const prepared = !!(g.knowsSpark && g.grimoire && hits>=10 && level>=2 && altar && materials.every(m=>m.have>=m.count));
  const ready = !learned && prepared && station;
  let hint;
  if (learned) hint='Изучено. Закрой книгу и нажми I: копьё летит к курсору.';
  else if (!g.knowsSpark) hint='Зажги первый маяк и изучи Искру.';
  else if (!g.grimoire) hint='Обыщи руины в пустыне: там ждёт гримуар.';
  else if (hits<10 || level<2) hint='Попадай Искрой по врагам: K к курсору. Нужно 10 попаданий.';
  else if (!altar) hint='Исследуй алтарь в кристальных пещерах: подойди и нажми E.';
  else if (materials[0].have<2) hint='Собери кристаллы в кристальных пещерах: у залежи нажми E.';
  else if (materials[1].have<1) hint='Добудь лёд киркой в ледяных горах.';
  else if (!station && !stations.length) hint='Изготовь стол зачарования у верстака: 4 доски, 2 золота, 2 кристалла. Сохрани ещё 2 кристалла для копья.';
  else if (!station) hint='Подойди к столу зачарования и открой гримуар клавишей L.';
  else hint='Всё готово. Нажми «Изучить» за столом зачарования.';
  return {ready,prepared,learned,hits,level,altar,station,materials,hint};
}

export function learnIce(g) {
  if (!iceProgress(g).ready) return false;
  const draft = stockPlan(g,costs,[]);
  if (!draft) return false;
  g.pack = draft;
  syncInventory(g);
  g.knowsIce = true;
  return true;
}

function lines(str,maxWidth) {
  const result=[];
  let line='';
  for (const word of str.split(' ')) {
    const next=line ? line+' '+word : word;
    if (line && width(next)>maxWidth) { result.push(line); line=word; }
    else line=next;
  }
  if (line) result.push(line);
  return result;
}

export function drawGrimoire(b,g,app) {
  const x=Math.floor((b.w-480)/2), y=Math.floor((b.h-264)/2);
  b.shade(0,0,b.w,b.h,'170f24',0.76);
  b.r(x,y,480,264,'8a533c');
  b.r(x+1,y+1,478,262,'d88a4d');
  b.r(x+3,y+3,474,258,'302237');
  b.r(x+4,y+1,472,1,'ffce7e');
  text(b,'Гримуар',x+16,y+13,amber,0,2);
  const p=iceProgress(g);
  if (!p.learned && !app.trialPage) {
    text(b,'Ледяное копьё',x+16,y+39,cream);
    text(b,'Ледяной снаряд к курсору · 2 маны · I',x+16,y+53,muted);
  }
  function button(id,label,bx,by,w,enabled=true) {
    const hit={id,x:bx,y:by,w,h:22};
    app.hits.push(hit);
    const hot=app.px>=hit.x && app.px<hit.x+w && app.py>=hit.y && app.py<hit.y+hit.h;
    b.r(hit.x,hit.y,w,22,hot ? '8a533c' : '523143');
    b.r(hit.x+1,hit.y+1,w-2,20,'231a32');
    text(b,label,hit.x+w/2,hit.y+7,enabled ? (hot ? amber : cream) : muted,0.5);
  }
  if(g.trials && Object.keys(g.trials).length) {
    button('trial-page',app.trialPage?'Книга':'Духи',x+145,y+8,78);
    if(app.trialPage) {
      text(b,'У знака духа примени заклинание трижды. Вызов не нужен.',x+16,y+38,cream);
      text(b,'За столом зачарования открой усиление стихии.',x+16,y+51,muted);
      for(const [i,t] of trials.entries()){
        const s=g.trials[t.id],top=y+75+i*40;
        if(!s)continue;
        text(b,t.name+' · '+t.bonus+' +25%',x+16,top,t.color);
        text(b,trialHint(g,t),x+16,top+13,cream);
        const ready=s.casts===3 && !s.learned && p.station;
        button('master-'+t.id,s.learned?'Усилено':s.casts<3?'Испытание':p.station?'Усилить':'К столу',x+350,top,112,ready);
      }
      button('book-close','Закрыть · L',x+326,y+239,138);
      return;
    }
  }
  if (p.learned) {
    const cycle=Number.isInteger(g.magicCycle) && g.magicCycle>=0 && g.magicCycle<=2 ? g.magicCycle : 0;
    text(b,`Магия ${p.level}/10 · Цикл ${cycle}/3`,x+237,y+16,mint);
    text(b,'Огонь: Искра K · Вода: Ледяное копьё I',x+16,y+39,cream);
    text(b,'Воздух: Вихрь [ · Земля: Каменные шипы ]',x+16,y+51,cream);
    text(b,p.station ? 'Изучение: материалы и стол зачарования' : 'Для изучения подойди к столу зачарования',x+16,y+63,muted);
    for (let i=0;i<advanced.length;i++) {
      const spell=advanced[i], top=y+79+i*32, progress=advancedProgress(g,spell);
      text(b,spell.name+(spell.effect ? ' · '+spell.effect : ''),x+16,top,amber);
      text(b,spell.keys,x+16,top+10,cream);
      const labels={crystal:'Кристаллы',fiber:'Волокно',stone:'Камень'};
      const requirements=progress.materials.map(m=>`${labels[m.item]} ${m.have}/${m.count}`).join(' · ');
      text(b,progress.learned ? 'Изучено' : requirements,x+16,top+20,progress.learned ? mint : muted);
      button('learn-'+spell.id,progress.learned ? 'Изучено' : 'Изучить',x+350,top+3,112,progress.ready);
    }
    text(b,'С уровня 5: +1 мана за каждое 3-е заклинание',x+16,y+246,muted);
    button('book-close','Закрыть · L',x+326,y+239,138);
    return;
  }
  const rows=[
    [!!g.grimoire,'Гримуар: '+(g.grimoire ? 'найден' : 'руины в пустыне')],
    [p.level>=2 && p.hits>=10,`Магия: ${p.level}/2 · Попадания Искрой: ${p.hits}/10`],
    [p.altar,'Особое условие: алтарь '+(p.altar ? 'изучен' : 'в кристальных пещерах')],
    ...p.materials.map(m=>[m.have>=m.count,`${m.item==='crystal' ? 'Кристаллы' : 'Лёд'}: ${m.have}/${m.count}`]),
    [p.station,'Стол зачарования: '+(p.station ? 'рядом' : 'подойди или изготовь')],
  ];
  for (let i=0;i<rows.length;i++) {
    const [done,label]=rows[i];
    text(b,(done ? '+ ' : '- ')+label,x+16,y+76+i*16,done ? mint : muted);
  }
  b.r(x+15,y+174,450,1,'694451');
  const hint=lines(p.hint,446);
  for (let i=0;i<hint.length;i++) text(b,hint[i],x+16,y+184+i*12,cream);
  button('learn-ice','Изучить',x+16,y+231,148,p.ready);
  button('book-close','Закрыть · L',x+326,y+231,138);
}
