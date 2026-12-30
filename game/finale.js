import { BEACON, ground } from './valley.js';

export const finaleRoute = Object.freeze([
  {biome:'valley',region:'Лисья долина'},
  {biome:'mushroom',region:'Грибной лес'},
  {biome:'sky',region:'Небесные острова'},
]);

// A previously earned rune counts even when the beacon is lit later.
export const hasStoryVictory = g => finaleRoute.some(({biome})=>g.bossWins?.has(biome));

const allRunes = g => finaleRoute.every(({biome})=>g.bossWins.has(biome));
const miniSite = (g,biome) => g.miniSites.find(site=>site.biome===biome);
const redGate = (g,biome) => g.gates?.find(gate=>gate.color==='red' && gate.biome===biome);

export function restoreFinale(g,save) {
  const available=finaleRoute.every(({biome})=>
    g.bossWins.has(biome) || (miniSite(g,biome) && redGate(g,biome)));
  g.finale=available ? {completed:g.lit && allRunes(g) && save?.finale?.completed===true} : null;
}

export function finaleDelta(g) {
  return g.finale?.completed ? {finale:{completed:true}} : {};
}

export function canCompleteFinale(g) {
  return !!g.finale && !g.finale.completed && g.lit && allRunes(g) &&
    Math.abs(g.h.x-BEACON)<=38 && Math.abs(g.h.y-ground(BEACON))<=30;
}

export function completeFinale(g) {
  if (!canCompleteFinale(g)) return false;
  g.finale.completed=true;
  return true;
}

export function finaleDestination(g) {
  const next=finaleRoute.find(({biome})=>!g.bossWins.has(biome));
  if (!next) return {label:'Маяк',x:BEACON,y:ground(BEACON)};
  const unlocked=g.miniWins.has(next.biome);
  return {
    ...(unlocked?redGate(g,next.biome):miniSite(g,next.biome)),
    label:unlocked?'Красный портал':'Знак мини-босса',
    sky:next.biome==='sky',
  };
}
