import { rareDayOccupied, rareEventAt, rareEvents, rarePeriod } from './rare-event.js';
import { levelFor } from './professions.js';
import { BEACON, ground } from './valley.js';
import { blocked } from './terrain.js';
import { CELL } from './grid.js';

export const rareCallPrice=20;
const beaconReach=38, beaconCenterReach=4, fireReach=25;

export function canOpenBeacon(g) {
  return g.lit && g.knowsSpark && !g.expedition && !g.noclip && !g.fallen &&
    g.h.hp>0 && !g.h.grab && g.respawn<=0 &&
    Math.abs(g.h.x-BEACON)<=beaconReach && Math.abs(g.h.y-ground(BEACON))<=30;
}

function firesCoverBeacon(g) {
  const centers=[];
  for(const d of g.decor) {
    const x=d.x+CELL/2;
    if(d.item==='campfire' && Math.abs(x-BEACON)<=beaconReach+fireReach &&
       Math.abs(d.y+CELL-g.h.y)<=30 && !blocked(g,x,d.y+CELL/2,4,4))centers.push(x);
  }
  let covered=BEACON-beaconReach;
  for(const x of centers.sort((a,b)=>a-b)) {
    if(x-fireReach>covered)return false;
    covered=Math.max(covered,x+fireReach);
    if(covered>=BEACON+beaconReach)return true;
  }
  return false;
}

export function beaconMenuTarget(g,previous) {
  if(!canOpenBeacon(g))return null;
  // Keep the usual rest prompt unless campfires would hide the menu across
  // the whole approach. Leave their own positions available for resting.
  if(previous && (previous.type!=='fire' ||
     Math.abs(g.h.x-BEACON)>beaconCenterReach || !firesCoverBeacon(g)))return null;
  return {type:'beaconMenu',x:BEACON,y:ground(BEACON),slot:3,label:'E · Маяк'};
}

export function rareCallRefusal(g) {
  if(!canOpenBeacon(g))return 'Подойди к зажжённому маяку';
  if(levelFor(g.professions.magic.xp)<10)return 'Нужен 10-й уровень магии';
  if(rareEventAt(g))return 'Событие уже идёт';
  if(rareDayOccupied(g))return 'Сегодня событие уже было';
  if(g.coins<rareCallPrice)return 'Нужно '+rareCallPrice+' монет';
  return '';
}

export function rareCallOptions(clock) {
  const {daylight}=rarePeriod(clock);
  return Object.keys(rareEvents).filter(id=>!!rareEvents[id].daylight===daylight);
}

export function selectRareCall(g,id) {
  return rareCallOptions(g.clock).includes(id) ? {id,clock:g.clock,...rarePeriod(g.clock)} : null;
}

export function confirmRareCall(g,choice) {
  if(!choice || !Object.hasOwn(rareEvents,choice.id))return 'Выбери событие';
  const {day,daylight,ends}=rarePeriod(g.clock);
  if(day!==choice.day || ends!==choice.ends || g.clock<choice.clock ||
     daylight!==!!rareEvents[choice.id].daylight)return 'Время изменилось · выбери снова';
  const refusal=rareCallRefusal(g);
  if(refusal)return refusal;
  g.coins-=rareCallPrice;
  g.rareCall={id:choice.id,day,begins:g.clock,ends,...rareEvents[choice.id]};
  return '';
}
