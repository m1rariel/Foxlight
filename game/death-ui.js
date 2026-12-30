import { text } from './type.js';

export function drawDeath(b,app,panel,button) {
  const x=Math.floor(b.w/2),y=Math.floor(b.h/2);
  b.shade(0,0,b.w,b.h,'1d1428',.8);
  panel(b,x-150,y-56,300,112);
  text(b,'Герой погиб навсегда',x,y-39,'ffb38d',.5,2);
  if (!app.persistence) text(b,app.saveConflict?'Файл мира изменён · гибель не записана':'Не удалось записать гибель · повтор записи',x,y-10,'ffb38d',.5);
  if(app.managed) {
    const color=button(b,app,'worlds',x-70,y+12,140,22);
    text(b,'В главное меню',x,y+20,color,.5);
    return;
  }
  const worlds=button(b,app,'worlds',x-132,y+12,124,22);
  const next=button(b,app,'new',x+8,y+12,124,22);
  text(b,'Миры',x-70,y+20,worlds,.5);
  text(b,'Новый герой',x+70,y+20,next,.5);
}
