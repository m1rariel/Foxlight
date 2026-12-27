// All animation is sampled from the current phase. Geometry comes from the
// encounter (including the terrain trace), never from the current hero pose.
import { abs, cos, floor, max, min, mod, round, sin, TAU } from './art.js';

const tell='fff2b1',white='fffde4';

// Sample in the local axes of a ray. The normal is mirrored with the stroke
// so the lit facets stay on top when the creature turns.
function along(p,q,draw) {
  const dx=q.x-p.x,dy=q.y-p.y,len=Math.hypot(dx,dy),n=max(1,Math.ceil(len));
  const side=Math.sign(dx)||1,nx=-dy/(len||1)*side,ny=dx/(len||1)*side;
  for(let i=0;i<=n;i++) draw(p.x+dx*i/n,p.y+dy*i/n,len*i/n,nx,ny,len);
}

function vine(dot,a,live,t,f) {
  const [p,q]=a.points;
  along(p,q,(x,y,d,nx,ny,len)=>{
    const set=(h,c)=>dot(x+nx*h,y+ny*h,c);
    const bead=mod(d-85*t,21),leaf=mod(d+5,17);
    if(!live) {
      // Paired buds close in along the taut, still unarmed tendril.
      if(mod(d,6)<4) set(0,bead<4?tell:'b4cc76');
      if(leaf<4) {
        const h=round(2*(1-f))+1;
        set(-h,'62985b');set(h,'62985b');
        if(leaf<2) { set(-h-1,tell);set(h+1,tell); }
      }
      if(len-d<2) set(0,tell);
      return;
    }
    const twist=round(sin(d*.38-t*25)),half=a.width/2;
    const edge=len-d<4?1:2;
    for(let i=-edge;i<=edge;i++)
      set(i,i===-edge||i===edge?'213e3d':i===twist?'afcb53':i<twist?'6ca64f':'40734a');
    // A pair of folded, veined leaves alternates sides with a recurved thorn.
    const side=floor((d+5)/17)%2?1:-1;
    if(leaf<6 && len-d>4) {
      set(side*2,leaf<3?'549544':'a5d956');
      if(leaf<4) set(side*half,leaf<1?'eaff9a':'6bb659');
      if(leaf>3) set(-side*half,leaf>5?'fcd695':'d7774b');
    }
    if(bead<4) set(twist,bead<1?white:'e1f177');
    if(len-d<3) {set(0,white);set(-1,'ffcb66');set(1,'e07d47');}
  });
}

function prism(dot,a,live,t) {
  for(let i=1;i<a.points.length;i++) {
    along(a.points[i-1],a.points[i],(x,y,d,nx,ny,len)=>{
      const set=(h,c)=>dot(x+nx*h,y+ny*h,c);
      const pulse=mod(d-154*t,27),facet=mod(d-50*t,13);
      if(!live) {
        if(mod(d,7)<5 || len-d<1) set(0,pulse<6?tell:'dbbcff');
        if(pulse<5) {const h=pulse<2?2:1;set(-h,'91eeff');set(h,tell);}
      } else {
        const h=a.width/2;
        set(-h,facet<5?'9bedff':'8156b5');set(h,facet<8?'ae6ed2':'eb9ae4');
        set(-1,facet<6?'f8ebff':'94dcff');set(1,pulse<8?'ffe9ff':'d39afb');
        set(0,'ffffff');
        if(pulse<4) {set(-h,'e5ffff');set(h,'ffddfb');}
      }
    });
  }
  if(!a.reflection) return;
  const {x,y}=a.reflection,[from,,to]=a.points;
  // The star hugs the reflecting surface. Splinters spray back into the arena.
  const vertical=y===from.y || (x-from.x)*(to.x-x)<0;
  const sign=Math.sign(vertical?from.x-x:from.y-y)||-1;
  const flare=(u,v,c)=>dot(x+(vertical?sign*u:v),y+(vertical?v:sign*u),c);
  const r=live?8+round(2*cos(t*32)):4+round(sin(t*14));
  for(let v=-r;v<=r;v++) {
    const width=floor((r-abs(v))*.43);
    for(let u=0;u<=width;u++) flare(u,v,u===width?'b36df0':live?'fffaff':tell);
    if(live) flare(0,v,abs(v)<5?'ffffff':'9decff');
  }
  if(live) for(let i=0;i<8;i++) {
    const d=mod(i*3.37+53*t,12),v=(i%2?1:-1)*(d*.6+i%4);
    flare(d,v,d<6?white:'b195ff');flare(d+1,v,'a8edff');
  }
  flare(0,0,live?white:tell);
}

function volley(dot,a,live,t) {
  const origin=a.points[0];
  for(const shard of a.shards) {
    if(!live) {
      along(origin,shard.end,(x,y,d,nx,ny,len)=>{
        const phase=mod(d-58*t,20);
        if(mod(d,7)<4 || len-d<1) dot(x,y,phase<5?tell:'92d7eb');
        if(phase<4) {
          const w=phase<2?2:1;
          dot(x-nx*w,y-ny*w,'eefcff');dot(x+nx*w,y+ny*w,'648abd');
        }
      });
    } else if(shard.alive) {
      // The glint is the actual projectile, the chipped tail follows its path.
      along(shard,origin,(x,y,d,nx,ny)=>{
        if(d>17) return;
        if(d>10) {
          if(mod(d+40*t,5)<3) dot(x,y,'7db9dc');
          return;
        }
        const width=d<2?1:d<7?2:1;
        for(let i=-width;i<=width;i++)
          dot(x+i*nx,y+i*ny,i===width?'405e97':i===-width?'80d5ff':i>0?'579edb':i<0?'a4edff':'eaffff');
        if(d>4 && d<7) dot(x-2*nx,y-2*ny,white);
      });
      dot(shard.x,shard.y,'ffffff',true);
    }
  }
}

function spores(dot,a,live,t,f) {
  const {targetX:x,targetY:y,radius:r}=a;
  const seed=(u,v,col)=>{ if(u*u+v*v<=r*r) dot(x+u,y+v,col); };
  // A steady rim keeps even the far side of the drifting cloud legible.
  for(let i=0;i<300;i++) {
    const angle=TAU*i/300,dx=cos(angle),dy=sin(angle);
    if(live || i%10<7 || i%75===0) dot(x+r*dx,y+r*dy,live?'a2e6a0':'ccaad8');
    if(mod(i-40*t,25)<6) seed((r-1)*dx,(r-1)*dy,live?'edffc2':tell);
  }
  for(let i=0;i<(live?54:18);i++) {
    const phase=mod(i*.618+t*(.6+.08*(i%4)),1);
    const angle=i*2.4+.42*t+sin(phase*4)*.14;
    const dist=live?13+phase*30:40-phase*(6+11*f);
    const u=round(dist*cos(angle)),v=round(dist*sin(angle));
    if(live && i%4===0) {
      // Scalloped wisps with open centres, leaving the ground visible.
      const size=2+round(3*sin(phase*Math.PI));
      for(let j=0;j<18;j++) {
        const w=angle-1.7+j*.2;
        seed(u+size*cos(w),v+size*sin(w),j<9?'7bbda4':'a889c7');
      }
    }
    seed(u,v,live?'f5ffbb':tell);
    if(i%3!==0) {
      seed(u-1,v,'91d791');seed(u,v+1,'518a82');seed(u+1,v,'c2f58e');
      seed(u,v-1,live?'e0ffa2':'c99dcf');
    }
  }
}

function eruption(dot,a,hot,live,t,f) {
  const w=hot?a.width/2:a.radius,h=hot?a.height:46;
  const put=(u,v,c)=>{
    if(abs(u)<=w && v>=0 && v<=h) dot(a.targetX+u,a.targetY-v,c);
  };
  const dark=hot?'983d49':'956042',mid=hot?'ef623b':'dc9752',lit=hot?'ffb24f':'ffda82';
  for(let u=-w;u<=w;u++) {
    const k=round(1+sin(u*.5)+sin(u*.83-t*12));
    put(u,0,dark);put(u,1,live?lit:tell);
    if(k>0) put(u,1+k,mid);
    if(abs(u)>w-5 || mod(u,10)<2) put(u,h,live?lit:tell);
  }
  for(const dir of [-1,1]) {
    for(let v=0;v<=h;v++) {
      if(v<6 || v>h-6 || mod(v,8)<3) put(w*dir,v,live?lit:tell);
      if(mod(v-37*t,14)<3) put((w-1)*dir,v,mid);
    }
    if(!live) {
      for(let i=0;i<13;i++) {
        const age=mod(t*1.7+i*.618,1),u=dir*(3+(i*7)%(w-4));
        const v=hot?age*(8+f*27):sin(age*Math.PI)*(3+f*8);
        put(u,v,age<.55?lit:mid);put(u+dir,v-1,dark);
      }
    } else if(hot) {
      for(let i=0;i<4;i++) {
        const base=dir*(4+i*6),length=15+round(31*(.5+.5*sin(12*t+i*4+dir)));
        for(let v=0;v<length;v++) {
          const q=v/length,wind=sin(v*.18-t*13+i+dir)*(.8+q*3);
          const x=base+dir*(wind+4*q*sin(i+dir));
          const width=round((1-q)*(i%2?3:5)*(1+.35*sin(v*.31-t*13)));
          for(let j=-width;j<=width;j++)
            put(x+j,v,abs(j)===width?(q>.72?mid:dark):j>-1 && q<.45?white:j<0?mid:lit);
        }
      }
      for(let i=0;i<18;i++) {
        const age=mod(i*.618+t*1.3,1),u=dir*(4+(i*13)%22)+sin(age*7)*2;
        put(u,h*age,lit);put(u,h*age-1,mid);
      }
    } else {
      // Two curling fans erupt around the emerging body. Fragments fall
      // independently of the sheets of sand.
      for(let i=0;i<3;i++) {
        const height=round(18+10*i+7*sin(f*5+i));
        for(let v=0;v<=height;v++) {
          const q=v/height,u=8+i*3+(5+i)*sin(q*2.6)-q*q*(3+6*f);
          const width=round((1-q)*3);
          for(let j=-width;j<=width;j++) put(dir*(u+j),v,j===width?lit:j<0?dark:mid);
        }
      }
      for(let i=0;i<25;i++) {
        const age=mod(i*.37+f*.8,1),u=dir*(2+age*(7+i%12));
        const v=(23+((i*11)%23))*4*age*(1-age);
        put(u,v,dark);put(u,v+1,i%2?lit:mid);
        if(i%3===0) put(u-dir,v,mid);
      }
    }
  }
}

function rush(dot,m,a,sky,live,t) {
  const dir=m.dir;
  const rim=sky?'acecff':'ffd080',shade=sky?'6796c8':'b17453';
  if(!live) {
    // The swept body is an axis-aligned 24 × 24 box. On a dive, its two
    // opposite corners trace the edges of the corridor, even vertically.
    const mark=(x,y,d)=>{
      const pulse=mod(d-65*t,23);
      if(mod(d,8)<5 || pulse<5) {
        dot(x+12*dir,y-24,pulse<5?tell:rim);
        dot(x-12*dir,y,pulse<5?tell:shade);
      }
      if(pulse<4) {
        const w=round((4-pulse)*.6);
        dot(x+12*dir,y-24+w,shade);dot(x-12*dir,y-w,rim);
      }
    };
    if(sky) along(a.points[0],a.points[1],mark);
    else for(const [i,p] of a.points.entries()) mark(p.x,p.y,i);
    for(let i=0;i<=24;i++) {
      if(i<6 || i>18 || mod(i-25*t,9)<4) {
        dot(a.targetX+dir*12,a.targetY-i,tell);
        dot(a.targetX+dir*(i-12),a.targetY,rim);
      }
    }
    return;
  }
  if(sky) {
    const dx=a.targetX-a.startX,dy=a.targetY-a.startY,len=Math.hypot(dx,dy)||1;
    const ux=dx/len,uy=dy/len;
    for(const side of [-1,1]) for(let i=0;i<3;i++) {
      const age=mod(t*4+i*.37,1),length=round(9+20*(1-age));
      for(let j=0;j<length;j++) {
        const d=j+age*13-7,v=side*(11+2*i+2*sin(d*.12));
        const x=m.x-ux*d+uy*v,y=m.y-12-uy*d-ux*v;
        dot(x,y,j<4?white:j<length*.6?rim:shade);
        if(j<5) dot(x+side*uy,y-side*ux,rim);
      }
    }
  } else {
    // Rolling, broken-edged dust curls behind the hooves.
    for(let i=0;i<6;i++) {
      const age=mod(t*2.5+i*.37,1),r=1+round(4*sin(age*Math.PI));
      const x=m.x-dir*(8+age*30),y=m.y-1-age*(i%2?6:12);
      for(let j=0;j<14;j++) {
        const angle=j*.24-.2;
        dot(x-dir*r*cos(angle),y-r*sin(angle),j<9?rim:shade);
        if(j<6) dot(x-dir*(r-1)*cos(angle),y-(r-1)*sin(angle),'e6a568');
      }
      dot(x+dir*5,y-3,white);dot(x+dir*6,y-3,rim);
    }
    for(let i=0;i<11;i++) {
      const x=m.x+dir*(11-i),y=m.y-1-round(i*.2+sin(t*24)*.5);
      dot(x,y,i<3?white:rim);
    }
  }
}

export function paintMiniAttack(b,m,a,cam,live,t,f) {
  // The encounter renders after the sprite. Reserve its face and exact HP
  // panel, while allowing an airborne shard to cross the release point.
  const cx=round(m.x-cam),cy=round(m.y);
  function dot(x,y,col,front=false) {
    x=round(x-cam);y=round(y);
    const dx=abs(x-cx),dy=cy-y;
    if(dx<=16 && dy>=38 && dy<=41) return;
    if(!front && dx<=10 && dy>=4 && dy<=26) return;
    b.p(x,y,col);
  }
  switch(m.biome) {
    case 'valley': case 'sky': rush(dot,m,a,m.biome==='sky',live,t);break;
    case 'depths': case 'desert': eruption(dot,a,m.biome==='depths',live,t,f);break;
    case 'frost': volley(dot,a,live,t);break;
    case 'mushroom': spores(dot,a,live,t,f);break;
    case 'crystal': prism(dot,a,live,t);break;
    case 'jungle': vine(dot,a,live,t,f);break;
  }
}
