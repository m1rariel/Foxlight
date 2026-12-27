import { CELL } from './grid.js';
import { addStock, removeStock, itemName } from './inventory.js';
import { learnRecipe } from './recipe-discovery.js';

const labels = {
  fiber:'Собрать волокно', berry:'Собрать ягоду', sand:'Добыть песок', crystal:'Добыть кристалл',
  mushroom:'Собрать гриб',
  farmer:'Поговорить с фермером', herbalist:'Поговорить с травником',
  altar:'Изучить алтарь', forgeRuin:'Осмотреть древнюю кузницу', sample:'Изучить образец сплава',
};
const research = {altar:'R010',forgeRuin:'R011',sample:'R021'};
const gathers = ['fiber','berry','sand','crystal','mushroom'];

function mushroomPatch(map,sites) {
  const clear=(x,y)=>[-6,6].every(dx=>map.baseAt(x+dx,y,'front') &&
    [1,CELL+1,2*CELL-1].every(dy=>!map.baseAt(x+dx,y-dy,'front')));
  // Leave the first clearing free for the western approach encounter.
  for(let x=-920;x>map.west+2*CELL;x-=CELL) {
    const y=map.ground(x);
    if(map.biomeAt(x,y-1)!=='mushroom' || !clear(x,y))continue;
    if(![-1,1].some(side=>{
      const u=x+side*CELL,v=map.ground(u);
      return Math.abs(y-v)<=CELL && clear(u,v);
    }))continue;
    if(sites.some(site=>Math.hypot(site.x-x,site.y-y)<3*CELL))continue;
    return {x,y};
  }
  return null;
}

export function workshopSites(map, spec, timers) {
  const sites = [];
  function add(item,x,y=map.ground(x)) {
    const key = item + '/' + x + '/' + y;
    const t = timers?.[key];
    const cooldown = gathers.includes(item) && Number.isFinite(t) && t>0 && t<=52 ? t : 0;
    sites.push({item,x,y,key,cooldown,label:labels[item]});
  }
  add('farmer',162);
  add('herbalist',80);
  add('fiber',56);
  add('berry',-136);
  const mushroom = map.biomeAt && mushroomPatch(map,sites);
  if (mushroom) add('mushroom',mushroom.x,mushroom.y);
  if (!(spec?.generatorVersion >= 7)) return sites;
  for (let x=1688; x<map.east; x+=CELL) {
    if (map.biomeAt(x,0)==='desert') {
      add('sand',x+CELL*2);
      break;
    }
  }
  // Use natural cave floors so player edits cannot move discoveries on reload.
  const remaining = {crystal:['crystal','altar'], depths:['forgeRuin','sample']};
  for (let row=30; row<Math.min(map.bottom/CELL-1,160); row++) {
    const y=row*CELL;
    const zone=map.biomeAt(264,y);
    const queue=remaining[zone];
    if (!queue?.length) continue;
    for (let col=0;col<160 && queue.length;col++) {
      const x=264+(col%2 ? -1 : 1)*Math.ceil(col/2)*CELL;
      if (map.biomeAt(x,y)!==zone || !map.baseAt(x,y,'front') ||
          map.baseAt(x,y-CELL,'front') || map.baseAt(x,y-2*CELL,'front')) continue;
      if (sites.some(site=>Math.hypot(site.x-x,site.y-y)<3*CELL)) continue;
      add(queue.shift(),x,y);
    }
    if (!remaining.depths.length) break;
  }
  return sites;
}

export function workshopDelta(g) {
  const timers = g.workshopSites.filter(site=>site.cooldown>0).map(site=>[site.key,site.cooldown]);
  return timers.length ? {workshopTimers:Object.fromEntries(timers)} : {};
}

export function useWorkshopSite(g,site) {
  const {item} = site;
  if (gathers.includes(item)) {
    if (site.cooldown>0) return '';
    if (!addStock(g,item,1)) return 'В рюкзаке нет места';
    site.cooldown=52;
    return '+1 ' + itemName(item);
  }
  if (item==='herbalist') {
    if (g.knownRecipes.has('R124')) return 'Травник · Рецепт уже изучен';
    if (!removeStock(g,'berry',1)) return 'Травник · Принеси одну ягоду';
    learnRecipe(g,'R124');
    return 'Травник · Изучено зелье исцеления';
  }
  if (item==='farmer') {
    if (!g.professions.harvested.length) return 'Фермер · Собери урожай на грядке';
    return learnRecipe(g,'R129') ? 'Фермер · Изучен овощной суп' : 'Фермер · Рецепт уже изучен';
  }
  if (item==='altar') learnRecipe(g,'R163');
  const id=research[item];
  return learnRecipe(g,id) ? 'Изучен рецепт · '+id : 'Уже изучено';
}
