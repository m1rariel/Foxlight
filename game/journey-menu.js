import { text } from './type.js';
import { activities, duration, fullJourney, total } from './journey.js';

const labels=['Приключения','Ферма и поселение','Без отметки'];
export function journeyMenu(b,app,g,panel,button) {
  const j=g.journey,x=Math.floor(b.w/2),y=Math.floor(b.h/2);
  const gold='ffd38d',mint='a5f5bf',cream='fff2c5';
  const line=(s,dy,c=cream)=>text(b,s,x,y+dy,c,.5);
  b.shade(0,0,b.w,b.h,'150f25',.72);
  panel(b,x-197,y-128,394,256);
  line('Журнал времени  ·  '+duration(total(j)),-114,gold);
  line('Выбери цель занятия до возвращения в игру',-96);
  for(const [i,key] of activities.entries()) {
    const top=y-81+i*29;
    const c=button(b,app,'activity:'+key,x-170,top,340,26);
    text(b,labels[i],x-156,top+9,j.activity===key?mint:c);
    if(j.activity===key)text(b,'выбрано',x+55,top+9,mint,1);
    text(b,duration(j[key]),x+156,top+9,c,1);
  }
  const count=kind=>Object.keys(j.marks).filter(k=>k.startsWith(kind+':')).length;
  line('Биомы '+count('visit')+'/8   Подземелья '+count('room')+'/12   Порталы '+count('portal')+'/5',14);
  line('Мини-боссы '+count('mini')+'/8   Боссы '+count('boss')+'/8   Повторы '+count('again')+'/8',29);
  const at=m=>m?duration(total(m)):'—';
  line('Сюжет '+at(j.marks.finale)+'   Полный путь '+at(fullJourney(j)),50,gold);
  line(j.assisted?'Был включён свободный полёт или изменён шаг':'Паузы и меню не входят во время игры',69);
  const back=button(b,app,'quest',x-78,y+87,156,26);
  line('Назад  Q',96,back);
}
