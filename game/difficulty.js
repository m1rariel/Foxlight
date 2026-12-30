export const deathMaterialPercent=25;
export const labels=['Уютный','Обычный','Эксперт','Хардкор'];
export const presets=[
  {mode:0,hp:75,damage:50,wear:50,coins:0,items:0,permanent:false,special:false},
  {mode:1,hp:100,damage:100,wear:100,coins:25,items:0,permanent:false,special:false},
  {mode:2,hp:150,damage:150,wear:125,coins:50,items:1,permanent:false,special:true},
  {mode:3,hp:180,damage:200,wear:150,coins:100,items:2,permanent:true,special:true},
].map(p=>Object.freeze(p));
const ruleKeys=Object.keys(presets[0]);
const allowed=(key,value)=>presets.some(p=>p[key]===value);

// Missing settings use the original preset. An invalid saved override
// must not silently change the rules when the next autosave runs.
export function readableRules(raw){
  return raw===undefined || (raw!==null && typeof raw==='object' && !Array.isArray(raw) &&
    ruleKeys.every(key=>!Object.hasOwn(raw,key) || allowed(key,raw[key])));
}

export function rulesFor(raw){
  const base=presets[Number.isInteger(raw?.mode)?raw.mode:1]??presets[1];
  const rules={...base};
  for(const key of ruleKeys)
    if(allowed(key,raw?.[key]))rules[key]=raw[key];
  return rules;
}
export function changeRule(rules,key){
  if(!Object.hasOwn(presets[0],key) || key==='mode')return rules;
  const values=[...new Set(presets.map(p=>p[key]))];
  return {...rules,[key]:values[(values.indexOf(rules[key])+1)%values.length]};
}
export const enemyHealth=(g,base)=>Math.max(1,Math.round(base*(g?.rules?.hp??100)/100));
export const scaledDamage=(g,base)=>base*(g?.rules?.damage??100)/100;
export const enemyDamage=(g,base)=>base>0?Math.max(1,Math.round(scaledDamage(g,base))):0;
export const ruleDelta=g=>Object.keys(presets[1]).some(k=>g.rules[k]!==presets[1][k])?{rules:{...g.rules}}:{};
