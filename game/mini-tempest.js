// The tell owns the entire pattern. Only terrain can shorten it after release.
import { TAU, sin, cos, lerp, limit, mod } from './art.js';

export const pairs={
  desert:['sandbed','dunes'],frost:['guillotine','icewheel'],
  depths:['brand','fissure'],sky:['wingbeat','windscythe'],
};
const moves={
  sandbed:['Зыбучий песок','Перепрыгни полосу песка',.68,.34,.78],
  dunes:['Гребни дюн','Встань между гребнями',.82,.58,.68],
  guillotine:['Ледяной обвал','Уйди из-под глыбы',.72,.47,.86],
  icewheel:['Ледяной каток','Перепрыгни каток',.66,.86,.61],
  brand:['Клеймо горна','Уйди с огненного креста',.83,.56,.81],
  fissure:['Разлом','Смени направление бега',.76,.94,.65],
  wingbeat:['Взмах крыльев','Отойди от крыльев',.62,.49,.82],
  windscythe:['Серп ветра','Зайди за спину сокола',.71,.76,.64],
};
const point=(x,y)=>({x,y});
const between=(p,q,t)=>point(lerp(p.x,q.x,t),lerp(p.y,q.y,t));
function ray(g,p,q,tools) {
  const x=q.x-p.x,y=q.y-p.y;
  return tools.trace(g,p,x,y,Math.hypot(x,y));
}

export function prepare(g,m,a,read,tools) {
  const [name,hint,warning,active,recovery]=moves[a.kind];
  Object.assign(a,{name,hint,warning,active,recovery,melee:false});
  const edge=x=>limit(x,m.arena.left,m.arena.right);
  const x=a.targetX,lead=edge(x+limit(read.vx*.27,-34,34)),dir=m.dir;
  const origin=a.origin=point(m.x,m.y-16);
  // A floor mark must be visible from the caster and have its own support.
  function floor(u) {
    if(edge(u)!==u) return null;
    const y=tools.floorAt(g,u,a.targetY);
    if(y===null || !tools.sight(g,origin.x,origin.y,{x:u,y})) return null;
    return point(u,y-5);
  }
  function mark(p,q,r,lo=0,hi=1) {
    a.points.push({p,q:ray(g,p,q,tools).end,r,lo,hi});
  }
  function shot(p,q,r) {
    const {end,wall}=ray(g,p,q,tools);
    const span=wall?Math.hypot(end.x-p.x,end.y-p.y)/(Math.hypot(q.x-p.x,q.y-p.y)||1):1;
    a.shot={p,q:end,r,head:p,span};
  }
  switch(a.kind) {
    case 'sandbed':
      for(let i=-6;i<=6;i++) {
        const p=floor(x+i*8);
        if(p) mark(p,point(p.x,p.y-4-3*(i&1)),4);
      }
      break;
    case 'dunes': {
      // Keep the advertised refuge even when the runner turns near an edge.
      const side=Math.sign(read.vx)||dir;
      const back=edge(lead-side*60),front=edge(lead+side*60);
      const other=Math.abs(lead-back)>=46 || Math.abs(lead-back)>Math.abs(lead-front)?back:front;
      for(const u of [lead,other]) {
        for(let i=-1;i<=1;i++) {
          const p=floor(u+i*8);
          if(p) mark(p,point(p.x,p.y-(i?23:47)),4,i?.15:0,1);
        }
      }
      break;
    }
    case 'guillotine': {
      const p=floor(x);
      if(!p) break;
      p.y-=7;
      const top=ray(g,p,point(x,p.y-85),tools).end;
      shot(top,p,11);
      break;
    }
    case 'icewheel':
      shot(point(m.x,m.y-10),point(edge(lead+dir*56),m.y-10),9);
      break;
    case 'brand': {
      const p=floor(x);
      if(!p) break;
      p.y-=21;
      for(const d of [-1,1]) for(const v of [-1,1]) {
        const dx=edge(x+d*27)-x;
        mark(p,point(x+dx,p.y+v*Math.abs(dx)*.8),4,d===v?0:.32,d===v?.68:1);
      }
      break;
    }
    case 'fissure':
      for(let i=0;i<5;i++) {
        const p=floor(lead+i*(Math.sign(read.vx)||dir)*20);
        if(p) mark(p,point(p.x,p.y-33-(i%2)*12),7,i*.16,i*.16+.36);
      }
      break;
    case 'wingbeat': {
      const far=Math.abs(x-m.x)>60 || Math.max(m.x-m.arena.left,m.arena.right-m.x)<66;
      a.melee=!far;
      if(far) a.hint='Перепрыгни порыв';
      const reach=far?Math.abs(x-m.x)+18:55;
      for(let i=0;i<=12;i++) {
        const f=i/12;
        for(const d of [-1,1]) {
          const u=edge(m.x+d*(d===dir?reach:55)*(1-.26*sin(Math.PI*f)));
          mark(origin,point(u,origin.y+lerp(far?-14:-40,11,f)),4,i/16,(i+4)/16);
        }
      }
      break;
    }
    case 'windscythe':
      shot(origin,point(edge(lead+dir*63),limit(g.h.y-17,m.y-75,m.y-15)),12);
      break;
  }
  if(!a.points.length && !a.shot) a.blocked=ray(g,origin,point(x,a.targetY-16),tools).end;
}

// A cut-off shot never reappears beyond a wall, even if the wall goes away.
function supported(g,a,p,tools) {
  if(!g || a.kind==='wingbeat') return true;
  const y=p.y+(a.kind==='brand'?26:a.kind==='guillotine'?12:5);
  return tools.floorAt(g,p.x,y)===y && tools.sight(g,a.origin.x,a.origin.y,{x:p.x,y});
}

// Each scanline sweeps its own curved leading edge, not the empty corners
// of the enclosing square. The same profile paints the three blade bands.
const bladeEdge=i=>8-i*i/10;
function scytheHits(g,dir,from,to,tools) {
  for(let i=-12;i<=12;i++) {
    const dx=dir*bladeEdge(i);
    const p=point(from.x+dx-9*dir,from.y+i);
    const q=point(to.x+dx,to.y+i);
    if(tools.lineHits(g.h,p,q) && tools.sight(g,to.x,to.y,g.h))return true;
  }
  return false;
}

export function active(g,m,a,t,dt,tools) {
  const s=a.shot;
  if(s) {
    if(s.dead) return false;
    if(a.kind==='guillotine' && !supported(g,a,s.q,tools)) {
      s.dead=true;
      return false;
    }
    const f=a.kind==='windscythe'?t:t*t;
    const next=between(s.p,s.q,limit(f/(s.span||1)));
    const {end,wall}=ray(g,s.head,next,tools);
    const hit=a.kind==='windscythe'?scytheHits(g,m.dir,s.head,end,tools):tools.lineHits(g.h,s.head,end,s.r);
    s.head=end;
    if(wall || f>=s.span) s.dead=true;
    return hit;
  }
  return a.points.some(({p,q,r,lo,hi})=>t>=lo && t<=hi && supported(g,a,p,tools) &&
    tools.lineHits(g.h,p,ray(g,p,q,tools).end,r));
}

const palettes={
  desert:['964738','f1a441','fff3a5'],frost:['426bb6','82dcff','f3ffff'],
  depths:['a22640','ff642e','fff39e'],sky:['50619d','8ad9f5','ffffdf'],
};

export function draw(b,m,a,cam,live,t,g,tools) {
  const [dark,mid,lit]=palettes[m.biome],k=a.kind;
  function warning(p,q,r) {
    const n=Math.max(1,Math.ceil(Math.hypot(q.x-p.x,q.y-p.y)/3));
    const vertical=Math.abs(q.y-p.y)>Math.abs(q.x-p.x);
    for(let i=0;i<=n;i++) {
      const pos=between(p,q,i/n);
      for(const d of [-r,r]) b.p(pos.x-cam+(vertical?d:0),pos.y+(vertical?0:d),mod(i-12*t,5)<2?lit:mid);
    }
    const bead=between(p,q,mod(2*t,1));
    b.oval(bead.x-cam,bead.y,1,1,lit);
  }
  if(a.blocked) {
    warning(a.origin,a.blocked,2);
    b.star(a.blocked.x-cam,a.blocked.y,3,lit);
    return;
  }
  if(a.shot) {
    const {p,q,r,head,dead}=a.shot;
    if(dead) return;
    if(!live) warning(p,q,r);
    const x=head.x-cam,y=head.y;
    if(k==='guillotine') {
      b.poly(dark,x-r,y-7,x,y-11,x+r,y-7,x+r,y+5,x,y+11,x-r,y+5);
      b.poly(mid,x-r+2,y-6,x,y-9,x+r-2,y-6,x,y+9);
      b.poly(lit,x-r+3,y-5,x+2,y-8,x-3,y+3);
      for(let i=-1;i<=1;i++) b.line(x+i*8,y-9,x+i*8,y-10-mod(t*24+i*6,12),mid);
    } else if(k==='icewheel') {
      b.oval(x,y,r,r,dark);
      b.oval(x,y,r-2,r-2,mid);
      for(let i=0;i<6;i++) {
        const theta=TAU*(i/6+m.dir*t*1.6);
        b.line(x,y,x+r*cos(theta),y+r*sin(theta),lit,2);
      }
    } else {
      for(let j=0;j<3;j++) for(let i=-12;i<=12;i++) {
        const u=x+m.dir*(bladeEdge(i)-j*4);
        b.line(u,y+i,u-m.dir*(3-j),y+i,[lit,mid,dark][j]);
        if(mod(i-32*t,7)<1) b.p(u-m.dir*7,y+i,lit);
      }
    }
    return;
  }
  for(const s of a.points) {
    const {p,r,lo,hi}=s;
    if(live && (t>hi || !supported(g,a,p,tools))) continue;
    const q=live && g?ray(g,p,s.q,tools).end:s.q;
    const x=p.x-cam,y=p.y,u=q.x-cam,v=q.y;
    if(!live || t<lo) {
      if(k!=='wingbeat' || lo===0 || hi===1) warning(p,q,r);
      b.oval(u,v,1,1,mod(t*3-lo,1)<.5?lit:mid);
      continue;
    }
    b.line(x,y,u,v,dark,2*r+1);
    b.line(x,y,u,v,mid,2*r-1);
    if(k==='sandbed' || k==='dunes') {
      for(let j=0;j<7;j++) {
        const h=mod(j/7+t*2,1);
        b.line(x-3,lerp(y,v,h),x+3,lerp(y,v,h)+sin(t*22+j)*2,j%2?lit:dark);
      }
    } else if(k==='fissure') {
      for(let i=-5;i<=5;i+=2) b.line(x+i,y,x+i*.6,lerp(y,v,.68+.31*sin(t*35+i)),lit,2);
      b.star(u,v,3,lit);
    } else {
      b.line(x,y,u,v,lit,2);
      const spark=between(p,q,mod(t*3+lo,1));
      b.star(spark.x-cam,spark.y,3,lit);
      if(k==='wingbeat') b.line(u,v,u-m.dir*5,v-4,lit);
    }
  }
}
