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
};
const prices = {R126:6};
const done = (g,id) => g.knownRecipes.has(id);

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
  const crystal=g.workshopSites.find(s=>s.item==='crystal');
  if (crystal && map.biomeAt) {
    let found=false;
    // Expand in both axes: the nearest walkable ledge may be several rows below the seam.
    function ledge(dx,dy) {
      if (found) return;
      const x=crystal.x+dx*CELL, y=crystal.y+dy*CELL;
      if (map.biomeAt(x,y)!=='crystal' || !clear(x,y)) return;
      add('R127',x,10,y);
      found=true;
    }
    for (let r=1;r<=80 && !found;r++) {
      for (let d=-r;d<=r && !found;d++) {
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
  return message;
}

export function drawYardSites(b,g,cam) {
  for (const site of sites(g)) {
    const x=Math.round(site.x-cam), y=site.y;
    if (x < -24 || x >= b.w+24 || y+b.offsetY<0 || y+b.offsetY>b.h+48 || blocked(g,site.x,y,4,12)) continue;
    paintYardSite(b,x,y,site.id,done(g,site.id),g.t);
  }
}
