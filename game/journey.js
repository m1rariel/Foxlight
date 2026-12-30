import { presets } from './difficulty.js';
import { bossNames } from './gates.js';

export const activities=['adventure','peace','unknown'];
export const regions=Object.keys(bossNames);
export const rooms=Array.from({length:12},(_,i)=>126+i);
export const portals=['green','blue','purple','gold','black'];
const goals=['finale', ...regions.flatMap(id=>['visit','mini','boss','again'].map(k=>k+':'+id)),
  ...rooms.map(id=>'room:'+id), ...portals.map(id=>'portal:'+id)];
const counts=j=>({adventure:j.adventure,peace:j.peace,unknown:j.unknown});
export const total=j=>j.adventure+j.peace+j.unknown;
const valid=j=>j && activities.every(k=>Number.isSafeInteger(j[k]) && j[k]>=0) && Number.isSafeInteger(total(j));

// A legacy save has no known start time. Never turn its remaining play into a fresh run.
export function loadJourney(g,save) {
  if(g.mapSpec?.generatorVersion!==9 || Object.entries(presets[1]).some(([k,v])=>g.rules[k]!==v)) return;
  if(!save) {
    g.journey={adventure:0,peace:0,unknown:0,activity:'unknown',marks:{}};
    return;
  }
  const j=save.journey;
  if(!valid(j) || !activities.includes(j.activity) || !j.marks) return;
  const marks={};
  for(const key of goals) {
    const m=j.marks[key];
    if(m===undefined)continue;
    if(!valid(m) || activities.some(k=>m[k]>j[k]))return;
    marks[key]=counts(m);
  }
  g.journey={...counts(j),activity:j.activity,marks,...(j.assisted && {assisted:true})};
}

export function journeyDelta(g) {
  const j=g.journey;
  if(!j)return {};
  const marks=Object.fromEntries(Object.entries(j.marks).map(([k,v])=>[k,counts(v)]));
  return {journey:{...counts(j),activity:j.activity,marks,...(j.assisted && {assisted:true})}};
}

export function markJourney(g,key) {
  const j=g.journey;
  if(j && !j.marks[key] && goals.includes(key)) j.marks[key]=counts(j);
}

// Only the fixed simulation step advances this journal. World time can jump at rest.
export function noteJourney(g,previous) {
  const j=g.journey;
  if(!g.expedition && g.h.hp>0)markJourney(g,'visit:'+g.map.biomeAt(g.h.x,g.h.y-1));
  if(g.finale?.completed && !j.marks.finale)markJourney(g,'finale');
  if(previous!==g.expedition || g.miniWins.size!==j.lastMini || g.bossWins.size!==j.lastBoss ||
     g.bossRematchWins.size!==j.lastAgain) {
    for(const id of g.miniWins)markJourney(g,'mini:'+id);
    for(const id of g.bossWins)markJourney(g,'boss:'+id);
    for(const id of g.bossRematchWins)markJourney(g,'again:'+id);
    j.lastMini=g.miniWins.size;
    j.lastBoss=g.bossWins.size;
    j.lastAgain=g.bossRematchWins.size;
  }
}

export function fullJourney(j) {
  if(!goals.every(k=>j.marks[k]))return;
  return goals.map(k=>j.marks[k]).reduce((a,b)=>total(a)>total(b)?a:b);
}

export function duration(steps) {
  const seconds=Math.floor(steps/120);
  return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
}
