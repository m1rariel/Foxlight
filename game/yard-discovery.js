import { yardPeople, residentName } from './resident-journal.js';
import { gateAt } from './residents.js';
import { stockCount } from './stock.js';
import { learnRecipe } from './recipe-discovery.js';
import { blocked } from './terrain.js';
import { CELL } from './grid.js';
import { paintYardSite } from './yard-art.js';

const layouts = new WeakMap();
const quotes = new WeakMap();
const offers = {
  R125:['Растереть мяту над чашей','Травник · Мята проясняет мысли! Изучена ясность','mint','Покажи травнику мяту'],
  R126:['Травник · Бодрость за 6 монет','Изучена бодрость · −6 монет'],
  R127:['Изучить грани нароста','Грани сомкнулись, словно щит! Изучена защита'],
  R130:['Повернуть яблоко у печи','Пекарь · Румяное со всех сторон! Изучено печёное яблоко','apple','Пекарь · Покажешь яблоко?'],
  R131:['Подобрать корзинку для гриба','Грибник · В плетёной грибы дышат! Изучено рагу','mushroom','Грибник · Покажешь лесной гриб?'],
  R132:['Выложить лапку из ягод','Пекарь · Чьи следы? Изучен ягодный пирог','berry','Пекарь · Покажешь ягоду?'],
  R133:['Сравнить листья мяты','Садовник · Вот он, зубчатый край! Изучен салат','mint','Садовник · Покажешь мяту?'],
  R142:['Плотник · Стул за 4 монеты','Изучен стул · −4 монеты'],
  R143:['Выровнять картину','За картиной чертежи шкафа и рамы!'],
  R148:['Проследить за отблеском','Свет собрался в капле! Изучена лампа'],
  R151:['Поднять защёлку','Калитка открылась! В петле свёрнут чертёж'],
  R155:['Выровнять ножки скамьи','Плотник · Больше не качается! Изучена скамья'],
  R156:['Открыть сундук под фонарём','В сундуке чертёж уличного фонаря!'],
  R158:['Расправить цветы в ящике','Садовник · Им нужен свет! Изучен цветочный ящик'],
  R159:['Повернуть петушка по ветру','Под крылом спрятан чертёж флюгера!'],
};
const prices = {R126:6,R142:4};
const done = (g,id) => g.knownRecipes.has(id) && (id!=='R143' || g.knownRecipes.has('R145'));

// Keep discoveries fixed across seasons, excavation and reloads.
export function yardSites(g) {
  if (layouts.has(g)) return layouts.get(g);
  const {map}=g, list=[];
  const add=(id,x,range=10,y=map.ground(x))=>list.push({id,x,y,range});
  // A cached layout must follow each resident after the last task.
  function resident(id,role,dx,fallback,range=10) {
    const {site,home}=g.residents?.find(r=>r.role===role)??{};
    if(!site) return add(id,fallback,range);
    // Mirror the chair plan only at a home where the gate would take E.
    const homeDx=id==='R142' && gateAt(g,home.x+dx,home.y)?-dx:dx;
    list.push({id,range,get x(){return site.x+(site.x===home.x?homeDx:dx)},get y(){return site.y}});
  }
  resident('R125','herbalist',-12,68);
  resident('R126','herbalist',10,90,4);
  resident('R130','baker',0,-48);
  resident('R132','baker',16,-32);
  resident('R133','gardener',0,264,7);
  resident('R158','gardener',16,280,5);
  resident('R142','carpenter',-12,134,7);
  resident('R155','carpenter',16,344,6);
  if(g.recipeSites.picker) resident('R131','picker',0,-338);
  const house=g.recipeSites.abandoned;
  if (house) {
    add('R143',house.x+56);
    add('R156',house.x+112);
    const latch=house.x+176;
    add('R151',gateAt(g,latch,map.ground(latch))?latch-40:latch);
  }
  const reserved=[...(g.residents??[]).map(r=>r.camp),...(g.miniSites??[]),...(g.gates??[])];
  function clear(x,y) {
    return x>map.west && x<map.east && map.baseAt(x,y,'front') &&
      !map.baseAt(x,y-CELL,'front') && !map.baseAt(x,y-2*CELL,'front') &&
      !reserved.some(s=>Math.abs(x-s.x)<32 && Math.abs(y-s.y)<32) &&
      !g.nodes.some(n=>Math.abs(n.x-x)<9 && Math.abs(n.y-y)<32) &&
      !g.workshopSites.some(s=>Math.abs(x-s.x)<14 && Math.abs(y-s.y)<32);
  }
  const patch=map.biomeAt && g.workshopSites.find(s=>s.item==='mushroom' && !s.autumn);
  if (!g.recipeSites.picker && patch && map.biomeAt) for (let i=2;i<32;i++) {
    const x=patch.x-i*CELL, y=map.ground(x);
    if (map.biomeAt(x,y-1)==='mushroom' && clear(x,y)) { add('R131',x); break; }
  }
  if (map.biomeAt) for (let x=-8;x>map.west;x-=CELL) {
    if (map.biomeAt(x+128,0)!=='frost') continue;
    const y=map.ground(x);
    if (map.biomeAt(x,y)==='frost' && map.biomeAt(x,y-1)==='frost' && clear(x,y)) {
      add('R159',x);
      break;
    }
  }
  const crystal=g.workshopSites.find(s=>s.item==='crystal');
  if (crystal) {
    const ids=['R127','R148'];
    // Expand in both axes: the nearest walkable ledge may be several rows below the seam.
    function ledge(dx,dy) {
      if (!ids.length) return;
      const x=crystal.x+dx*CELL, y=crystal.y+dy*CELL;
      if (map.biomeAt(x,y)!=='crystal' || !clear(x,y)) return;
      add(ids.shift(),x,10,y);
    }
    for (let r=1;r<=80 && ids.length;r++) {
      for (let d=-r;d<=r && ids.length;d++) {
        ledge(r,d);
        ledge(-r,d);
        if (Math.abs(d)<r) {
          ledge(d,r);
          ledge(d,-r);
        }
      }
    }
  }
  layouts.set(g,list);
  return list;
}

function close(g,s) {
  return Math.abs(g.h.x-s.x)<=s.range && Math.abs(g.h.y-s.y)<=12 && !blocked(g,s.x,s.y,4,12);
}

// A jump can take the buyer out of range and back between two HUD draws.
export function expireYardQuote(g) {
  const quote=quotes.get(g);
  if (quote && (quote.until<g.t || !close(g,quote.site))) quotes.delete(g);
}

export function yardTargets(g,candidate) {
  const quote=quotes.get(g);
  for (const site of yardSites(g)) {
    const {id,x,y}=site;
    if (!close(g,site)) continue;
    if (done(g,id)) {
      const role=yardPeople[id];
      if(role)candidate('resident',x,y,site.range,{role,label:residentName(role)+' · Поговорить'},3);
      continue;
    }
    const confirm=quote?.site===site && quote.until>=g.t ? quote : null;
    const label=yardPeople[id] ? residentName(yardPeople[id])+' · Поговорить' :
      confirm ? 'Купить? '+offers[id][0] : offers[id][0];
    candidate('yard',x,y,site.range,{id,label,confirm},3);
  }
}

export function visitYard(g,entity) {
  const site=yardSites(g).find(s=>s.id===entity?.id);
  const quote=quotes.get(g);
  quotes.delete(g);
  if (!site || !close(g,site)) return 'Подойди ближе';
  const {id}=site;
  if (done(g,id)) return 'Рецепт уже изучен';
  const [,message,item,missing]=offers[id];
  if (item && !stockCount(g,item)) return missing;
  if ((id==='R142' || id==='R155') && !g.workbenches.length) return 'Плотник · Сначала поставь верстак';
  if (id==='R158' && !g.professions.harvested.length) return 'Садовник · Сначала собери урожай';
  const price=prices[id];
  if (price) {
    if (!Number.isSafeInteger(g.coins) || g.coins<price) return 'Не хватает монет';
    // A replay of the first action cannot confirm its own quote.
    if (!quote || quote.site!==site || quote.until<g.t || entity.confirm!==quote) {
      quotes.set(g,{site,until:g.t+4});
      return offers[id][0]+' · E ещё раз для покупки';
    }
    g.coins-=price;
  }
  learnRecipe(g,id);
  if (id==='R143') learnRecipe(g,'R145');
  return message;
}

export function drawYardSites(b,g,cam,residents) {
  for (const site of yardSites(g)) {
    const x=Math.round(site.x-cam), y=site.y;
    if (x < -24 || x >= b.w+24 || y+b.offsetY<0 || y+b.offsetY>b.h+48 || blocked(g,site.x,y,4,12)) continue;
    if (residents && yardPeople[site.id]) residents.push(()=>paintYardSite(b,x,y,site.id,done(g,site.id),g.t));
    else paintYardSite(b,x,y,site.id,done(g,site.id),g.t);
  }
}
