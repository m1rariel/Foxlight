import { calendar } from './calendar.js';
import { CELL } from './grid.js';
import { basin } from './water.js';
import { addStock, removeStock, itemName } from './inventory.js';
import { learnRecipe } from './recipe-discovery.js';

const labels = {
  fiber:'Собрать волокно', berry:'Собрать ягоду', sand:'Добыть песок', crystal:'Добыть кристалл',
  mintSeeds:'Собрать семена мяты',
  mushroom:'Собрать гриб',
  farmer:'Поговорить с фермером', herbalist:'Поговорить с травником',
  altar:'Изучить алтарь', forgeRuin:'Осмотреть древнюю кузницу', sample:'Изучить образец сплава',
};
const research = {altar:'R010',forgeRuin:'R011',sample:'R021'};
const gathers = ['fiber','berry','sand','crystal','mintSeeds','mushroom'];

function mushroomPatch(map,sites,zone='mushroom') {
  const clear=(x,y)=>[-6,6].every(dx=>map.baseAt(x+dx,y,'front') &&
    [1,CELL+1,2*CELL-1].every(dy=>!map.baseAt(x+dx,y-dy,'front')));
  // Leave the first clearing free for the western approach encounter.
  for(let x=zone==='valley'?-232:-920;x>map.west+2*CELL;x-=CELL) {
    const y=map.ground(x);
    if((map.biomeAt?.(x,y-1)??'valley')!==zone || !clear(x,y))continue;
    if(![-1,1].some(side=>{
      const u=x+side*CELL,v=map.ground(u);
      return Math.abs(y-v)<=CELL && clear(u,v);
    }))continue;
    if(sites.some(site=>Math.hypot(site.x-x,site.y-y)<3*CELL))continue;
    return {x,y};
  }
  return null;
}

function mintBank(map,sites) {
  // Reconstruct the original water rather than using saved buckets, drainage
  // or edits. This keeps the bank and its cooldown key stable across reloads.
  const water=basin(map);
  const wet=(x,y)=>water.some(([u,v])=>u===Math.floor(x/CELL)*CELL && v===y);
  function clear(x,y) {
    if(x<map.west+CELL || x>=map.east-CELL || !map.baseAt(x,y,'front') ||
      wet(x,y-CELL))return false;
    for(const dx of [-6,6])for(const dy of [1,CELL+1,2*CELL-1])
      if(map.baseAt(x+dx,y-dy,'front'))return false;
    return true;
  }
  for(const [u,v] of water) {
    if(wet(u,v-CELL))continue;
    for(const side of [-1,1]) {
      const x=u+side*CELL+CELL/2,y=map.ground(x);
      if(Math.abs(y-v)>CELL || !clear(x,y))continue;
      const approach=x+side*CELL,level=map.ground(approach);
      if(Math.abs(level-y)>CELL || !clear(approach,level))continue;
      if(sites.some(site=>Math.hypot(site.x-x,site.y-y)<3*CELL))continue;
      return {x,y};
    }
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
  const mushroom=map.biomeAt && mushroomPatch(map,sites);
  if(mushroom)add('mushroom',mushroom.x,mushroom.y);
  if (!(spec?.generatorVersion >= 7)) return sites;
  const mint=mintBank(map,sites);
  if(mint)add('mintSeeds',mint.x,mint.y);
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

// Add the second patch only after fixed sites have been generated. A change of
// season must never relocate an encounter, gate or mini-boss on reload.
export function updateAutumnPatch(g,timers) {
  const autumn=calendar(g.clock).season==='Осень';
  if(autumn===!!g.autumnActive)return;
  g.autumnActive=autumn;
  if(!autumn){
    g.workshopSites=g.workshopSites.filter(site=>!site.autumn);
    return;
  }
  const patch=mushroomPatch(g.map,[...g.workshopSites,...(g.residents??[]).map(r=>r.home),g.recipeSites.dyer,g.recipeSites.villager,...(g.gates??[]),...(g.miniSites??[])],'valley');
  if(!patch)return;
  const {x,y}=patch,key='mushroom/'+x+'/'+y,t=timers?.[key];
  g.workshopSites.push({item:'mushroom',x,y,key,autumn:true,label:labels.mushroom,
    cooldown:Number.isFinite(t) && t>0 && t<=52?t:0});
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
    if (!removeStock(g,'berry',1)) return 'Ёжик укололся. Принесёшь ягоду?';
    learnRecipe(g,'R124');
    return 'Убежал! Вот как сварить зелье исцеления';
  }
  if (item==='farmer') {
    if (!g.professions.harvested.length) return 'Фермер · Собери урожай на грядке';
    return learnRecipe(g,'R129') ? 'Первый урожай? Накрывай! Изучен овощной суп' : 'Фермер · Рецепт уже изучен';
  }
  if (item==='altar') learnRecipe(g,'R163');
  const id=research[item];
  return learnRecipe(g,id) ? 'Изучен рецепт · '+id : 'Уже изучено';
}
