// The first move is always the encounter's original lesson. Later decisions use
// observations from previous frames. Only prepare() commits an aim or a path.
const moves={
  tusk:['Взмах клыков','Зайди за спину',.58,.32,.78,'ffbb60'],
  furrow:['Борозда','Перепрыгни волну',.72,.72,.68,'d78546'],
  seed:['Спора по дуге','Смени направление',.74,.82,.64,'dd91ee'],
  gills:['Венец спор','Останься на земле',.54,.56,.72,'92efc4'],
  briar:['Терновник','Уйди от ростков',.8,.58,.76,'9ed857'],
  snare:['Петля лозы','Перепрыгни лозы',.68,.64,.78,'e5a041'],
  halo:['Круг граней','Отойди от призмы',.7,.64,.84,'b59dff'],
  split:['Скрещение лучей','Прыгни над лучами',.82,.22,.82,'84f7ff'],
};
const bound=(m,x)=>Math.max(m.arena.left,Math.min(m.arena.right,x));
const point=(x,y)=>({x,y});
const between=(p,q,t)=>point(p.x+(q.x-p.x)*t,p.y+(q.y-p.y)*t);
const length=(p,q)=>Math.hypot(q.x-p.x,q.y-p.y);

export function plan(m,h,read) {
  const d=Math.abs(h.x-m.x),dir=Math.sign(h.x-m.x)||m.dir;
  const {vx,air,pressure,still,miss,last,turn}=read;
  const running=Math.abs(vx)>34,jumper=air>.32,pressed=pressure>.15;
  function choose(goal,speed,...order) {
    return {goal:bound(m,goal),speed,kind:turn?order.find(k=>k!==last):'native'};
  }
  if(m.biome==='valley') {
    // Close after a miss to catch a habitual jump. Back up for a long run
    // when the hero stays put or repeatedly lands melee hits.
    const close=last!=='tusk'&&(jumper||pressed||miss||last==='furrow');
    const goal=h.x-dir*(close?26:72);
    if(d<=49 && (close || d<32))
      return choose(goal,82,'tusk','native');
    return choose(goal,miss?104:76,
      running||d>104||still>.65?'furrow':'native',d<=46?'tusk':'furrow','native');
  }
  if(m.biome==='mushroom') {
    // Walk into cloud range after a missed lob. The elevated spore belt
    // specifically punishes jumping.
    const retreat=pressed||vx*dir< -34;
    const spacing=last==='seed'?26:retreat?84:miss||(still>.55&&last!=='native')?26:58;
    return choose(h.x-dir*spacing,pressed?66:43,
      jumper&&d<105?'gills':d<47?'native':'seed',d<47?'seed':'native');
  }
  if(m.biome==='jungle') {
    const lead=Math.max(-36,Math.min(36,vx*.28));
    const room=dir>0?h.x-m.arena.left:m.arena.right-h.x;
    const spacing=last==='briar'||miss?Math.min(32,room*.48):pressed?80:66;
    return choose(h.x+lead-dir*spacing,running?86:56,
      running||still>.65||d>110?'briar':!jumper&&d<74?'snare':'native',
      jumper?'native':d<95?'snare':'briar','briar','native');
  }
  // Alternate a close spinning defence with long-range crossing rays.
  const approach=last!=='halo'&&(pressed||miss||last==='split');
  return choose(h.x-dir*(approach?25:94),pressed||approach?72:54,
    d<46?'halo':running||miss||still>.65?'split':'native',d<46?'split':'native','split');
}

function clip(g,tools,p,q) {
  if(!g)return q;
  return tools.trace(g,p,q.x-p.x,q.y-p.y,length(p,q)).end;
}
function clear(g,tools,p,q) {
  return !g || !tools.trace(g,p,q.x-p.x,q.y-p.y,length(p,q)).wall;
}

export function prepare(g,m,a,read,tools) {
  [a.name,a.hint,a.warning,a.active,a.recovery]=moves[a.kind];
  a.melee=a.kind==='tusk'||a.kind==='snare';
  const {x,y,dir}=m;
  const lead=tools.clamp(read.vx*(read.miss ? .38 : .23),-36,36);
  const target=bound(m,a.targetX+lead),floor=tools.floorAt(g,target,a.targetY)??a.targetY;
  a.origin=point(x,y-18);
  a.rays=[];
  function ray(p,q) {
    a.rays.push({p,q:clip(g,tools,p,q)});
  }
  if(a.kind==='tusk'||a.kind==='halo') {
    // Sample the whole sweep now. Removing a wall cannot lengthen a tell.
    const tusk=a.kind==='tusk',p=point(x,y-(tusk?12:19));
    for(let i=0;i<=32;i++) {
      const angle=tusk ? .14-i/32*1.52 : -i/32*Math.PI;
      for(const side of tusk?[dir]:[dir,-dir]) {
        const radius=tusk?48:41;
        const dx=side*Math.cos(angle)*radius,dy=Math.sin(angle)*radius;
        const scale=dx?(bound(m,x+dx)-x)/dx:1;
        ray(p,point(x+dx*scale,p.y+dy*scale));
      }
    }
  } else if(a.kind==='seed'||a.kind==='furrow') {
    const seed=a.kind==='seed',end=seed?target:bound(m,x+dir*152);
    const start=point(x,y-(seed?25:6));
    a.points.push(start);
    let feet=y;
    for(let i=1;i<=48;i++) {
      const t=i/48,nx=x+(end-x)*t;
      if(!seed) {
        const next=tools.floorAt(g,nx,feet);
        if(next===null || Math.abs(next-feet)>6) break;
        feet=next;
      }
      const ny=seed?start.y+(floor-5-start.y)*t-168*t*(1-t):feet-6;
      const p=a.points.at(-1),q=point(nx,ny);
      if(!clear(g,tools,p,q))break;
      a.points.push(q);
    }
  } else if(a.kind==='gills') {
    const crown=point(x,y-44);
    if(clear(g,tools,a.origin,crown))
      for(const side of [-1,1])ray(crown,point(bound(m,x+side*110),y-44));
  } else if(a.kind==='split') {
    const aim=point(target,tools.clamp(g.h.y-16,floor-58,floor-14));
    if(aim.y<floor-34)a.hint='Уйди от пересечения';
    for(const dy of [5,40]) {
      const p=point(x,y-dy);
      const k=1+Math.min(.4,28/Math.max(1,Math.abs(aim.x-x)));
      const q=between(p,aim,k);
      if(q.x!==x)q.y=p.y+(q.y-p.y)*(bound(m,q.x)-x)/(q.x-x);
      if(clear(g,tools,a.origin,p))ray(p,point(bound(m,q.x),q.y));
    }
  } else {
    const thorns=a.kind==='briar';
    for(const side of thorns?[0,Math.sign(read.vx)||dir]:[-1,1]) {
      const nx=bound(m,target+side*(thorns?38:34));
      if(thorns&&side&&Math.abs(nx-target)<24)continue;
      const feet=tools.floorAt(g,nx,floor);
      if(feet===null)continue;
      const p=point(nx,feet-(thorns?2:10));
      if(clear(g,tools,a.origin,p))
        ray(p,thorns?point(nx,feet-54):point(target,floor-10));
    }
  }
}

// Warning, live painting and damage share the same world-space primitives.
// New construction may shorten a path but never move it to the hero.
function geometry(g,a,live,t,tools,emit) {
  const k=a.kind;
  if(k==='seed'||k==='furrow') {
    const i=Math.min(48*t,a.points.length-1);
    const end=live?Math.ceil(i):a.points.length-1;
    if(live && (a.stopped || t*48>a.points.length-1+1e-8))return;
    if(!live)for(let j=1;j<=end;j++)emit(a.points[j-1],a.points[j],1);
    if(live||end===0) {
      const p=between(a.points[Math.floor(i)],a.points[end],i-Math.floor(i));
      emit(p,p,k==='seed'?5:6);
    }
    return;
  }
  const sweep=k==='tusk'||k==='halo',count=k==='tusk'?1:2;
  const first=live&&sweep?Math.round(t*32)*count:0;
  const last=live&&sweep?first+count:a.rays.length;
  for(let i=first;i<last;i++) {
    const {p,q}=a.rays[i];
    if(live && !sweep && !clear(g,tools,a.origin,p))continue;
    let tip=q;
    if(live) {
      if(k==='briar')tip=between(p,q,Math.min(1,t*3,(1-t)*4));
      if(k==='snare'||k==='gills')tip=between(p,q,Math.min(1,t*(k==='snare'?1.25:1.75)));
      tip=clip(g,tools,p,tip);
    }
    emit(p,tip,k==='split'?2:k==='gills'?5:3,i);
  }
}

export function active(g,m,a,t,dt,tools) {
  let hit=false;
  geometry(g,a,true,t,tools,(p,q,r)=>{
    // At 120 Hz a projectile advances less than one sampled segment per step.
    // Only new ground can stop it. A demolished wall cannot revive a shot.
    if(a.kind==='seed'||a.kind==='furrow') {
      const from=a.head??a.points[0];
      if(!clear(g,tools,from,p)){a.stopped=true;return;}
      a.head=p;
    }
    if(tools.lineHits(g.h,p,q,r) && tools.sight(g,p.x,p.y,g.h))hit=true;
  });
  return hit;
}

export function draw(b,m,a,cam,live,t,g,tools) {
  const k=a.kind,tell='fff2ac',color=moves[k][5];
  geometry(g,a,live,t,tools,(p,q,r,i)=>{
    const x=p.x-cam,y=p.y,u=q.x-cam,v=q.y;
    if(!live) {
      if(k==='tusk'||k==='halo') {
        if(i%(k==='tusk'?8:16)<(k==='tusk'?1:2))b.line(x,y,u,v,color);
        b.p(u,v,tell);
        if(Math.floor(i/(k==='tusk'?1:2))===Math.round(t*32))b.oval(u,v,2,2,tell);
      } else if(k==='seed'||k==='furrow') {
        b.line(x,y,u,v,color);
        if(Math.round(x+y+t*25)%7<2)b.oval(x,y,1,1,tell);
        if(q===a.points.at(-1))b.line(u-5,v+3,u+5,v+3,tell,2);
      } else {
        const n=Math.max(1,Math.ceil(length(p,q)/5));
        for(let j=0;j<=n;j++) {
          const s=between(p,q,j/n);
          b.oval(s.x-cam,s.y,1,1,(j+Math.floor(t*12))%4?color:tell);
        }
        b.line(x-3,y,x+3,y,tell);
        b.line(u,v-3,u,v+3,tell);
        if(k==='briar')b.line(x-3,y-3,x,y,'71ac4a',2);
        if(k==='snare')b.line(x,y-4,x+(u>x?4:-4),y,tell);
      }
    } else if(k==='seed'||k==='furrow') {
      b.oval(x,y,r,r,k==='seed'?'653c77':'875239');
      b.oval(x,y-1,r-1,r-2,color);
      if(k==='seed')b.oval(x-1,y-2,2,1,'fff4de');
      else for(let j=-1;j<=1;j++)b.line(x+j*3,y+3,x+j*2+m.dir,y-4+Math.abs(j),tell);
    } else {
      b.line(x,y,u,v,color,2*r+1);
      b.line(x,y,u,v,k==='briar'||k==='snare'?'456635':'fff4d8',2);
      const n=Math.ceil(length(p,q)/8);
      for(let j=0;j<n;j++) {
        const s=between(p,q,(j+.5)/n),sx=s.x-cam;
        if(k==='briar'||k==='snare')b.line(sx-2,s.y+2,sx+2,s.y-2,tell);
        else if(k==='gills')b.oval(sx,s.y+Math.sin(j+t*16)*3,2,2,'477e83');
        else b.p(sx,s.y+Math.sin(j+t*24)*2,'ffffff');
      }
      b.oval(u,v,r,r,tell);
    }
  });
}
