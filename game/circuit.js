import { CELL } from './grid.js';
import { doorAt, setDoorOpen } from './house.js';
import { minutesAt } from './calendar.js';
import { mod } from './art.js';
import { paintEditor } from './circuit-art.js';
export { paintCircuitWorld } from './circuit-art.js';

const tools = {
  lever:'Рычаг', switch:'Тумблер', button:'Кнопка', motion:'Движение', pressure:'Плита',
  time:'Время', timer:'Таймер', and:'И', or:'ИЛИ', not:'НЕ', wire:'Провод',
};
const ports = {and:2, or:2, not:1, timer:1, door:1};
const manual = n => ['lever','switch','button'].includes(n.kind);
const maxNodes = 128;
const settings={motion:[1,6,3],time:[0,1439,1080],timer:[1,60,5],button:[1,10,2]};
const aligned = x => Number.isSafeInteger(x) && x % CELL===0;
const validCell = (g,x,y) => aligned(x) && aligned(y) &&
  x+CELL>g.map.west && x<g.map.east && y>=g.map.top+32 && y<g.map.bottom;
const same = (a,b) => a.x===b.x && a.y===b.y;

export function canWire(g) {
  if (g.circuit?.nodes.length) return true;
  return Object.values(g.grid.chunks).some(chunk => Object.entries(chunk).some(([key,cell])=>{
    if (cell.front!=='doorBottom' && cell.front!=='openDoorBottom') return false;
    const [x,y]=key.split(',').map(Number);
    return !!doorAt(g,x*CELL,y*CELL);
  }));
}

export function wiredDoor(g,door) {
  return !!door && !!g.circuit?.nodes.some(n=>n.kind==='door' && same(n,door));
}

function node({x,y,kind,value,on,elapsed}) {
  const n={x,y,kind,on:false};
  if (kind==='lever' || kind==='switch') n.on=on===true;
  if (settings[kind]) {
    const [min,max,initial]=settings[kind];
    n.value=Number.isInteger(value) && value>=min && value<=max ? value : initial;
  }
  if (kind==='button' || kind==='timer') {
    const limit=kind==='timer' ? 2*n.value : n.value;
    n.elapsed=Number.isFinite(elapsed) && elapsed>=0 && elapsed<=limit ? elapsed : 0;
  }
  return n;
}

// Only explicit endpoints join. Crossing wires never merge, even within one colour.
function connect(c,from,to,color) {
  if (!from || !to || from.kind==='door' || !Number.isInteger(color) || color<0 || color>2)
    return 'Выбери источник';
  // Both clicks are within three cells of the player. A door also accepts its top half.
  if (Math.hypot(from.x-to.x,from.y-to.y)>7*CELL) return 'Слишком далеко';
  const inputs=c.links.filter(l=>l.to===to);
  if (!ports[to.kind]) return 'Нужен вход логики, таймера или двери';
  if (inputs.length>=ports[to.kind] || inputs.some(l=>l.from===from)) return 'Вход занят';
  const upstream=new Set([from]);
  for (const current of upstream) {
    if (current===to) return 'Петля в схеме';
    for (const l of c.links) if (l.to===current) upstream.add(l.from);
  }
  c.links.push({from,to,color});
  return '';
}

function prune(g,disconnect=true) {
  const c=g.circuit;
  const dead=new Set(c.nodes.filter(n=>n.kind==='door' && doorAt(g,n.x,n.y)?.y!==n.y));
  c.links=c.links.filter(l=>!dead.has(l.to));
  const connected=new Set(c.links.map(l=>l.to));
  c.nodes=c.nodes.filter(n=>{
    if (n.kind!=='door' || connected.has(n)) return true;
    if (disconnect && !dead.has(n)) setDoorOpen(g,n,false);
    return false;
  });
}

export function restoreCircuit(g,save) {
  const c=g.circuit={nodes:[],links:[]};
  const data=save?.circuit;
  if (!Array.isArray(data?.nodes) || !Array.isArray(data.links)) return;
  const nodes=data.nodes.slice(0,maxNodes).map(raw=>{
    if (!raw || !validCell(g,raw.x,raw.y) || c.nodes.some(n=>same(n,raw))) return;
    if (raw.kind==='door') {
      if (doorAt(g,raw.x,raw.y)?.y!==raw.y) return;
    } else if (typeof raw.kind!=='string' || !Object.hasOwn(tools,raw.kind) || raw.kind==='wire') return;
    const n=node(raw);
    c.nodes.push(n);
    return n;
  });
  for (const l of data.links.slice(0,maxNodes*2)) {
    if (Number.isInteger(l?.from) && Number.isInteger(l.to)) connect(c,nodes[l.from],nodes[l.to],l.color);
  }
  prune(g,false);
  tickCircuit(g,0);
}

export function circuitDelta(g) {
  const c=g.circuit;
  if (!c?.nodes.length) return {};
  const index=new Map(c.nodes.map((n,i)=>[n,i]));
  return {circuit:{
    nodes:c.nodes.map(n=>({...n})),
    links:c.links.map(l=>({from:index.get(l.from),to:index.get(l.to),color:l.color})),
  }};
}

function signal(g,n,inputs,dt) {
  const h=g.h;
  switch (n.kind) {
    case 'motion': return Math.hypot(n.x+8-h.x,n.y+8-(h.y-16))<=n.value*CELL;
    case 'pressure': return h.grounded && h.x>=n.x && h.x<n.x+CELL && Math.abs(h.y-n.y-CELL)<1;
    case 'time': return mod(Math.floor(minutesAt(g.clock)),1440)===n.value;
    case 'button':
      n.elapsed=Math.max(0,n.elapsed-dt);
      return n.elapsed>1e-9;
    case 'timer':
      n.elapsed=inputs.length && !inputs[0] ? 0 : mod(n.elapsed+dt,2*n.value);
      if (Math.abs(n.elapsed-Math.round(n.elapsed))<1e-9) n.elapsed=Math.round(n.elapsed)%(2*n.value);
      return n.elapsed>=n.value;
    case 'and': return inputs.length===2 && inputs.every(Boolean);
    case 'or': return inputs.some(Boolean);
    case 'not': return inputs.length===1 && !inputs[0];
    case 'door':
      setDoorOpen(g,n,inputs[0]);
      return inputs[0];
    default: return n.on;
  }
}

export function tickCircuit(g,dt) {
  const c=g.circuit;
  if (!c?.nodes.length) return;
  if (c.nodes.some(n=>n.kind==='door' && doorAt(g,n.x,n.y)?.y!==n.y)) prune(g);
  const inputs=new Map(), seen=new Set();
  for (const l of c.links) {
    if (!inputs.has(l.to)) inputs.set(l.to,[]);
    inputs.get(l.to).push(l.from);
  }
  // connect rejects cycles. Memoize so a shared timer advances exactly once per step.
  function read(n) {
    if (!seen.has(n)) {
      n.on=signal(g,n,(inputs.get(n) ?? []).map(read),dt);
      seen.add(n);
    }
    return n.on;
  }
  for (const n of c.nodes) read(n);
}

export function circuitPrompt(g) {
  let best=null, distance=Infinity;
  for (const n of g.circuit?.nodes ?? []) {
    if (!manual(n)) continue;
    const dx=n.x+8-g.h.x, dy=n.y+8-(g.h.y-16);
    const d=Math.hypot(dx,dy);
    if (Math.abs(dx)>24 || Math.abs(dy)>24 || d>=distance) continue;
    distance=d;
    const action=n.kind==='button'?'Нажать':n.on?'Выключить':'Включить';
    best={type:'circuit',label:action+' · '+tools[n.kind],x:n.x+8,y:n.y+16,entity:n,slot:3};
  }
  return best;
}

export function useCircuit(g,n) {
  if (!n || circuitPrompt(g)?.entity!==n) return false;
  if (n.kind==='button') n.elapsed=n.value;
  else n.on=!n.on;
  tickCircuit(g,0);
  return true;
}

export function openCircuit(g) {
  tickCircuit(g,0);
  return {tool:'lever',color:0,from:null,selected:null,hint:''};
}

export function paintCircuit(b,g,app) {
  paintEditor(b,g,app,tools,circuitCell(g,app,app.px,app.py));
}

function circuitCell(g,app,x,y) {
  const cell={x:Math.floor((x+app.cam)/CELL)*CELL,y:Math.floor((y-app.viewTop)/CELL)*CELL};
  const door=doorAt(g,cell.x,cell.y);
  // A door can be built later over a device. Keep that device selectable for removal.
  const n=g.circuit.nodes.find(n=>same(n,cell)) ??
    (door && g.circuit.nodes.find(n=>same(n,door)));
  const near=validCell(g,cell.x,cell.y) && Math.hypot(cell.x+8-g.h.x,cell.y+8-g.h.y+16)<=3*CELL;
  return {cell,near,door,n};
}

function wire(g,state,n,door) {
  const c=g.circuit;
  if (!state.from) {
    if (!n || n.kind==='door') return 'Сначала выбери источник';
    state.from=n;
    return '';
  }
  if (!n && !door) return 'Выбери дверь, таймер или логику';
  if (!n && c.nodes.length>=maxNodes) return 'Достигнут предел устройств';
  const to=n ?? node({...door,kind:'door'});
  const {from,color}=state;
  state.from=null;
  const existing=c.links.find(l=>l.from===from && l.to===to && l.color===color);
  if (existing) {
    c.links.splice(c.links.indexOf(existing),1);
    prune(g);
    return 'Провод снят';
  }
  const error=connect(c,from,to,color);
  if (error) return error;
  if (!n) c.nodes.push(to);
  return 'Подключено';
}

export function clickCircuit(g,app,x,y,secondary,hitId) {
  const s=app.circuit, c=g.circuit;
  s.hint='';
  if (hitId==='done') return true;
  if (hitId && Object.hasOwn(tools,hitId)) {
    Object.assign(s,{tool:hitId,from:null,selected:null});
  } else if (['color0','color1','color2'].includes(hitId)) {
    Object.assign(s,{color:Number(hitId.at(-1)),tool:'wire',selected:null});
  } else if (hitId) {
    const n=s.selected;
    if (n && ['minus','plus','hourMinus','hourPlus'].includes(hitId)) {
      const step={minus:-1,plus:1,hourMinus:-60,hourPlus:60}[hitId];
      if (settings[n.kind]) {
        const [min,max]=settings[n.kind];
        n.value=min+mod(n.value-min+step,max-min+1);
        if ('elapsed' in n) n.elapsed=0;
      }
    }
  } else {
    const {near,n,door,cell}=circuitCell(g,app,x,y);
    if (secondary && s.from) s.from=null;
    else if (!near) s.hint='Подойди ближе · до трёх клеток';
    else if (secondary) {
      s.selected=null;
      if (n) {
        c.links=c.links.filter(l=>l.from!==n && l.to!==n);
        if (n.kind!=='door') c.nodes.splice(c.nodes.indexOf(n),1);
        prune(g);
      }
    } else if (s.tool==='wire') s.hint=wire(g,s,n,door);
    else if (n || door) {
      s.selected=n;
      if (door) s.hint='Подключи провод от источника к двери';
    } else if (c.nodes.length>=maxNodes) s.hint='Достигнут предел устройств';
    else {
      s.selected=node({...cell,kind:s.tool});
      c.nodes.push(s.selected);
    }
  }
  tickCircuit(g,0);
  return false;
}
