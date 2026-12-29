import { machines, machineNames } from './machines.js';
import { paintMachine } from './machine-art.js';
import { text } from './type.js';
import { minutesAt } from './calendar.js';

const ink='241c32', gold='ffcf77', ivory='ffeac4', green='91ffc0';
const colors=['ff705c','63caff','ffc83f'];
const pad=n=>String(n).padStart(2,'0');
const time=m=>pad(Math.floor(m/60)%24)+':'+pad(Math.floor(m%60));

function device(b,n,x,y,selected) {
  const light=n.on?green:'b29692';
  if (n.kind==='door') {
    b.r(x+4,y+4,8,8,ink);
    b.r(x+6,y+6,4,4,light);
    return;
  }
  if (n.kind==='pressure') {
    b.r(x,y+12,16,4,selected?gold:ink);
    b.r(x+1,y+(n.on?14:12),14,2,light);
    return;
  }
  b.r(x+1,y+1,14,14,selected?gold:ink);
  b.r(x+2,y+2,12,12,'674054');
  b.r(x+3,y+3,10,10,'352b43');
  if (n.kind==='lever') {
    const u=x+(n.on?11:5);
    b.line(x+8,y+11,u,y+5,ivory,2);
    b.r(u-2,y+3,4,4,light);
  } else if (n.kind==='button') {
    b.r(x+4,y+5,8,7,'833845');
    b.r(x+4,y+(n.on?6:4),8,5,n.on?green:colors[0]);
  } else if (n.kind==='switch') {
    b.r(x+3,y+6,10,4,ink);
    b.r(x+(n.on?8:3),y+5,5,6,light);
  } else if (n.kind==='time' || n.kind==='timer') {
    b.r(x+4,y+4,8,8,light);
    b.r(x+5,y+5,6,6,ink);
    b.line(x+8,y+5,x+8,y+8,ivory);
    b.line(x+8,y+8,x+(n.kind==='timer'?6:10),y+8,ivory);
  } else if (n.kind==='motion') {
    b.r(x+3,y+6,10,4,light);
    b.r(x+5,y+5,6,6,light);
    b.r(x+7,y+6,2,4,ink);
  } else if (!paintMachine(b,n,x,y)) text(b,{and:'И',or:'Л',not:'!'}[n.kind],x+8,y+4,light,.5);
  b.r(x+6,y+12,4,2,light);
}

function wire(b,x,y,u,v,color,on) {
  b.line(x,y,u,v,ink,3);
  b.line(x,y,u,v,colors[color],on?2:1);
  if (on) b.r((x+u)/2-1,(y+v)/2-1,3,3,ivory);
}

export function paintCircuitWorld(b,g,cam,state) {
  const c=g.circuit;
  if (!c?.nodes.length) return;
  for (const {from,to,color} of c.links) {
    if (Math.min(from.x,to.x)>cam+b.w || Math.max(from.x,to.x)<cam-16) continue;
    wire(b,from.x+8-cam,from.y+8,to.x+8-cam,to.y+8,color,from.on);
  }
  for (const n of c.nodes) {
    const machine=machines[n.kind];
    if (machine?.paint) {
      machine.paint(b,g,cam,n);
      if (n===state?.selected || n===state?.from) b.r(n.x-cam,n.y,16,2,gold);
      continue;
    }
    if (n.x<cam-16 || n.x>cam+b.w) continue;
    device(b,n,n.x-cam,n.y,n===state?.selected || n===state?.from);
  }
}

function hint(g,s,n,tools) {
  if (s.hint) return s.hint;
  if (n && machines[n.kind]) return machines[n.kind].hint(g,n);
  if (s.from) return 'Выбери вход или дверь · повтор соединения снимает провод · ПКМ отмена';
  if (s.tool==='wire') return 'Источник, затем вход или дверь · повтор того же цвета снимает провод';
  if (n?.kind==='pressure') return 'Плита · ставь в клетке над полом, наступи на неё';
  if (n?.kind==='timer') return 'Таймер меняет сигнал через интервал · вход разрешает отсчёт';
  if (n?.kind==='motion') return 'Радиус в клетках от центра героя';
  if (n?.kind==='time') return 'Включается на одну игровую минуту каждые сутки';
  if (n?.kind==='and' || n?.kind==='or') return tools[n.kind]+' · два входа';
  if (n?.kind==='not') return 'НЕ · один вход';
  return 'ЛКМ поставить или выбрать · ПКМ снять · E в игре нажать или переключить';
}

export function paintEditor(b,g,app,tools,cursor) {
  const s=app.circuit, n=s.selected, left=Math.floor((b.w-504)/2);
  b.offsetY=app.viewTop;
  paintCircuitWorld(b,g,app.cam,s);
  b.offsetY=0;
  const x=cursor.cell.x-app.cam,y=cursor.cell.y+app.viewTop;
  if (cursor.near) {
    b.shade(x,y,16,16,gold,.22);
    b.r(x,y,16,1,gold);
    b.r(x,y+15,16,1,gold);
    b.r(x,y,1,16,gold);
    b.r(x+15,y,1,16,gold);
    if (s.from) wire(b,s.from.x+8-app.cam,s.from.y+8+app.viewTop,x+8,y+8,s.color,false);
  }
  function button(id,dx,dy,w,label,chosen=false,color=gold) {
    const x=left+dx;
    const hover=app.px>=x && app.px<x+w && app.py>=dy && app.py<dy+18;
    app.hits.push({id,x,y:dy,w,h:18});
    b.r(x,dy,w,18,chosen?color:hover?ivory:'785264');
    b.r(x+1,dy+1,w-2,16,chosen?'694552':ink);
    text(b,label,x+w/2,dy+5,chosen?color:ivory,.5);
  }
  b.r(left,3,504,67,ink);
  text(b,'Монтаж',left+9,11,gold);
  text(b,time(minutesAt(g.clock)),left+61,11,ivory);
  for (const [i,id] of ['lever','switch','button','motion','pressure','time'].entries())
    button(id,104+i*56,6,54,tools[id],s.tool===id);
  button('done',442,6,58,'Готово');
  for (const [i,id] of ['and','or','not','timer','wire'].entries())
    button(id,4+i*61,27,59,tools[id],s.tool===id);
  for (const [i,label] of ['Красный','Голубой','Жёлтый'].entries()) {
    button('color'+i,310+i*64,27,62,label,s.color===i,colors[i]);
    b.r(left+315+i*64,42,52,2,colors[i]);
  }
  for (const [i,id] of Object.keys(machineNames).entries())
    button(id,4+i*62,48,60,tools[id],s.tool===id);
  app.hits.push({id:'panel',x:left,y:3,w:504,h:67});
  const bottom=b.h-41;
  b.r(left,bottom,504,38,ink);
  const value=n?.kind==='time'?time(n.value):n?.value+' '+(n?.kind==='motion'?'кл.':'с');
  text(b,(n?tools[n.kind] ?? 'Дверь':tools[s.tool])+(n?.on?' · вкл':''),left+9,bottom+8,green);
  if (n && machines[n.kind]) {
    const actions=machines[n.kind].actions(g,n);
    const span=Math.floor(370/Math.max(1,actions.length));
    actions.forEach(({id,label},i)=>button('machine:'+id,128+i*span,bottom+3,span-3,label));
  } else if (n?.value!=null) {
    if (n.kind==='time') {
      button('hourMinus',156,bottom+3,45,'-1 ч');
      button('hourPlus',307,bottom+3,45,'+1 ч');
    }
    button('minus',204,bottom+3,26,'-');
    text(b,value,left+254,bottom+9,gold,.5);
    button('plus',278,bottom+3,26,'+');
  }
  if (!n || !machines[n.kind]) text(b,'Esc · в игру',left+494,bottom+8,ivory,1);
  text(b,hint(g,s,n,tools),left+9,bottom+25,ivory);
  app.hits.push({id:'footer',x:left,y:bottom,w:504,h:38});
}
