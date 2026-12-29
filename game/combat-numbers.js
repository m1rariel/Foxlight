const colors = {
  normal: 'fff7e2', critical: 'ffce52', hero: 'ff665f',
  heal: '91ffc0', armor: 'acb4c1', periodic: 'cc91ff',
};

export function combatNumber(g,x,y,amount,kind='normal') {
  const list=g.expedition ? (g.expedition.combatTexts??=[]) : g.texts;
  const str=amount ? (kind==='heal'?'+':'-')+amount : 'Блок';
  list?.push({x,y,str,col:colors[kind],life:.84,combat:true});
}

export function heroNumber(g,amount,kind='hero') {
  const p=g.expedition??g.h;
  if(amount>0)combatNumber(g,p.x-16*(g.h.face||1),p.y-50,amount,kind);
}

export function advanceTexts(list,dt) {
  for(const n of list) {
    n.y-=30*dt;
    n.life-=dt;
  }
  return list.filter(n=>n.life>0);
}
