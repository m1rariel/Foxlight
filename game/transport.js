import { CELL } from './grid.js';
import { blocked } from './terrain.js';
import { materials, removeStock, addStock, stackName } from './inventory.js';
import { woodSpecies } from './backpack.js';
export { paint } from './transport-art.js';

const speed = 3 * CELL;
const maxLength = 16;
const direction = n => n.kind==='lift' ? (n.dir<0?'Вверх':'Вниз') : (n.dir<0?'Влево':'Вправо');
const feet = n => n.y+CELL+(n.kind==='lift'?n.dir*n.travel:0);
const center = n => n.x+8+(n.kind==='cart'?n.dir*n.travel:0);
const touches = (h,n) => Math.abs(h.x-center(n)) < 8+6;
const material = c => materials.includes(c?.item) && c.item!=='bow' && !c.instanceId && !c.favorite;
const unit = c => ({item:c.item,count:1,...(woodSpecies(c) && {species:c.species})});

export function init(g,n,raw={}) {
  // A later build can obstruct an existing route. Keep its saved cargo intact.
  if (!raw.kind && obstructed(g,n.x+8,n.y+CELL,8,CELL))
    return 'Для монтажа нужна свободная клетка';
  n.dir = raw.dir===1 || raw.dir===-1 ? raw.dir : n.kind==='lift' ? -1 : 1;
  n.length = Number.isInteger(raw.length) && raw.length>=1 && raw.length<=maxLength ? raw.length : 4;
  n.travel = Number.isFinite(raw.travel) && raw.travel>=0 && raw.travel<=n.length*CELL ? raw.travel : 0;
  if (n.kind==='belt') {
    n.cargo = material(raw.cargo) && raw.cargo.count===1 ? unit(raw.cargo) : null;
    if (!n.cargo) n.travel=0;
    n.phase = Number.isFinite(raw.phase) && raw.phase>=0 && raw.phase<8 ? raw.phase : 0;
  } else n.returning = raw.returning===true;
}

// Like cloud floors, platforms catch a downward crossing, never an upward jump.
export function transportFloor(g,h,nextY) {
  let bottom=Infinity;
  for (const n of g.circuit?.nodes ?? []) {
    if ((n.kind!=='lift' && n.kind!=='cart') || !touches(h,n)) continue;
    const y=feet(n);
    if (h.y<=y && nextY>=y) bottom=Math.min(bottom,y);
  }
  return bottom;
}

function obstructed(g,x,y,width,height) {
  return x<g.map.west+12 || x>g.map.east-12 || blocked(g,x,y,width,height);
}

export function update(g,n,on,dt) {
  if (!on) return;
  const belt=n.kind==='belt', lift=n.kind==='lift', end=n.length*CELL;
  // Remember the target across pauses and reloads. A held signal never rebounds.
  if (!belt && !n.on && (n.travel===0 || n.travel===end)) n.returning=n.travel===end;
  if (!(dt>0)) return;
  const distance=speed*dt;
  if (belt) {
    n.phase=(n.phase+distance)%8;
    if (!n.cargo) return;
  }
  const target=!belt && n.returning ? 0 : end;
  const h=g.h;
  const rider=!belt && !g.noclip && !g.respawn && h.hp>0 && h.grounded && !h.climbing &&
    h.vy===0 && !g.drop && Math.abs(h.y-feet(n))<1e-6 && touches(h,n);
  // Sweep at most a pixel per step, including large simulation ticks.
  const goal=target===0 ? Math.max(0,n.travel-distance) : Math.min(end,n.travel+distance);
  while (n.travel!==goal) {
    const next=goal>n.travel ? Math.min(goal,n.travel+1) : Math.max(goal,n.travel-1);
    const dx=lift?0:n.dir*(next-n.travel), dy=lift?n.dir*(next-n.travel):0;
    const x=lift?n.x+8:n.x+8+n.dir*next, y=n.y+CELL+(lift?n.dir*next:0);
    if (obstructed(g,x,y,8,belt?16:8) || (rider && obstructed(g,h.x+dx,h.y+dy,6,32))) break;
    n.travel=next;
    if (rider) {
      h.x+=dx;
      h.y=y;
    }
  }
}

function sourceSlot(g) {
  const slot=g.pack.quick[g.quickSlot]?.slot;
  return material(g.pack.cells[slot]) ? slot : g.pack.cells.findIndex(material);
}

export function actions(g,n) {
  const list=[{id:'direction',label:direction(n)},{id:'length',label:'Путь '+n.length+' кл.'}];
  if (n.kind==='belt') list.push({id:'cargo',label:n.cargo?'Забрать':'Выложить'});
  return list;
}

export function hint(g,n) {
  const route=direction(n)+' · '+n.length+' кл. · ';
  if (n.kind!=='belt') return route+'На конечной выключи и включи для возврата';
  const c=n.cargo ?? g.pack.cells[sourceSlot(g)];
  return (route+(c?(n.cargo?'На ленте — ':'Выложить — ')+stackName(c):'Нужен материал в рюкзаке')).slice(0,65);
}

export function remove(g,n) {
  if (n.kind==='belt' && n.cargo) {
    if (!addStock(g,n.cargo.item,1,n.cargo.species)) return 'Освободи место в рюкзаке';
    n.cargo=null;
    n.travel=0;
  }
  return '';
}

export function configure(g,n,id) {
  if (id==='cargo' && n.kind==='belt') {
    if (n.cargo) return remove(g,n) || 'Предмет в рюкзаке';
    const slot=sourceSlot(g), c=g.pack.cells[slot];
    if (!c || !removeStock(g,c.item,1,slot)) return 'Нужен материал в рюкзаке';
    n.cargo=unit(c);
    n.travel=0;
    return hint(g,n);
  }
  if (id!=='direction' && id!=='length') return '';
  if (n.cargo) return 'Сначала забери предмет с ленты';
  if (n.travel) return 'Сначала верни транспорт к началу пути';
  if (id==='direction') n.dir*=-1;
  else n.length=n.length%maxLength+1;
  return hint(g,n);
}
