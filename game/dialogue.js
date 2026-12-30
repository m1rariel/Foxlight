import { chapters, evidence, residentName, yardPeople } from './resident-journal.js';
import { settleResidents } from './residents.js';
import { villageSeller } from './village-trade.js';
import { yardSites } from './yard-discovery.js';

const services={
  tailor:'Примерить шарф',merchant:'Торговать',architect:'Чертежи',
  farmer:'Рецепт супа',herbalist:'Отдать ягоду',villager:'О маяке',dyer:'О краске',
  carpenter:'О заборе',baker:'Показать яблоко',picker:'Показать гриб',gardener:'Показать мяту',
};
const errands={
  R154:'Поверни стрелку слева от старика.',R038:'Встряхни куст справа от красильщика.',
  R129:'Собери урожай и спроси про суп (S).',R124:'Отдай травнику ягоду (S).',
  R125:'Покажи мяту у чаши слева от травника.',R150:'Поставь верстак и спроси про забор (S).',
  R155:'Поставь верстак и выровняй скамью справа от плотника.',
  R130:'Покажи яблоко пекарю (S).',R132:'Выложи лапку из ягод справа от пекаря.',
  R133:'Покажи мяту садовнику (S).',R158:'Собери урожай и расправь цветы справа от садовника.',
  R131:'Покажи гриб грибнику (S).',
};
function remaining(g,person) {
  if(!person)return '';
  if(!person.reward)return g.scarfGift?'':'Выбери шарф у портного (S).';
  return errands[person.reward.split(' ').find(id=>!g.knownRecipes.has(id))]??'';
}
function location(g,role,person) {
  const site=person?.site ?? g.recipeSites[role] ?? g.workshopSites.find(s=>s.item===role) ??
    villageSeller(g,role) ?? yardSites(g).find(s=>yardPeople[s.id]===role);
  if(!site)return 'Лисья долина';
  const zone=g.map.biomeAt?.(site.x,site.y-1);
  const place={mushroom:'Грибной лес',frost:'Морозные вершины',jungle:'Джунгли',desert:'Пустыня'}[zone]??'Лисья долина';
  return (role==='merchant'?'Нечётные дни 06–20':place)+' · X '+site.x;
}

export function dialogueView(g,app) {
  const book=app.mode==='resident-book',talk=book?null:app.talk;
  const known=Object.keys(g.residentJournal),index=app.residentIndex??0,count=known.length;
  const role=book?known[index]:talk.role;
  if(!role)return {name:'Жители',count,index,title:'Первая встреча',
    speech:'Заговори с жителем через E. Здесь появятся его история, просьба и место встречи.',
    objective:'Осмотрись в долине и отправляйся за её пределы.'};
  const row=g.residentJournal[role],list=chapters(g,role),total=list.length;
  const person=g.residents?.find(p=>p.role===role),extra=remaining(g,person);
  const done=row.step===total;
  const serviceId={herbalist:'R124',farmer:'R129',picker:'R131',gardener:'R133',baker:'R130'}[role];
  const view={role,name:residentName(role),location:location(g,role,person),count,index,total,
    done:done && !extra,step:Math.min(row.step+1,total),notice:talk?.notice,
    service:book || talk.moved || g.knownRecipes.has(serviceId)?null:services[role]};
  const message=talk?.greetings[0];
  if(message)return {...view,title:'Ответ для друга',speech:message.line,
    objective:'Вернись к отправителю · '+residentName(message.sender),primary:'Дальше'};
  if(talk?.reply)return {...view,title:list[row.step-1][0],speech:talk.reply,step:row.step,
    objective:talk.moved?'Теперь ищи меня в Лисьей долине!':done?extra:'Просьба выполнена.',
    primary:done?null:'Дальше'};
  if(done)return {...view,title:extra?'Перед переездом':'До новой встречи',speech:list[total-1][3],
    objective:extra||'Все просьбы выполнены.'};
  const [title,speech,goal]=list[row.step],{objective,ready}=evidence(g,goal,row);
  return {...view,title,speech,objective,
    progress:!row.accepted?'Просьба ещё не принята':ready?'Можно завершить у жителя':'В работе',
    choices:row.accepted?goal.choices:null,
    primary:!row.accepted?'Взять задание':ready?'Завершить':null};
}

export function dialogueAction(g,app,id) {
  const talk=app.talk,role=talk.role,row=g.residentJournal[role];
  const view=dialogueView(g,app);
  if(id==='talk-main' && view.primary) {
    if(talk.greetings.length)return talk.greetings.shift();
    if(talk.reply)return delete talk.reply;
    if(!row.accepted) {
      row.accepted=true;
      if(chapters(g,role)[row.step][2].route)g.trails.push(role);
      return;
    }
  } else if(view.choices && /^talk-answer:[012]$/.test(id)) {
    if(Number(id.at(-1))!==chapters(g,role)[row.step][2].answer) {
      talk.notice='Не совсем. Попробуй ещё раз.';
      return;
    }
  } else return;
  talk.notice='';
  talk.reply=chapters(g,role)[row.step][3];
  row.step++;
  row.accepted=false;
  row.marks=0;
  talk.moved=!!settleResidents(g);
}
