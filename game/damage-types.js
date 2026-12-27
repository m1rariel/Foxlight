// #208. The poison carried by an arrow is separate from its physical impact.
const rates = {
  frog: {poison:75},
  doll: {poison:75,fire:125},
  leech: {fire:125},
  dragonfly: {cold:125},
  crab: {slash:75},
};

// Store hundredths on the target so switching types cannot spend another
// source's fraction. Resolve armor and elite protection afterwards.
export function typedDamage(m,power,type) {
  const rate=rates[m.id]?.[type];
  if(!rate || !power)return power;
  const carry=m.damageRemainders??={};
  const total=power*rate+(carry[type]??0);
  const damage=Math.round(total/100);
  carry[type]=total-100*damage;
  return damage;
}

export function damageRemainders(id,raw) {
  if(!raw || !Object.hasOwn(rates,id))return;
  const result={};
  for(const key of Object.keys(rates[id])) {
    const n=raw[key];
    if(Number.isInteger(n) && n>=-50 && n<50 && n!==0 && n%25===0)result[key]=n;
  }
  if(Object.keys(result).length)return result;
}
