import { workbenchInRange } from './craft.js';
import { mobLineOfSight } from './mob-perception.js';
import { names } from './biomes.js';
import { text } from './type.js';

export const trials=[
  {id:'spark',flag:'knowsSpark',biome:'depths',name:'Огонь',spell:'Искра',bonus:'урон',color:'ff9656'},
  {id:'ice',flag:'knowsIce',biome:'frost',name:'Вода',spell:'Ледяное копьё',bonus:'замедление',color:'78caff'},
  {id:'wind',flag:'knowsWind',biome:'sky',name:'Воздух',spell:'Вихрь',bonus:'отбрасывание',color:'9bf6cd'},
  {id:'earth',flag:'knowsEarth',biome:'valley',name:'Земля',spell:'Каменные шипы',bonus:'время стены',color:'e8b377'},
];

// A spirit stays at the sign after the fight, with no summon requirement.
export function restoreTrials(g,save) {
  g.trials={};
  g.fireRemainder=[.25,.5,.75].includes(save?.fireRemainder)?save.fireRemainder:0;
  for(const t of trials) {
    const site=g.miniSites.find(p=>p.biome===t.biome);
    if(!site)continue;
    const state=save?.trials?.[t.id];
    const casts=g[t.flag] && Number.isInteger(state?.casts) && state.casts>=0 && state.casts<=3?state.casts:0;
    g.trials[t.id]={x:site.x,y:site.y,casts,learned:casts===3 && g.grimoire && state?.learned===true};
  }
}
export function trialDelta(g) {
  const data={};
  for(const [key,{casts,learned}] of Object.entries(g.trials))if(casts)data[key]={casts,learned};
  return Object.keys(data).length?{trials:data,...(g.fireRemainder && {fireRemainder:g.fireRemainder})}:{};
}
export function observeSpell(g,kind) {
  const s=g.trials?.[kind];
  if(!s || s.casts>=3 || g.noclip || Math.hypot(g.h.x-s.x,g.h.y-s.y)>80 ||
      !mobLineOfSight(g,g.h.x,g.h.y-16,s.x,s.y-16))return;
  s.casts++;
  g.texts.push({x:s.x,y:s.y-60,str:s.casts+'/3',col:'fff2b9',life:1.2});
}
export function learnTrial(g,id) {
  const t=trials.find(t=>t.id===id),s=g.trials?.[id];
  if(!t || !g[t.flag] || !g.grimoire || s?.casts!==3 || s.learned ||
     !g.stations.some(st=>st.item==='enchanting' && workbenchInRange(g,st)))return false;
  s.learned=true;
  return true;
}
export function trialHint(g,t) {
  const s=g.trials[t.id];
  return names[t.biome]+' · '+t.spell+' '+s.casts+'/3';
}
export function drawTrials(b,g,cam) {
  if(!g.knowsSpark)return;
  for(const t of trials){
    const s=g.trials?.[t.id];
    if(!s || s.x<cam-20 || s.x>cam+b.w+20)continue;
    const x=s.x-cam,y=s.y-50+Math.round(Math.sin(g.t*2)*3);
    b.glow(x,y,22,t.color,.4);
    b.poly(t.color,x-8,y-6,x-4,y-4,x,y-11,x+4,y-4,x+8,y-6,x+6,y+3,x,y+10,x-6,y+3);
    b.oval(x,y,5,4,'33263f');
    for(const d of [-1,1])b.r(x+2*d,y-1,1,3,'fffbd5');
    for(let i=0;i<3;i++)b.r(x-6+i*5,y+14,3,2,i<s.casts?t.color:'46364f');
    if(Math.hypot(s.x-g.h.x,s.y-g.h.y)<=80){
      const label=s.learned?t.name+' +25%':s.casts===3?'К столу зачарования · L':t.name+' · '+t.spell+' '+s.casts+'/3';
      text(b,label,Math.max(100,Math.min(b.w-100,x)),y-40,'fff0bf',.5,1,2);
    }
  }
}
