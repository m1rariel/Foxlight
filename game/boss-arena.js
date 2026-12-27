import { drawBoss, drawRealm } from './boss-art.js';
import { altar, bossX, bossMax, copies, plantX, arenaFloor, warning, danger, lavaY, frostPatch } from './boss-fight.js';
import { text } from './type.js';

export function drawArena(b,g,s) {
  const id=s.portal.biome,m=s.boss,phase=m?.phase??1,t=g.t;
  const cx=Math.floor(b.w/2),floor=Math.floor(b.h/2)+64;
  drawRealm(b,id,t,phase);
  const plinth=cx+altar;
  b.r(plinth-8,floor-18,17,18,'453955');
  b.r(plinth-12,floor-22,25,6,'a77e6c');
  b.r(plinth-12,floor-22,25,2,'ffe7a3');
  if(!g.bossWins.has(id)){
    b.glow(plinth,floor-30,26,'ff8852',.55);
    b.star(plinth,floor-31+Math.sin(t*4)*2,6,'ffc884');
  }
  if(id==='depths'){
    for(const [x,w,h] of [[-6,52,28],[78,146,56]]){
      b.r(cx+x,floor-h,w,h,'503443');
      b.r(cx+x,floor-h,w,4,'a9665a');
      for(let i=2;i<w;i+=14)b.r(cx+x+i,floor-h+5,3,h-5,'352338');
    }
  }
  if(!m)return;
  const x=cx+bossX,y=floor+arenaFloor(id,bossX,phase);
  const ice=id==='frost'?frostPatch(m):null;
  if(ice && ice.right>ice.left) {
    const left=Math.round(cx+ice.left),width=Math.round(ice.right-ice.left);
    b.r(left,floor,width,7,'76adc7');
    b.r(left,floor,width,2,'e6fbff');
    b.r(left,floor+7,width,2,'4b718f');
    for(let u=left+4;u<left+width-3;u+=17) {
      b.line(u,floor+3,u+5,floor+5,'c4e9ef');
      b.line(u+5,floor+5,u+9,floor+3,'c4e9ef');
    }
  }
  if(id==='valley' && phase===2){
    for(let i=0;i<5;i++){
      const u=cx+27+7*i;
      b.r(u,floor-34,7,34,'553246');
      b.line(u+1,floor-2,u+6,floor-34,'995d47',3);
      b.line(u+1,floor-34,u+6,floor-34,'c8df62',2);
    }
  }
  if(m.plant){
    b.line(cx+plantX,floor,cx+plantX,floor-23,'74c876',4);
    b.star(cx+plantX,floor-24,10,'ff9385');
    b.line(cx+plantX,floor-24,x,y-30,'7bdd8b',1);
    b.star(cx+plantX+((t*.8)%1)*(bossX-plantX),floor-27,4,'c1ff71');
  }
  if(id==='mushroom')for(const [i,u] of copies.entries())
    if(m.mask&(1<<i))drawBoss(b,id,cx+u,y,t,phase,1,false,true);
  drawBoss(b,id,x,y,t,phase,1-m.intro/1.4,m.hurt>0);
  if(id==='depths'){
    const level=floor+lavaY(m);
    b.r(0,level,b.w,b.h-level,'be3329');
    b.r(0,level,b.w,4,'ff9d32');
    for(let i=0;i<b.w;i+=6)b.r(i,level+Math.sin(i*.5+t*4)*2,6,2,'ffe486');
    b.r(cx+78,floor-56,146,4,'ffc166');
  }
  for(const a of s.arrows??[]){
    const u=cx+a.x,v=floor+a.y;
    if(a.charged)b.glow(u,v,16,'ffce63',.7);
    b.line(u-a.dx*11,v-a.dy*11,u,v,'edb46a',2);
    b.oval(u,v,2,2,a.kind==='poisonArrow'?'b5ff68':'e8f7ff');
  }
  if(warning(m)){
    const storm=id==='desert',w=storm?50:30;
    const u=cx+m.target;
    const bottom=floor+arenaFloor(id,m.target,phase);
    const col=danger(m)?'ff684f':'ffd886';
    b.r(u-w,bottom-2,2*w,2,col);
    for(const d of [-w,w])b.r(u+d,bottom-(storm?140:32),2,storm?140:32,col);
    if(danger(m)){
      for(let i=0;i<27;i++){
        const px=u-w+(i*37+t*52)%(2*w);
        const py=bottom-(i*13+t*120)%(storm?137:30);
        b.line(px,py,px+(storm?7:1),py-5,storm?'ffdc8f':'ff754e',2);
      }
    }
  }
  b.r(cx-92,48,184,7,'251729');
  const maxHp=m.maxHp??bossMax;
  b.r(cx-90,50,Math.round(180*Math.min(1,m.hp/maxHp)),3,phase===2?'ff8756':'ec6474');
  text(b,'Фаза '+phase+' · '+m.hp+'/'+maxHp,cx,59,'fff1c8',.5,1,2);
}
