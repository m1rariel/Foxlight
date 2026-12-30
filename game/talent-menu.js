import { remainingSeconds } from './countdown.js';
import { level, points } from './level.js';
import { talents, ranks, hasTalent } from './talents.js';
import { characterFor } from './characters.js';
import { text } from './type.js';

export const paths = {
  fox:[
    ['Огонёк добавляет 1 урон раз в 2 с','Огонёк гасит 10 урона раз в 3 с'],
    ['Двойники на обоих концах рывка','Повтори рывок за 2 с для обмена'],
    ['Дух 8 с · скорость +25%, урон +30%','Дух лисы на 8 с · три удара по 2'],
  ],
  cat:[
    ['Держись за стену без клавиши 1,5 с','Отскок от стены на блок дальше'],
    ['Теневая походка длится 5 с','Удар из тени вернёт 1 выносливость'],
    ['В Теневой походке скачок на 6 блоков','Две копии на 3 с · по 30% взмаха'],
  ],
  wolf:[
    ['Ярость держится на 0,5 с дольше','Ответ за 2 с даёт ещё 1 ярость'],
    ['Призраки остаются на 10 с','Стая бьёт последнюю цель 3 с'],
    ['8 с · атаки +20%, ярость не убывает','Зов за 10 с · четыре духа по 65%'],
  ],
  rabbit:[
    ['Почувствуй две руды до 8 блоков','Видно движение за стеной 1,5 с'],
    ['Подкоп на 3 блока вместо 2','Проверь путь перед подкопом'],
    ['После удара гравитация -35% на 5 с','После удара голем бьёт дважды за 8 с'],
  ],
  raccoon:[
    ['Направление к тайнику до 12 блоков','Видна добыча из старого стола'],
    ['Сложи такие же стопки через R','Выбирай из двух сундуков по R'],
    ['Прыжок за 20 с после победы над слизнем','За 10 с до 5 стопок из сумки в сундук'],
  ],
};

export function talentMenu(b,app,g,panel,button) {
  const x=Math.floor(b.w/2),y=Math.floor((b.h-288)/2);
  const hero=characterFor(g.h.species), gold='ffd38d', dim='c4a69e', green='a5f5bf';
  b.shade(0,0,b.w,b.h,'150f25',.7);
  panel(b,x-248,y+5,496,276);
  text(b,hero.name+'  ·  Уровень '+level(g)+'  ·  Очки талантов '+points(g),x,y+17,gold,.5);
  function option(id,left,top,title,desc,active,owned) {
    const selected=app.talentPick===id;
    if (active) button(b,app,id,left,top,232,32,'thin');
    else b.r(left,top,232,32,'302238');
    const hover=active && app.px>=left && app.px<left+232 && app.py>=top && app.py<top+32;
    if (selected || hover) b.r(left+4,top+3,224,26,selected?'704333':'543142');
    text(b,title,left+116,top+6,owned?green:active?gold:dim,.5);
    text(b,desc,left+116,top+18,active||owned?'fff2c5':dim,.5);
  }
  Object.entries(talents).forEach(([id,[name,desc]],i)=>{
    const owned=hasTalent(g.h,id), locked=id==='glow' && !g.knowsSpark;
    const cost=owned?'изучено':locked?'1 очко · нужна Искра':'1 очко';
    option('learn:'+id,x-235+i%2*238,y+32+Math.floor(i/2)*35,name+' · '+cost,desc,!owned&&!locked&&points(g)>0,owned);
  });
  text(b,'Способности героя  ·  Один выбор навсегда на каждом рубеже',x,y+108,gold,.5);
  ranks.forEach((rank,i)=>paths[hero.id][i].forEach((desc,j)=>{
    const side=j?'b':'a', pick=g.h.choices[rank], owned=pick===side;
    const state=owned?'выбрано':pick?'закрыто':level(g)<rank?'пока закрыто':'бесплатно';
    option('path:'+rank+':'+side,x-235+j*238,y+122+i*35,'Ур. '+rank+' · '+state,desc,!pick&&level(g)>=rank,owned);
  }));
  const wait=remainingSeconds(g.ultimateCooldown);
  text(b,'Ур. 30  ·  Enter в мире  ·  '+(wait?'Осталось '+wait+' с':'Восстановление 30 с'),x,y+231,dim,.5);
  const back=button(b,app,'quest',x-166,y+245,130,26);
  text(b,'Назад  Q',x-101,y+254,back,.5);
  if (app.talentPick) {
    const color=button(b,app,'learn-confirm',x-28,y+245,194,26);
    text(b,app.talentPick.startsWith('path:')?'Выбрать навсегда':'Купить за 1 очко',x+69,y+254,color,.5);
  } else text(b,'Выбери доступный талант',x+69,y+254,dim,.5);
}
