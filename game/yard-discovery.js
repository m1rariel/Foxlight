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
function sites(g) {
  if (layouts.has(g)) return layouts.get(g);
  const {map}=g, list=[];
  const add=(id,x,range=10,y=map.ground(x))=>list.push({id,x,y,range});
  // Keep the original home approach (94.5 < x < 126.5), spawn and fire clear.
  add('R125',68);
  add('R126',90,4);
  add('R130',-48);
  add('R132',-32);
  add('R133',264,7);
  add('R158',280,5);
  add('R142',134,7);
  add('R155',344,6);
  const house=g.recipeSites.abandoned;
  if (house) {
    add('R143',house.x+56);
    add('R156',house.x+112);
    add('R151',house.x+176);
  }
  const reserved=[...(g.miniSites??[]),...(g.gates??[])];
  function clear(x,y) {
    return x>map.west && x<map.east && map.baseAt(x,y,'front') &&
      !map.baseAt(x,y-CELL,'front') && !map.baseAt(x,y-2*CELL,'front') &&
      !reserved.some(s=>Math.abs(x-s.x)<32 && Math.abs(y-s.y)<32) &&
      !g.nodes.some(n=>Math.abs(n.x-x)<9 && Math.abs(n.y-y)<32) &&
      !g.workshopSites.some(s=>Math.abs(x-s.x)<14 && Math.abs(y-s.y)<32);
  }
  const patch=map.biomeAt && g.workshopSites.find(s=>s.item==='mushroom' && !s.autumn);
  if (patch) for (let i=2;i<32;i++) {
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
  if (crystal && map.biomeAt) {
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

export function yardTargets(g,candidate) {
  const quote=quotes.get(g);
  if (quote && (quote.until<g.t || !close(g,quote.site))) quotes.delete(g);
  for (const site of sites(g)) {
    const {id,x,y}=site;
    if (done(g,id) || !close(g,site)) continue;
    const confirm=quotes.get(g)?.site===site ? quote : null;
    const label=confirm ? 'Купить? '+offers[id][0] : offers[id][0];
    candidate('yard',x,y,site.range,{id,label,confirm},3);
  }
}

export function visitYard(g,entity) {
  const site=sites(g).find(s=>s.id===entity?.id);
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

export function drawYardSites(b,g,cam) {
  for (const site of sites(g)) {
    const x=Math.round(site.x-cam), y=site.y;
    if (x < -24 || x >= b.w+24 || y+b.offsetY<0 || y+b.offsetY>b.h+48 || blocked(g,site.x,y,4,12)) continue;
    paintYardSite(b,x,y,site.id,done(g,site.id),g.t);
  }
}
