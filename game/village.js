import { elderClue } from './story.js';
import { learnRecipe } from './recipe-discovery.js';
import { blocked } from './terrain.js';

const plans = ['R136','R137','R138','R139','R152','R171'];

export const modelComplete = g => plans.every(id=>g.knownRecipes.has(id));

export function villageTargets(g, candidate) {
  const {dyer,villager,abandoned} = g.recipeSites;
  function offer(type,site,dx,label) {
    const x=site.x+dx, y=site.y;
    if (Math.abs(g.h.x-x)>16 || Math.abs(g.h.y-y)>12 || blocked(g,x,y,4,12)) return;
    candidate(type,x,y,16,{label},3);
  }
  offer('dyer',dyer,0,'Поговорить с красильщиком');
  if (!g.knownRecipes.has('R038')) offer('dyeBush',dyer,14,'Встряхнуть куст у полотна');
  offer('villager',villager,0,'Поговорить со стариком');
  if (!g.knownRecipes.has('R154')) offer('waypost',villager,-10,'Повернуть стрелку к дому');
  if (!abandoned) return;
  const done=modelComplete(g);
  if (!done && !g.modelLadder) offer('modelLadder',abandoned,-14,'Поднять крошечную лесенку');
  offer('abandoned',abandoned,10,done?'Прочитать записку':g.modelLadder?'Приставить лесенку':'Осмотреть домик');
}

export function visitVillage(g,type) {
  function reveal(kind,ids) {
    for (const id of ids) learnRecipe(g,id);
    g.villageFx={type:kind,start:g.t};
  }
  switch(type) {
    case 'dyer':
      return g.knownRecipes.has('R038')?'Красильщик · Две ягоды и уголь на верстаке':'Третий день ищу красный… А что там за куст?';
    case 'dyeBush':
      reveal('dyer',['R038']);
      return 'Стой! Не оттирай! Вот он, мой красный!';
    case 'villager':
      if (!g.knownRecipes.has('R154')) return elderClue+'\nПокрасил стрелки и забыл, какая ведёт домой…';
      const route=g.recipeSites.abandoned?'За вторым костром на востоке — наша мастерская':'Теперь и я дорогу домой найду!';
      return elderClue+'\n'+route;
    case 'waypost':
      reveal('villager',['R154']);
      return 'Теперь и я дорогу найду! Изучена табличка';
    case 'modelLadder':
      g.modelLadder=true;
      return 'Такая крошечная… Как раз для домика на столе';
    case 'abandoned':
      if (modelComplete(g)) return '«Окна пониже. Малыши хотят видеть снег»';
      if (!g.modelLadder) return '«Папа, ты забыл лестницу! Как я попаду наверх?»';
      g.modelLadder=false;
      reveal('abandoned',plans);
      return 'Под крышей шесть чертежей! «Теперь как дома»';
  }
}
