import { fieldRules, copyPositions } from './boss-field.js';
import { drawBattleSky } from './boss-sky.js';
import { drawMirrorLedge, drawMirrorMagic } from './boss-mirror-art.js';
import { drawBoss, drawRealm } from './boss-art.js';
import { drawBossExit } from './boss-exit-art.js';
import { drawBossLight } from './boss-portrait-light.js';
import { stageEntrance, rushTrail } from './boss-stage.js';
import { drawAltarPortrait } from './boss-portrait.js';
import { drawArrow } from './arrow-art.js';
import { attackFrame, altar, bossPosition, bossFeet, fieldPose, bossMax, copies, plantX, lavaY, frostPatch } from './boss-fight.js';
import { drawBossAttack, drawHealingPlant } from './boss-attack-art.js';
import { text } from './type.js';

export function drawArena(b,g,s,withHealth=true,flashes=true,cx=Math.floor(b.w/2),options={}) {
  const id=s.portal.biome,m=s.boss,phase=m?.phase??1,t=g.t;
  const floor=Math.floor(b.h/2)+64;
  drawRealm(b,id,t,phase,s);
  drawBattleSky(b,g,s,cx,floor,flashes,options.particles);
  if(m)stageEntrance(b,id,cx+bossPosition(m),floor+bossFeet(m),m);
  const plinth=cx+altar;
  b.r(plinth-8,floor-18,17,18,'453955');
  b.r(plinth-12,floor-22,25,6,'a77e6c');
  b.r(plinth-12,floor-22,25,2,'ffe7a3');
  if(g.bossRematchWins?.has(id)){
    drawAltarPortrait(b,id,plinth,floor-22);
    b.r(plinth-12,floor-22,25,2,'ffe7a3');
  }else if(!g.bossWins.has(id)){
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
  if(!m)return drawBossExit(b,g,s,cx,floor);
  const bossX=bossPosition(m),x=cx+bossX,y=floor+bossFeet(m);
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
  if(id==='crystal' && phase===2)drawMirrorLedge(b,cx,floor);
  if(m.field && !m.intro)fieldRules(id).drawField(b,fieldPose(m),cx,floor);
  if(options.trails!==false && !m.field?.burrow)rushTrail(b,m,cx,y,t);
  if(!m.field?.burrow)drawBossLight(b,id,x,y,t,m,flashes,options.particles);
  if(id==='jungle')drawHealingPlant(b,m,cx+plantX,floor,x,y,t);
  if(id==='mushroom')for(const [i,u] of (copyPositions(m)??copies).entries())
    if(m.mask&(1<<i))drawBoss(b,id,cx+u,y,t,phase,1,false,true,m);
  if(!m.field?.burrow)drawBoss(b,id,x,y,t,phase,1-m.intro/1.4,m.hurt>0,false,m,flashes);
  if(m.field)fieldRules(id).drawForeground?.(b,fieldPose(m),cx,floor);
  if(!m.mirror?.copy)drawBossAttack(b,id,m,cx,floor);
  if(m.mirror)drawMirrorMagic(b,s,cx,floor,bossX,t,bossFeet(m));
  if(id==='depths'){
    const level=floor+lavaY(m);
    b.r(0,level,b.w,b.h-level,'be3329');
    b.r(0,level,b.w,4,'ff9d32');
    for(let i=0;i<b.w;i+=6)b.r(i,level+Math.sin(i*.5+t*4)*2,6,2,'ffe486');
    b.r(cx+78,floor-56,146,4,'ffc166');
  }
  for(const a of s.arrows??[]){
    drawArrow(b, cx + a.x, floor + a.y, a.dx, a.dy, a.kind, a.charged);
  }
  if(withHealth)drawBossHealth(b,m);
}

export function drawBossHealth(b,m,bars=true) {
  if(!m)return;
  const cx=Math.floor(b.w/2),phase=m.phase;
  if(bars)b.r(cx-92,48,184,7,'251729');
  const maxHp=m.maxHp??bossMax;
  if(bars)b.r(cx-90,50,Math.round(180*Math.min(1,m.hp/maxHp)),3,m.enhanced?'efb949':phase===2?'ff8756':'ec6474');
  const attack=m.field?.burrow?' · Подкоп':m.arena && !m.intro && !m.mirror?.copy?' · '+attackFrame(m).name:'';
  text(b,'Фаза '+phase+' · '+m.hp+'/'+maxHp+attack,cx,59,m.enhanced?'ffdc85':'fff1c8',.5,1,2);
}
