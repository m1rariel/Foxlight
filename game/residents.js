import { restoreJournal, originalDone, finished } from './resident-journal.js';
import { basin } from './water.js';
import { CELL } from './grid.js';

// Search from the inner edge of each biome on the original terrain.
// R126 and R142 are repeatable shop offers until purchased, not errands.
// The shops follow the herbalist and carpenter to the valley.
const routes = [
  ['villager','R154','mushroom',-1,5],
  ['dyer','R038','mushroom',-1,28],
  ['farmer','R129','jungle',1,12],
  ['herbalist','R124 R125','jungle',1,46],
  ['carpenter','R150 R155','desert',1,15],
  ['baker','R130 R132','desert',1,56],
  ['gardener','R133 R158','jungle',1,78],
  ['picker','R131','mushroom',-1,58],
  ['tailor',null,'frost',-1,12],
];

// Match the E priority zone of nearbyPortal when choosing valley sites.
export function gateAt(g,x,y) {
  return g.gates?.some(p=>Math.abs(p.x-x)<=22 && Math.abs(p.y-y)<=18);
}

export function placeResidents(g,save) {
  const {map,recipeSites}=g;
  if (!map.biomeAt) return restoreJournal(g,save);
  // Combat uses fixed settlement clearings, independent of quest progress.
  g.settlementClearings=new Map();
  for(const site of [...Object.values(recipeSites),...g.workshopSites]) {
    if(site) g.settlementClearings.set(site,{x:site.x,y:site.y});
  }
  for(const [role,x] of Object.entries({baker:-48,gardener:344,picker:-356,carpenter:-400})) {
    if(recipeSites[role]) Object.assign(recipeSites[role],{x,y:map.ground(x)});
    else {
      recipeSites[role]={x,y:map.ground(x)};
      g.settlementClearings.set(recipeSites[role],null);
    }
  }
  const farmer=g.workshopSites.find(s=>s.item==='farmer');
  // The valley gate can cover the entire interaction range at the old farm.
  const farm=[-468,-444,-496].find(x=>!gateAt(g,x,map.ground(x)))??-468;
  Object.assign(farmer,{x:farm,y:map.ground(farm)});
  const water=basin(map);
  const taken=[g.greenPortal,...g.workshopSites,...(g.gates??[]),...(g.miniSites??[]),recipeSites.cache].filter(Boolean);
  function findCamp(zone,side,skip) {
    let count=0;
    for(let x=side*CELL/2;x>map.west+48 && x<map.east-48;x+=side*CELL) {
      const y=map.ground(x);
      if(map.biomeAt(x,y-1)!==zone || count++<skip) continue;
      if(taken.some(s=>Math.hypot(s.x-x,s.y-y)<80) || water.some(([u,v])=>Math.abs(u-x)<40 && v<y)) continue;
      if(![-CELL,0,CELL].every(dx=>map.ground(x+dx)===y && map.baseAt(x+dx,y,'front') &&
        [1,17,33].every(dy=>!map.baseAt(x+dx,y-dy,'front')))) continue;
      return {x,y};
    }
  }
  g.residents=[];
  for (const [role,reward,zone,side,skip] of routes) {
    // Keep established camps. In a short biome, retry from its inner edge.
    const camp=findCamp(zone,side,skip) ?? findCamp(zone,side,0);
    if(!camp)continue;
    const site=recipeSites[role] ?? g.workshopSites.find(s=>s.item===role);
    const home={x:site.x,y:site.y};
    taken.push(camp);
    g.residents.push({role,reward,site,home,camp});
    Object.assign(site,camp);
  }
  restoreJournal(g,save);
  settleResidents(g);
}

export function settleResidents(g) {
  let moved=false;
  for(const person of g.residents??[]) {
    const {role,site,home}=person;
    if(site.x===home.x) continue;
    if(!originalDone(g,person) || (!g.legacyResidents.has(role) && !finished(g,role))) continue;
    Object.assign(site,home);
    moved=true;
  }
  return moved ? '\nТеперь ищи меня в Лисьей долине!' : '';
}
