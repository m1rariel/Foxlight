import { openBlueprint, unlockBlueprint } from './blueprint.js';
import { houseProjects } from './blueprint-catalog.js';
import { calendar, minutesAt } from './calendar.js';
import { blocked } from './terrain.js';

const quotes=new WeakMap();
const sellerFor={common:'architect',rare:'merchant',unique:'architect'};
const people={
  architect:{name:'Архитектор',near:'carpenter',offset:9},
  merchant:{name:'Странствующий торговец',near:'dyer',offset:-34},
};
export const tradeConditions=Object.freeze([
  Object.freeze({id:'R154',label:'Повернуть стрелку старика'}),
  Object.freeze({id:'R038',label:'Встряхнуть куст красильщика'}),
]);
const useRange=5;

export function sellerOnDuty(g,role) {
  if (role==='architect') return true;
  const minute=minutesAt(g.clock)%1440;
  return role==='merchant' && calendar(g.clock).day%2===1 && minute>=360 && minute<1200;
}

export function villageSeller(g,role) {
  if (!Object.hasOwn(people,role)) return null;
  const {name,near,offset}=people[role];
  const x=g.recipeSites[near].x+offset, y=g.map.ground(x);
  return {role,name,x,y,offers:houseProjects.filter(offer=>sellerFor[offer.kind]===role)};
}

function present(g,seller) {
  return sellerOnDuty(g,seller.role) && !blocked(g,seller.x,seller.y,4,12);
}

function canTrade(g,seller) {
  return seller && Number.isFinite(seller.x) && Number.isFinite(seller.y) &&
    g.respawn<=0 && !g.noclip && !g.expedition && g.h.hp>0 &&
    Math.abs(g.h.x-seller.x)<=useRange && Math.abs(g.h.y-seller.y)<=12 && present(g,seller);
}

export function missingTradeConditions(g,offer) {
  return offer.kind==='unique' ? tradeConditions.filter(({id})=>!g.knownRecipes.has(id)) : [];
}

export function villageTradeTargets(g,candidate) {
  for (const role of Object.keys(people)) {
    const seller=villageSeller(g,role);
    if (canTrade(g,seller)) candidate('villageTrade',seller.x,seller.y,useRange,{role,label:'E · '+seller.name},3);
  }
}

export function villageSellersPresent(g) {
  return Object.keys(people).map(role=>villageSeller(g,role)).filter(seller=>present(g,seller));
}

export function openVillageTrade(g,role) {
  const seller=villageSeller(g,role);
  return canTrade(g,seller) ? {seller,quote:null,error:null} : null;
}

function available(g,seller,id) {
  if (!canTrade(g,seller) || !Array.isArray(seller.offers)) return null;
  const offer=seller.offers.find(offer=>offer?.id===id);
  if (!offer || !Object.hasOwn(sellerFor,offer.kind) || sellerFor[offer.kind]!==seller.role ||
      !Number.isSafeInteger(offer.price) || (offer.kind==='unique' ? offer.price!==0 : offer.price<=0)) return null;
  if (!g.acquiredBlueprints.has(id) && missingTradeConditions(g,offer).length) return null;
  return offer;
}

export function quoteBlueprint(g,seller,id) {
  quotes.delete(g);
  const offer=available(g,seller,id);
  if (!offer) return null;
  const {price}=offer;
  const quote=Object.freeze({id,price,owned:g.acquiredBlueprints.has(id)});
  quotes.set(g,{quote,seller,offer});
  return quote;
}

export function buyBlueprint(g,quote) {
  const pending=quotes.get(g);
  if (!pending || pending.quote!==quote) return {status:'unavailable'};
  quotes.delete(g);
  const offer=available(g,pending.seller,quote.id);
  if (offer!==pending.offer || offer.price!==quote.price) return {status:'unavailable'};
  if (g.acquiredBlueprints.has(quote.id)) return {status:'owned',editor:openBlueprint(g,true,quote.id)};
  if (quote.price && (!Number.isSafeInteger(g.coins) || g.coins<quote.price)) return {status:'insufficient'};
  if (!unlockBlueprint(g,quote.id,offer.plan)) return {status:'unavailable'};
  if (quote.price) g.coins-=quote.price;
  g.used=true;
  return {status:'bought',editor:openBlueprint(g,true,quote.id)};
}

export function villageTradeAction(g,menu,id) {
  const [action,project]=id.split(':');
  if (action==='trade-project') {
    menu.quote=quoteBlueprint(g,menu.seller,project);
    menu.error=menu.quote ? null : 'Условия получения пока не выполнены';
    if (!menu.quote?.owned) return null;
  } else if (action!=='trade-confirm' || menu.quote?.id!==project) return null;

  const result=buyBlueprint(g,menu.quote);
  menu.quote=null;
  if (result.status==='insufficient') menu.error='Не хватает монет';
  else if (result.status==='unavailable') menu.error='Предложение недоступно';
  return result.editor ?? null;
}
