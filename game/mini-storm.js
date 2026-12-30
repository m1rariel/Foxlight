// Attack geometry samples the hero only when winding up.
import { limit, lerp, mod, round, sin, cos, TAU } from './art.js';

const moves={
  mandibles:['Смыкание жвал','Зайди за спину',.58,.29,.82],
  sirocco:['Песчаный вихрь','Пропусти вихрь туда и обратно',.72,.96,.58],
  icicles:['Ледяная гряда','Встань между пиками',.8,.72,.7],
  rime:['Ледяное дыхание','Уйди за спину',.65,.55,.92],
  cinders:['Огненный вал','Перепрыгни волну',.61,.68,.79],
  magma:['Сгусток магмы','Уйди с дуги',.74,.81,.64],
  skim:['Бреющий полёт','Перепрыгни сокола',.59,.48,.86],
  quills:['Стальные перья','Уйди за спину сокола',.83,.77,.7],
};

export function plan(m,h,read) {
  const {turn,last,vx,still,air,pressure,miss}=read;
  const dir=Math.sign(h.x-m.x)||m.dir||1,d=Math.abs(h.x-m.x);
  const ahead=limit(vx*.26,-36,36),movingAway=dir*vx>32;
  function choose(goal,speed,...options) {
    return {goal:limit(goal,m.arena.left,m.arena.right),speed,
      kind:turn?options.find(k=>k!==last):'native'};
  }
  switch(m.biome) {
    case 'desert': {
      // Intercept a runner. After a bite, peel away to wind up the vortex.
      const close=d<=48,withdraw=last==='mandibles'||pressure>.36;
      const goal=h.x+ahead-dir*(withdraw?93:26);
      if(close) return choose(goal,withdraw?100:75,'mandibles','sirocco');
      return movingAway || air>.32 || miss
        ? choose(goal,112,'sirocco','native')
        : choose(goal,85,'native','sirocco');
    }
    case 'frost': {
      // Kite from one flank until cornered, then move to the other.
      const flank=read.facing||dir;
      const room=flank>0?h.x-m.arena.left:m.arena.right-h.x;
      // Follow the ridge in with breath, then retreat for the next volley.
      const gap=last==='icicles'?32:pressure>.24?120:86;
      const goal=h.x+(room<60?flank:-flank)*gap;
      if(d<61) return choose(goal,82,'rime','icicles');
      return still>.32 || movingAway || miss
        ? choose(goal,64,'icicles','native')
        : choose(goal,51,'native','icicles');
    }
    case 'depths': {
      // The furnace pushes forward to split the arena with its ground wave.
      const centre=(m.arena.left+m.arena.right)/2;
      const flank=read.facing||dir;
      const room=flank>0?h.x-m.arena.left:m.arena.right-h.x;
      const goal=last==='cinders'
        ? h.x+(room<42?flank:-flank)*68
        : lerp(h.x,centre,.38);
      if(air>.28 || d>96) return choose(goal,60,'magma','native');
      if(still>.55 && pressure<.16) return choose(goal,42,'native','cinders');
      return choose(goal,pressure>.2?74:55,'cinders','magma');
    }
    case 'sky': {
      // Change take-off side after a miss, keeping a runway for the low pass.
      const side=miss?-(read.facing||dir):dir,goal=h.x+ahead-side*92;
      if(air>.23 || still>.45) return choose(goal,112,'quills','native');
      if(d<100 || pressure>.15) return choose(goal,133,'skim','quills');
      return choose(goal,122,'native','quills');
    }
  }
}

const point=(x,y)=>({x,y});
const between=(p,q,t)=>point(lerp(p.x,q.x,t),lerp(p.y,q.y,t));
function ray(g,p,q,tools) {
  const dx=q.x-p.x,dy=q.y-p.y;
  return tools.trace(g,p,dx,dy,Math.hypot(dx,dy));
}

export function prepare(g,m,a,read,tools) {
  const [name,hint,warning,active,recovery]=moves[a.kind];
  Object.assign(a,{name,hint,warning,active,recovery});
  const edge=x=>limit(x,m.arena.left,m.arena.right);
  const lead=edge(a.targetX+limit(read.vx*.31,-42,42));
  const mouth=point(m.x,m.y-19);
  // A stroke occupies its whole segment for a specified part of the strike.
  // A shot only occupies the moving tip, even over multiple path segments.
  const stroke=(p,q,r,lo,hi)=>a.points.push({p,q:ray(g,p,q,tools).end,r,lo,hi});
  function shot(p,targets,r,lo=0,hi=1) {
    const path=[{...p,t:lo}];
    for(const [i,target] of targets.entries()) {
      const prev=path.at(-1),{end,wall}=ray(g,prev,target,tools);
      const f=wall?Math.hypot(end.x-prev.x,end.y-prev.y)/(Math.hypot(target.x-prev.x,target.y-prev.y)||1):1;
      path.push({...end,t:lerp(lo,hi,(i+f)/targets.length)});
      if(wall) break;
    }
    (a.shots??=[]).push({path,r,head:p});
  }
  switch(a.kind) {
    case 'mandibles':
      a.melee=true;
      for(let i=0;i<8;i++) for(const side of [-1,1]) {
        const f=i/7;
        stroke(mouth,point(edge(m.x+m.dir*(36+12*f)),mouth.y+side*(16-16*f)),3,i/8,(i+1)/8);
      }
      break;
    case 'sirocco': {
      const end=point(edge(lead+m.dir*39),limit(g.h.y-15,m.y-84,m.y-10));
      const turn=ray(g,mouth,end,tools).end;
      shot(mouth,[turn,mouth],7);
      break;
    }
    case 'icicles': {
      // When the hero is behind cover, grow the row on this side of it.
      // Each spike still needs its own floor and clear path from the beast.
      const base=point(m.x,m.y-12);
      const {end,wall}=ray(g,base,point(lead,a.targetY-12),tools);
      const centre=wall?edge(end.x-Math.sign(end.x-m.x)*12):lead;
      for(const offset of [0,-44,44]) {
        const x=centre+m.dir*offset;
        if(x!==edge(x)) continue;
        const y=tools.floorAt(g,x,a.targetY);
        if(y===null || !tools.sight(g,m.x,m.y-12,{x,y})) continue;
        const lo=offset===0?0:.32;
        stroke(point(x,y-6),point(x,y-58),6,lo,lo+.68);
      }
      break;
    }
    case 'rime':
      for(let i=0;i<13;i++) {
        const f=i/12;
        stroke(mouth,point(edge(m.x+m.dir*(69-22*f)),m.y-6-65*f),4,i/15,(i+3)/15);
      }
      break;
    case 'cinders':
      for(const dir of [-1,1]) {
        const end=edge(m.x+dir*148);
        if(Math.abs(end-m.x)>1) shot(point(m.x,m.y-8),[point(end,m.y-8)],7);
      }
      break;
    case 'magma': {
      const landing=point(lead,(tools.floorAt(g,lead,a.targetY)??a.targetY)-7);
      const arc=[];
      for(let i=1;i<=16;i++) {
        const f=i/16,p=between(mouth,landing,f);
        p.y-=4*61*f*(1-f);
        arc.push(p);
      }
      shot(mouth,arc,6);
      break;
    }
    case 'skim': {
      a.melee=true;
      const probe={...m};
      tools.moveBody(g,probe,edge(m.x+m.dir*142),m.y);
      a.points=[point(m.x,m.y-12),point(probe.x,probe.y-12)];
      break;
    }
    case 'quills': {
      tools.moveBody(g,m,m.x,m.y-62);
      a.startY=m.y;
      const origin=point(m.x,m.y-13);
      for(const [i,offset] of [0,-43,43].entries()) {
        const x=lead+m.dir*offset;
        if(x!==edge(x)) continue;
        const y=tools.floorAt(g,x,a.targetY)??a.targetY;
        shot(origin,[point(x,y-3)],3,i*.13,.74+i*.13);
      }
      break;
    }
  }
}

// A wall added during wind-up can shorten a stroke, never extend it.
function visibleStroke(g,m,a,s,tools) {
  if(!g) return s.q;
  if(a.kind==='icicles' && !tools.sight(g,m.x,m.y-12,{x:s.p.x,y:s.p.y+6})) return null;
  return ray(g,s.p,s.q,tools).end;
}

export function active(g,m,a,t,dt,tools) {
  if(a.kind==='skim') {
    const old=point(m.x,m.y-12),p=between(...a.points,t);
    tools.moveBody(g,m,p.x,p.y+12);
    return tools.lineHits(g.h,old,point(m.x,m.y-12),12);
  }
  let hit=false;
  for(const s of a.points) {
    if(t<s.lo || t>s.hi) continue;
    const q=visibleStroke(g,m,a,s,tools);
    if(q && tools.lineHits(g.h,s.p,q,s.r)) hit=true;
  }
  for(const shot of a.shots??[]) {
    const {path,r}=shot;
    if(shot.dead || t<path[0].t) continue;
    for(let i=1;i<path.length && !shot.dead;i++) {
      const p=path[i-1],q=path[i];
      if(t<p.t || t-dt/a.active>q.t) continue;
      const next=between(p,q,limit((t-p.t)/(q.t-p.t||1)));
      const {end,wall}=ray(g,shot.head,next,tools);
      if(tools.lineHits(g.h,shot.head,end,r)) hit=true;
      shot.head=end;
      if(wall) shot.dead=true;
    }
    if(t>=path.at(-1).t) shot.dead=true;
  }
  return hit;
}

const palettes={
  desert:['8e4939','ffb253','fff2b0'],
  frost:['4470b8','85dfff','edffff'],
  depths:['a2353b','ff7138','ffef85'],
  sky:['5477ac','a4e7fc','fff9d6'],
};

export function draw(b,m,a,cam,live,t,g,tools) {
  const [shade,mid,lit]=palettes[m.biome],k=a.kind;
  function trail(p,q,r,bright=false) {
    const n=Math.max(1,Math.ceil(Math.hypot(p.x-q.x,p.y-q.y)));
    for(let i=0;i<=n;i++) {
      const {x,y}=between(p,q,i/n),pulse=mod(i-58*t,20)<5;
      if(i%7<4 || pulse || i===n) {
        b.p(x-cam,y-r,pulse||bright?lit:mid);
        b.p(x-cam,y+r,pulse?lit:mid);
      }
    }
  }
  if(k==='skim') {
    if(!live) trail(...a.points,12,true);
    const x=(live?m.x:a.points[1].x)-cam,y=m.y-12;
    for(const d of [-1,1]) {
      b.line(x+m.dir*12,y,x+m.dir*5,y+d*11,lit,2);
      for(let j=0;j<3;j++) {
        const u=x-m.dir*mod(t*32+j*9,24),v=y+d*(6+j*3);
        b.line(u,v,u-m.dir*(live?15:5),v,mid);
      }
    }
    return;
  }
  for(const s of a.points) {
    const {p,r,lo,hi}=s;
    if(live && t>hi) continue;
    const q=live?visibleStroke(g,m,a,s,tools):s.q;
    if(!q) continue;
    const x=p.x-cam,u=q.x-cam;
    if(!live || t<lo) {
      if(k==='icicles') {
        for(const d of [-1,1]) {
          b.line(x,p.y+5,x+d*r,p.y-2,mid,2);
          for(let y=p.y;y>=q.y;y-=6) b.p(x+d*r,y,lit);
          b.line(x+d*r,q.y,x,q.y-r,lit);
        }
        b.oval(x,p.y-round(mod(t*28,14)),1,2,lit);
      } else {
        if(s.lo===0 || hi===1) trail(p,q,r,true);
        b.oval(u,q.y,1,1,mod(t-s.lo,1)<.25?lit:mid);
      }
      continue;
    }
    b.line(x,p.y,u,q.y,shade,2*r+1);
    b.line(x,p.y,u,q.y,mid,2*r-1);
    b.line(x,p.y,u,q.y,lit,2);
    if(k==='icicles') {
      b.poly(lit,u-r,q.y,u,q.y-r,u+r,q.y);
      for(let y=p.y;y>q.y+6;y-=10) b.line(x-r,y,x+r,y-6,shade);
    } else if(k==='mandibles') {
      for(let i=1;i<=5;i++) {
        const tip=between(p,q,i/6),d=Math.sign(p.y-q.y);
        b.line(tip.x-cam,tip.y,tip.x-cam+m.dir*2,tip.y+d*r,lit,2);
      }
    } else {
      for(let i=0;i<7;i++) {
        const flake=between(p,q,mod(i/7+t*2,1));
        b.p(flake.x-cam,flake.y+round(sin(i+t*21)*r),lit);
      }
    }
  }
  for(const {path,r,head,dead} of a.shots??[]) {
    if(live && dead) continue;
    if(!live || t<path[0].t) {
      for(let i=1;i<path.length;i++) trail(path[i-1],path[i],r);
      const target=path[k==='sirocco'?1:path.length-1];
      const x=target.x-cam,y=target.y;
      for(const d of [-1,1]) {
        b.line(x+d*r,y-3,x+d*r,y+3,lit);
        b.line(x+d*r,y,x,y+d*r,mid);
        if(k==='sirocco') b.line(x,y,x-m.dir*8,y+d*4,lit);
      }
      continue;
    }
    const x=head.x-cam,y=head.y;
    if(k==='sirocco') {
      for(let i=-r;i<=r;i+=2) {
        const w=round(4+3*sin(i*.36-t*22));
        b.line(x-w,y+i,x+w,y+i,i%3?mid:shade);
        b.p(x+round(w*cos(i+t*22)),y+i,lit);
      }
    } else if(k==='quills') {
      const tail=path[0],length=Math.hypot(tail.x-head.x,tail.y-head.y)||1;
      const dx=(tail.x-head.x)/length,dy=(tail.y-head.y)/length;
      b.oval(x,y,r,r,lit);
      for(let i=2;i<=10;i+=2) {
        const u=x+i*dx,v=y+i*dy;
        b.line(u-3*dy,v+3*dx,u+3*dy,v-3*dx,i%4?mid:shade);
      }
      b.line(x,y,x+12*dx,y+12*dy,lit);
    } else {
      b.oval(x,y,r,r,shade);
      b.oval(x,y-1,r-1,r-2,mid);
      if(k==='cinders') {
        for(let i=-5;i<=5;i+=2) b.line(x+i,y+4,x+i,y-1-round(5*Math.abs(sin(i+21*t))),lit);
      } else {
        for(let i=0;i<3;i++) {
          const angle=TAU*(i/3+t*2);
          b.line(x,y,x+5*cos(angle),y+5*sin(angle),lit,2);
        }
      }
    }
  }
}
