export const pairs={
  valley:['stomp','clods'], mushroom:['rain','skipcap'],
  jungle:['razorleaf','pendulum'], crystal:['starfall','prismgate'],
};
const moves={
  stomp:['Топот','Прыгни над трещинами',.73,.32,.88,'ffb355','963f29'],
  clods:['Комья земли','Смени направление',.78,.84,.83,'ffca79','854333'],
  rain:['Дождь спор','Выйди из полосы',.86,.86,.75,'ef9cfb','754379'],
  skipcap:['Прыгучая шляпка','Пройди под отскоком',.7,.98,.79,'ff9686','883b60'],
  razorleaf:['Листорез','Зайди за спину',.65,.6,.82,'c3f675','377642'],
  pendulum:['Маятник лозы','Отойди от маятника',.85,.89,.76,'ffc46d','53863c'],
  starfall:['Звездопад','Выйди из звезды',.82,.48,.84,'c79fff','7243a8'],
  prismgate:['Врата призм','Встань между лучами',.9,.55,.88,'7bf5ff','4879c1'],
};
const point=(x,y)=>({x,y});
const mix=(p,q,t)=>point(p.x+(q.x-p.x)*t,p.y+(q.y-p.y)*t);
const distance=(p,q)=>Math.hypot(q.x-p.x,q.y-p.y);
const trace=(g,tools,p,q)=>tools.trace(g,p,q.x-p.x,q.y-p.y,distance(p,q));
const steps=48;

export function prepare(g,m,a,read,tools) {
  const k=a.kind;
  [a.name,a.hint,a.warning,a.active,a.recovery]=moves[k];
  a.melee=k==='stomp'||k==='pendulum';
  const {x,y,dir,arena}=m;
  const bound=v=>tools.clamp(v,arena.left,arena.right);
  const ahead=bound(a.targetX+tools.clamp(read.vx*.26,-34,34));
  const feet=u=>tools.floorAt(g,u,a.targetY)??a.targetY;
  const origin=a.origin=point(x,y-17);
  a.shots=[];a.rays=[];
  // Commit paths, including their original obstructions. A shot that hits a
  // wall early expires early instead of slowing down over the shorter path.
  function shot(path,r,delay=0) {
    const points=[path(0)];
    if(trace(g,tools,origin,points[0]).wall)return;
    for(let i=1;i<=steps;i++) {
      const q=path(i/steps);
      if(trace(g,tools,points.at(-1),q).wall)break;
      points.push(q);
    }
    if(points.length>1)a.shots.push({points,r,delay});
  }
  function ray(p,q,r) {
    if(!trace(g,tools,origin,p).wall)
      a.rays.push({p,q:trace(g,tools,p,q).end,r});
  }
  if(k==='stomp') {
    for(const side of [-1,1])ray(point(x,y-5),point(bound(x+side*96),y-5),5);
  } else if(k==='clods') {
    for(const i of [-1,0,1]) {
      const u=bound(ahead+i*23),v=feet(u)-5;
      shot(t=>point(x+(u-x)*t,origin.y+(v-origin.y)*t-(188+44*i)*t*(1-t)),5);
    }
  } else if(k==='rain') {
    for(const i of [0,-1,1]) {
      const u=a.targetX+i*17;
      if(u!==bound(u))continue;
      const end=point(u,feet(u)-5);
      const top=trace(g,tools,end,point(u,end.y-74)).end;
      shot(t=>mix(top,end,t*t),5,i===0 ? 0 : i<0 ? .16 : .32);
    }
  } else if(k==='skipcap') {
    const bounce=point(ahead,feet(ahead)-6);
    const u=bound(ahead+dir*94),end=point(u,feet(u)-6);
    shot(t=>{
      const s=t<.5?t*2:t*2-1;
      const p=t<.5?mix(origin,bounce,s):mix(bounce,end,s);
      return point(p.x,p.y-(t<.5?88:212)*s*(1-s));
    },6);
  } else if(k==='razorleaf') {
    const u=bound(x+dir*145);
    for(const slope of [-.47,0,.24])
      shot(t=>point(x+(u-x)*t,origin.y+Math.abs(u-x)*slope*t),4);
  } else if(k==='pendulum') {
    const bottom=point(ahead,feet(ahead)-6);
    const pin=trace(g,tools,bottom,point(ahead,bottom.y-60)).end;
    const length=bottom.y-pin.y;
    // Narrow the swing at the boundaries without shortening the vine.
    const limit=room=>Math.asin(Math.min(Math.sin(.64),room/(length||1)));
    const left=-limit(ahead-arena.left),right=limit(arena.right-ahead);
    for(let i=0;i<=steps;i++) {
      const angle=left+(right-left)*(.5-.5*dir*Math.cos(Math.PI*i/steps));
      ray(pin,point(bound(ahead+length*Math.sin(angle)),pin.y+length*Math.cos(angle)),4);
    }
  } else if(k==='starfall') {
    const center=point(a.targetX,a.targetY-17);
    for(let i=0;i<8;i++) {
      const angle=Math.PI*i/4;
      const dx=31*Math.cos(angle),u=bound(center.x+dx);
      const scale=Math.abs(dx)<1e-8?1:(u-center.x)/dx;
      ray(center,point(u,center.y+31*Math.sin(angle)*scale),3);
    }
  } else {
    // Keep an actual opening even on the smallest 64 px arena.
    const left=tools.clamp(ahead-((read.vx||dir)<0?0:42),arena.left,arena.right-42);
    for(const u of [left,left+42]) {
      const p=point(u,feet(u)-3);
      ray(p,point(u,p.y-78),4);
    }
  }
}

function position(s,t) {
  const i=steps*(t-s.delay)/(1-s.delay);
  if(i<0||i>s.points.length-1||s.stopped)return null;
  return mix(s.points[Math.floor(i)],s.points[Math.ceil(i)],i-Math.floor(i));
}

// The moving vine uses one committed spoke at a time. The star opens out
// from its centre. Both artwork and combat re-clip the same segments.
function strokes(g,a,live,t,tools,emit) {
  const swing=a.kind==='pendulum',star=a.kind==='starfall';
  for(let i=0;i<a.rays.length;i++) {
    if(live&&swing&&i!==Math.round(t*steps))continue;
    const {p,q,r}=a.rays[i];
    let end=live&&star?mix(p,q,Math.min(1,t*3)):q;
    if(live&&g) {
      if(trace(g,tools,a.origin,p).wall)continue;
      end=trace(g,tools,p,end).end;
    }
    emit(p,end,r,i);
  }
}

export function active(g,m,a,t,dt,tools) {
  let hit=false;
  function check(p,q,r) {
    if(tools.lineHits(g.h,p,q,r)&&tools.sight(g,p.x,p.y,g.h))hit=true;
  }
  for(const s of a.shots) {
    const p=position(s,t);
    if(!p)continue;
    const from=s.head??s.points[0];
    if((!s.head&&trace(g,tools,a.origin,from).wall)||trace(g,tools,from,p).wall) {
      s.stopped=true;continue;
    }
    check(from,p,s.r);s.head=p;
  }
  strokes(g,a,true,t,tools,check);
  return hit;
}

export function draw(b,m,a,cam,live,t,g,tools) {
  const k=a.kind,bright='fff8c6',color=moves[k][5],dark=moves[k][6];
  const pulse=Math.floor(t*16);
  function spark(x,y,r) {
    b.line(x-r,y,x+r,y,color);
    b.line(x,y-r,x,y+r,color);
    b.oval(x,y,1,1,bright);
  }
  for(const s of a.shots) {
    if(!live) {
      for(let j=0;j<s.points.length;j++) {
        const {x,y}=s.points[j];
        b.p(x-cam,y,color);
        if((j-pulse)%9===0)b.oval(x-cam,y,1,1,bright);
      }
      const q=s.points.at(-1);
      spark(q.x-cam,q.y,4);
      if(k==='skipcap'&&s.points.length>24) {
        const p=s.points[24];spark(p.x-cam,p.y,5);
      }
      continue;
    }
    const p=position(s,t);
    if(!p)continue;
    const x=p.x-cam,y=p.y,r=s.r;
    for(let i=3;i>0;i--) {
      const tail=position(s,t-i*.028);
      if(tail)b.oval(tail.x-cam,tail.y,4-i,4-i,i===1?color:dark);
    }
    if(k==='razorleaf') {
      const dx=Math.cos(t*21)*r,dy=Math.sin(t*21)*r;
      b.line(x-dx,y-dy,x+dx,y+dy,dark,5);
      b.line(x-dx,y-dy,x+dx,y+dy,color,3);
      b.line(x,y,x+dx,y+dy,bright);
    } else if(k==='skipcap') {
      b.oval(x,y+2,3,4,bright);
      b.oval(x,y-2,6,4,dark);
      b.oval(x,y-3,5,3,color);
      b.oval(x-2,y-4,1,1,bright);b.p(x+3,y-3,bright);
    } else {
      b.oval(x,y,r,r,dark);
      b.oval(x,y-1,r-1,r-2,color);
      if(k==='clods')b.line(x-3,y-2,x+2,y+2,dark,2);
      else spark(x-1,y-2,2);
    }
  }
  strokes(g,a,live,t,tools,(p,q,r,i)=>{
    const x=p.x-cam,y=p.y,u=q.x-cam,v=q.y;
    if(!live) {
      if(k==='pendulum') {
        b.oval(u,v,1,1,color);
        if(i%12===0)b.line(x,y,u,v,dark);
        if(i===Math.round(t*steps))spark(u,v,4);
      } else {
        const n=Math.max(1,Math.ceil(distance(p,q)/4));
        for(let j=0;j<=n;j++) {
          const s=mix(p,q,j/n);
          b.oval(s.x-cam,s.y,1,1,(j-pulse)%4?color:bright);
        }
        spark(u,v,3);spark(x,y,2+pulse%3);
      }
    } else if(k==='stomp') {
      b.line(x,y,u,v,dark,9);
      for(let j=0;j<Math.abs(u-x);j+=7) {
        const z=x+Math.sign(u-x)*j,h=2+Math.sin(j+t*14)*3;
        b.line(z,y+4,z+Math.sign(u-x)*3,y-h,color,3);
        b.p(z,y-h-2,bright);
      }
    } else if(k==='pendulum') {
      b.line(x,y,u,v,dark,7);
      b.line(x,y,u,v,'abd951',3);
      for(let j=1;j<6;j++) {
        const s=mix(p,q,j/6);
        b.line(s.x-cam-3,s.y+2,s.x-cam+3,s.y-2,color,2);
      }
      b.oval(u,v,r,r,color);spark(u,v,3);
    } else {
      b.line(x,y,u,v,dark,r*2+1);
      b.line(x,y,u,v,color,r*2-1);
      b.line(x,y,u,v,'ffffff',2);
      const s=mix(p,q,(t*3+i*.3)%1);
      spark(s.x-cam,s.y,5);spark(u,v,3);
    }
  });
}
