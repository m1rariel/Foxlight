const colors = {
  normal: 'fff7e2', critical: 'ffce52', hero: 'ff665f',
  heal: '91ffc0', armor: 'acb4c1', periodic: 'cc91ff',
};

export function combatNumber(g,x,y,amount,kind='normal') {
  const list=g.texts;
  const str=amount ? (kind==='heal'?'+':'-')+amount : 'Блок';
  list?.push({x,y,str,col:colors[kind],life:.84,combat:true});
}

export function heroNumber(g,amount,kind='hero') {
  const p=g.h;
  if(amount>0)combatNumber(g,p.x-16*(g.h.face||1),p.y-50,amount,kind);
}
