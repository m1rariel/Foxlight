import { CELL } from './grid.js';
import { beds, ground } from './valley.js';
import { growthFor } from './seeds.js';
import { addStock, canAddStock } from './inventory.js';
import { noteHarvest } from './professions.js';
import { drawWater } from './plumbing.js';

const part = (g,n,item) => g.decor.find(d=>d.item===item && d.x===n.x && d.y===n.y);
const distance = (n,x) => Math.hypot(n.x+CELL/2-x,n.y+CELL-ground(x));
const nearby = n => beds.map((x,i)=>i).filter(i=>distance(n,beds[i])<=3*CELL)
  .sort((a,b)=>distance(n,beds[a])-distance(n,beds[b]));

export function init(g,n,raw={}) {
  if (n.kind==='pump') {
    if (!part(g,n,'pump')) return 'Поставь устройство на насос';
  } else if (n.kind==='water' || n.kind==='harvest') {
    if (n.kind==='water' && !part(g,n,'tank')) return 'Поставь полив на резервуар';
    const options=nearby(n);
    if (!options.length) return 'До грядок больше трёх клеток';
    if (n.kind==='water') n.bed=options.includes(raw.bed) ? raw.bed : options[0];
    else n.pending=n.on===true && raw.pending===true;
  }
}

export function actions(g,n) {
  return n.kind==='water' ? nearby(n).map(i=>({id:'bed'+i,label:'Грядка '+(i+1)})) : [];
}

export function configure(g,n,id) {
  if (n.kind==='water') {
    const bed=nearby(n).find(i=>id==='bed'+i);
    if (bed!==undefined) n.bed=bed;
  }
  return hint(g,n);
}

export function hint(g,n) {
  if (n.kind==='pump') {
    const pump=part(g,n,'pump');
    return pump ? (pump.enabled?'Насос включён':'Насос выключен') : 'Поставь устройство на насос';
  }
  if (n.kind==='harvest') {
    const options=nearby(n);
    return options.length ? 'Сбор зрелых посадок · грядки '+options.map(i=>i+1).join(', ') : 'До грядок больше трёх клеток';
  }
  const tank=part(g,n,'tank');
  if (!tank) return 'Поставь полив на резервуар';
  const status=g.crops[n.bed]<0 ? 'нет посадки' : g.watered?.[n.bed] ? 'полита' : 'сухая';
  return 'Грядка '+(n.bed+1)+' · '+status+' · воды '+(tank.liquid==='water'?tank.amount:0);
}

function harvest(g,i) {
  const kind=g.cropKinds[i], ripe=growthFor(kind);
  if (!ripe || !(g.crops[i]>=ripe)) return;
  const yieldItems=kind==='mint' ? {mint:1} : {apple:1,crop:1};
  if (!canAddStock(g,yieldItems)) return;
  for (const [item,count] of Object.entries(yieldItems)) addStock(g,item,count);
  noteHarvest(g.professions,g.cropKeys[i] || 'crop-'+i+'-legacy');
  g.crops[i]=-1;
  g.cropKinds[i]='crop';
  g.cropKeys[i]=null;
  if (g.watered) g.watered[i]=false;
}

export function update(g,n,on,dt) {
  if (n.kind==='pump') {
    const pump=part(g,n,'pump');
    if (pump) {
      pump.enabled=!!on;
      if (!on) pump.elapsed=0;
    }
  } else if (n.kind==='water') {
    // A pressure plate can power both devices. Wait for the pump's first unit.
    const i=n.bed;
    if (!on || !(dt>0) || !(g.crops[i]>=0) || g.watered?.[i]) return;
    if (drawWater(part(g,n,'tank'))) {
      g.watered ??= beds.map(()=>false);
      g.watered[i]=true;
    }
  } else if (n.kind==='harvest') {
    // Manual switches also evaluate at dt=0. Defer the edge until simulation runs.
    n.pending=!!on && (!n.on || n.pending);
    if (!n.pending || !(dt>0)) return;
    n.pending=false;
    for (const i of nearby(n)) harvest(g,i);
  }
}

export function remove(g,n) {
  if (n.kind==='pump') update(g,n,false,0);
}

// A mounted actuator cannot outlive the part required by init on reload.
export function detachIrrigation(g,d) {
  const kind=d.item==='pump' ? 'pump' : d.item==='tank' ? 'water' : null;
  if (!kind || !g.circuit) return;
  const c=g.circuit;
  const n=c.nodes.find(n=>n.kind===kind && n.x===d.x && n.y===d.y);
  if (!n) return;
  remove(g,n);
  c.links=c.links.filter(l=>l.to!==n);
  c.nodes.splice(c.nodes.indexOf(n),1);
}

// Paint only the exposed soil on either side of the plant in props.garden.
export function paintWatered(b,g,cam) {
  for (let i=0;i<beds.length;i++) {
    if (!g.watered?.[i] || g.crops[i]<0) continue;
    const x=beds[i]-cam, y=ground(beds[i]);
    for (const left of [x-8,x+5]) {
      b.r(left,y-1,3,2,'37314b');
      b.r(left,y-1,2,1,'4384a6');
      b.p(left+1,y-1,'99edec');
      b.p(left+2,y,'507da1');
    }
  }
}
