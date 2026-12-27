import { learnRecipe } from './recipe-discovery.js';
import { blocked } from './terrain.js';

export function villageTargets(g, candidate) {
  const {dyer,villager} = g.recipeSites;
  function offer(type,site,dx,label) {
    const x=site.x+dx, y=site.y;
    if (Math.abs(g.h.x-x)>16 || Math.abs(g.h.y-y)>12 || blocked(g,x,y,4,12)) return;
    candidate(type,x,y,16,{label},3);
  }
  offer('dyer',dyer,0,'Поговорить с красильщиком');
  if (!g.knownRecipes.has('R038')) offer('dyeBush',dyer,14,'Встряхнуть куст у полотна');
  offer('villager',villager,0,'Поговорить со стариком');
  if (!g.knownRecipes.has('R154')) offer('waypost',villager,-10,'Повернуть стрелку к дому');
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
      if (!g.knownRecipes.has('R154')) return 'Покрасил стрелки и забыл, какая ведёт домой…';
      return 'Теперь и я дорогу домой найду!';
    case 'waypost':
      reveal('villager',['R154']);
      return 'Теперь и я дорогу найду! Изучена табличка';
  }
}
