import { grantVictoryLoot } from './victory-loot.js';
import { fieldRules, foothold, copyPositions, restoreField } from './boss-field.js';
import { duelSafe, plantX } from './boss-duels.js';
import { copies, withstand } from './boss-rites.js';
import { nextPattern, patternFrame, patternPosition, platformX } from './boss-patterns.js';
import { strikeHP } from './combat-scale.js';
import { combatNumber, heroNumber } from './combat-numbers.js';
import { activeAncient, dawnThread, hollowStar, yesterdayLight } from './ancient-items.js';
import { bridgeFloor, formDawnBridge, recordAncientStrike, releaseAncientCharge, threadSlows, tickAncientCombat } from './ancient-combat.js';
import { recordAncientSpell, swapAncientSpell } from './ancient-spell.js';
import { award } from './progression.js';
import { enemyCoins, hungerHeal, victoryHeal, jumpVelocity, gloveRate } from './mimic-loot.js';
import { noteCombat, practiceRate } from './professions.js';
import { bossNames } from './gates.js';
import { rememberDefeat } from './boss-exit.js';
import { refund as catRefund } from './cat-talents.js';
import { swing, swingDuration, startBite, swordDamage, chargeWeapon, canCancelSwing } from './sword.js';
import { attackPower } from './abilities.js';
import { bowTool, selectedBow, durability } from './bow.js';
import { onDisplay, spendArrow } from './inventory.js';
import { updateGuard, defend } from './defense.js';
import { walkingRate, spendDash, dashProtected, dashTime, shielded } from './vitals.js';
import { rageRate, tickWolves, wolfHit, wolfHurt, wolfVictory } from './wolf-pack.js';
import { attackRate, movementRate, incomingDamage } from './conditions.js';
import { enemyHealth } from './difficulty.js';
import { holdsTool } from './death.js';
import { castAtMirror, mirrorLedge, restoreIceLances, restoreMirror, tickMirror } from './boss-mirror.js';

export const altar=-96, bossX=130, bossMax=320;
export { copies, plantX };
export const isArena=p=>!!bossNames[p?.biome];
const arenaEdge=218;
const near=(s,x)=>Math.abs(s.x-x)<24 && !s.y;
const timer=(v,dt)=>v>dt+1e-8?v-dt:0;
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
// Pauses are multiples of five simulation steps so even rematches land on a frame.
const arenas={
  valley:   {hp:bossMax, damage:24, pause:100, reach:36},
  mushroom: {hp:560, damage:26, pause:90, reach:40},
  desert:   {hp:720, damage:30, pause:90, reach:44},
  frost:    {hp:900, damage:32, pause:80, reach:48},
  jungle:   {hp:480, damage:30, pause:80, reach:36},
  crystal:  {hp:1120, damage:34, pause:70, reach:46},
  depths:   {hp:1280, damage:38, pause:90, reach:48},
  sky:      {hp:1440, damage:40, pause:60, reach:52},
};
export const warningLength=.8, impactLength=.3;
function fightHealth(g,enhanced,id) {
  const base=enemyHealth(g,arenas[id].hp);
  return enhanced?Math.round(base*1.25):base;
}
export function arenaPrompt(g,s) {
  const m=s.boss;
  if(!m) {
    if(g.bossWins.has(s.portal.biome))
      return near(s,altar)?'E · Вызвать усиленного босса':'Победа · усиленный бой у алтаря';
    return near(s,altar)?'E · Начать бой':'Подойди к алтарю · E';
  }
  if(m.intro>0)return (m.enhanced?'Усиленный бой · ':'')+bossNames[s.portal.biome];
  if(m.field?.burrow)return fieldRules(m.arena).fieldHint(m,s);
  if(m.pattern>=3 && !m.mirror?.copy && (!m.field || warning(m))){
    const hint=attackFrame(m).hint;
    if(hint)return m.interrupted?'Удар сорван · атакуй':hint;
  }
  if(m.flash>0)return m.message;
  if(m.field){
    const hint=fieldRules(m.arena).fieldHint(m,s);
    if(hint)return hint;
  }
  if(s.portal.biome==='frost' && m.phase===2)return 'Лёд сохраняет инерцию · тормози заранее или прыгай';
  if(s.portal.biome==='jungle' && m.plant)return 'Разруши цветок мечом, чтобы прервать лечение';
  const ancient=activeAncient(g.h);
  if(ancient===yesterdayLight)return 'X · Три удара   G · Повтор силуэта';
  if(ancient===dawnThread)return 'X · Два попадания   F · Дорожка   G · Взрыв';
  if(ancient===hollowStar && s.portal.biome==='crystal' && (g.knowsIce || g.knowsBarrier))
    return [g.knowsIce && 'I · Копьё',g.knowsBarrier && 'U · Барьер','F · Обмен'].filter(Boolean).join('   ');
  if(s.portal.biome==='crystal' && (g.knowsIce || g.knowsBarrier))
    return ['J / X · Удар',g.knowsIce && 'I · Ледяное копьё',g.knowsBarrier && 'U · Барьер'].filter(Boolean).join('   ');
  if(g.h.tool===bowTool)return 'J / Z · стрела   V · яд   G · заряд   Лук '+durability(selectedBow(g))+'/100';
  return 'J / X · удар мечом   Space · прыжок';
}

export function restoreFight(s,raw,g) {
  if(!isArena(s.portal) || !Number.isInteger(raw?.hp) || raw.hp<1)return;
  const enhanced=raw.enhanced===true;
  if(enhanced!==g.bossWins.has(s.portal.biome))return;
  const maxHp=fightHealth(g,enhanced,s.portal.biome);
  if(raw.hp>maxHp)return;
  const number=(v,lo,hi)=>Number.isFinite(v)?clamp(v,lo,hi):lo;
  const arena=s.portal.biome;
  // Old saves included the displayed maximum. Keep the fraction of health
  // and restart the tell so loading never jumps straight into a faster hit.
  const oldBase=enemyHealth(g,18);
  const oldMax=enhanced?Math.round(oldBase*1.25):oldBase;
  const legacy=raw.maxHp===oldMax && raw.hp<=oldMax;
  const hp=legacy?Math.ceil(raw.hp*maxHp/oldMax):raw.hp;
  s.boss={arena,hp,maxHp,phase:raw.phase===2 || hp<=maxHp/2?2:1,
    ...(enhanced && {enhanced:true}),
    intro:number(raw.intro,0,1.4),time:legacy?0:number(raw.time,0,10),target:number(raw.target,-224,224),
    inv:number(raw.inv,0,1),hurt:0,flash:0,hit:!legacy && raw.hit===true,mask:Number.isInteger(raw.mask)?raw.mask&3:0,
    pattern:!legacy && Number.isInteger(raw.pattern) && raw.pattern>=0 && raw.pattern<8?raw.pattern:0,
    ...(Number.isFinite(raw.returnX) && !legacy && {returnX:raw.field?clamp(raw.returnX,arena==='depths'?78:-202,202):platformX(arena,raw.returnX)}),
    poison:number(raw.poison,0,1),
    plant:raw.plant===true,heal:number(raw.heal,0,3),change:number(raw.change,0,1),
    swordRemainder:number(raw.swordRemainder??0,-500,499),
    ...(s.portal.biome==='crystal' && {mirror:restoreMirror(raw.mirror)})};
  if(raw.field)s.boss.field=restoreField(arena,raw.field);
  if(raw.interrupted===true && !legacy && warning(s.boss) && attackFrame(s.boss).signature==='forge')
    s.boss.interrupted=true;
  if (s.boss.mirror && !s.boss.intro && g.knowsIce) {
    const lances=restoreIceLances(raw.iceLances,g.h.species==='cat');
    if (lances.length) s.boss.iceLances=lances;
  }
}
export function arenaFloor(id,x,phase){
  if(id==='valley' && phase===2 && x>=27 && x<=61)return -34;
  if(id==='crystal' && phase===2 && x>=mirrorLedge.left && x<=mirrorLedge.right) return mirrorLedge.y;
  if(id==='depths'){
    if(x>=78)return -56;
    if(x>=-6 && x<=46)return -28;
  }
  return 0;
}
export function period(m) {
  const pause=(arenas[m.arena]??arenas.valley).pause;
  return (pause*(m.phase===2?.5:1)*(m.enhanced?.8:1)+96)/120;
}
export const danger=m=>m.time>=period(m)-impactLength;
export const warning=m=>!m.field?.burrow && m.time>=period(m)-warningLength;
// Normalize the shortened tell and impact to the original pose curves.
export function attackAge(m) {
  const dt=m.time-(period(m)-impactLength);
  return dt*(dt<0?.9/(warningLength-impactLength):.6/impactLength);
}
function attackProgress(m) {
  const remaining=period(m)-m.time;
  return clamp(danger(m)?1-remaining/impactLength:(warningLength-remaining)/(warningLength-impactLength),0,1);
}
export function attackFrame(m) {
  const visible=!m.intro && warning(m);
  return patternFrame(m,m.field?.origin??m.field?.x??bossX,visible,visible && danger(m),visible?attackProgress(m):0);
}
export function bossPosition(m) {
  if(!m || m.intro || !Number.isFinite(m.target))return bossX;
  if(m.field){
    if(m.pattern===2 && warning(m) && !m.mirror?.copy && !m.field.burrow)
      return patternPosition(m,m.field.x,danger(m),attackProgress(m));
    if(m.returnX!=null && !warning(m)){
      const t=clamp(m.time/(period(m)-warningLength),0,1);
      return m.returnX+(m.field.x-m.returnX)*t*t*(3-2*t);
    }
    return m.field.x;
  }
  if(!warning(m)) {
    if(m.returnX==null)return bossX;
    const t=clamp(m.time/(period(m)-warningLength),0,1);
    return m.returnX+(bossX-m.returnX)*t*t*(3-2*t);
  }
  if(m.pattern)return patternPosition(m,bossX,danger(m),attackProgress(m));
  const age=attackAge(m);
  const smooth=x=>{const t=clamp(x,0,1);return t*t*(3-2*t);};
  const reach=(arenas[m.arena]??arenas.valley).reach;
  const dx=m.target-bossX,dir=Math.sign(dx);
  const pull=-dir*12*smooth((age+.9)/.48);
  const thrust=dir*Math.min(reach,Math.max(0,Math.abs(dx)-8));
  return bossX+(pull+(thrust-pull)*smooth((age+.32)/.32))*(1-smooth((age-.12)/.48));
}
export function bossFeet(m) {
  return arenaFloor(m.arena,bossPosition(m),m.phase)+(m.field?.y??0);
}
// During a rush the actor leaves its patrol path. Project attached platforms
// and armour onto the same pose used for collision and rendering.
export function fieldPose(m) {
  if(!m?.field || m.pattern!==2 || m.field.burrow || (!warning(m) && m.returnX==null))return m;
  return {...m,field:{...m.field,x:bossPosition(m),rush:1}};
}
export const lavaY=m=>m.phase===2?16-48*Math.min(1,m.change):16;
export const frostPatch=m=>m?.phase===2?{left:180-220*clamp(m.change??0,0,1),right:180}:null;
function move(s,input,dt,g){
  const m=s.boss,id=s.portal.biome,phase=m?.phase??1;
  const dir=Number(!!input.right)-Number(!!input.left),h=g.h;
  if(dir && !h.dash && !h.action)h.face=dir;
  const ice=id==='frost'?frostPatch(m):null;
  const onIce=ice && s.grounded && s.x>=ice.left && s.x<=ice.right;
  const inLava=id==='depths' && m && s.y>lavaY(m);
  const running=s.grounded && !input.jump && !h.guarding && !h.action && !onIce && !inLava;
  const desired=dir*(h.guarding?70:140)*movementRate(h)*walkingRate(h,s.grounded)*
    (running?practiceRate(g.professions,'athletics'):1);
  let speed=h.dash?h.face*64/dashTime*Math.min(1,h.dash/dt):desired;
  if(onIce && !h.dash) {
    const previous=Number.isFinite(s.iceVx)?s.iceVx:0;
    const step=(dir?240:50)*dt;
    speed=previous+clamp(desired-previous,-step,step);
  }
  if(id==='frost')s.iceVx=h.dash?0:speed;
  if(s.grounded && input.jump) {s.vy=jumpVelocity(h,-290);s.grounded=false;g.sounds.push('jump');}
  // The gust pushes only on the exposed side of the guardian.
  if(id==='sky' && m?.phase===2 && m.pattern===3 && warning(m) && !h.dash){
    const origin=m.field?.origin??bossX,dir=m.target<=origin?-1:1;
    if((s.x-origin)*dir>0)speed+=dir*attackProgress(m)*(danger(m)?94:38);
  }
  const x=clamp(s.x+speed*dt,-arenaEdge,arenaEdge);
  const floor=arenaFloor(id,x,phase);
  const prev=arenaFloor(id,s.x,phase);
  if(s.y<=floor || prev===floor) {
    const nextBridge=bridgeFloor(s,x);
    if(!input.down && s.grounded && s.y===bridgeFloor(s,s.x) && nextBridge<=floor)s.y=nextBridge;
    s.x=x;
  }
  s.vy+=dt*(id==='sky' && phase===2?435:780);
  const nextY=s.y+s.vy*dt;
  const bridge=!input.down && s.vy>=0 ? bridgeFloor(s,s.x) : Infinity;
  const step=!input.down && s.vy>=0?foothold(fieldPose(m),s.x,s.y):Infinity;
  const ground=Math.min(arenaFloor(id,s.x,phase),s.y<=bridge ? bridge : Infinity,step);
  s.y=Math.min(ground,nextY);
  s.grounded=s.y===ground;
  if(s.grounded)s.vy=0;
  h.vx=speed;
  if(dir && s.grounded)h.stride+=dt*140/41;
}
function message(m,label) {
  m.message=label;m.flash=.75;
}
function strike(g,s,m,a,origin=s) {
  const bx=bossPosition(m);
  const id=s.portal.biome;
  const reach=x=>a.fangMove==='bite'
    ? (x-origin.x)*a.face>=0 && Math.abs(x-origin.x)<=118
    : Math.abs(x-origin.x)<=60+(a.reach??0) && (x-origin.x)*a.face>=-12;
  if(id==='mushroom' && m.phase===2){
    for(const [i,x] of (copyPositions(m)??copies).entries())if(m.mask&(1<<i) && reach(x)){
      m.mask&=~(1<<i);
      if(m.field)m.field.spent=1;
      message(m,'Иллюзия рассеялась');
      return {x,y:arenaFloor(id,x,m.phase)-10};
    }
  }
  if(id==='jungle' && m.plant && reach(plantX)){
    m.plant=false;message(m,'Лечение прервано');
    return {x:plantX,y:arenaFloor(id,plantX,m.phase)-10};
  }
  const feet=bossFeet(m);
  if(m.field?.burrow || !reach(bx) || Math.abs(origin.y-feet)>70)return;
  const direct=origin===s;
  if(direct) {
    wolfHit(g);
    noteCombat(g.professions);
    if(a.strong)s.shakeUntil=g.t+.115;
    if(a.critical)s.criticalHit={at:g.t,x:bx,y:feet-24,dir:a.face};
    catRefund(g.h,a);
  }
  hitBoss(g,s,m,swordDamage(m,a.power*strikeHP,direct?g.h:undefined),a.critical?'critical':'normal');
  if(direct && !m.hp)heroNumber(g,hungerHeal(g.h),'heal');
  return {x:clamp(origin.x,bx-12,bx+12),y:feet-10};
}
function hitBoss(g,s,m,damage,kind='normal') {
  const bx=bossPosition(m);
  const id=s.portal.biome;
  if(!m.hp || m.field?.burrow)return;
  if (m.mirror?.barrier>0) {
    damage=shielded(m.mirror,damage);
    if (!damage) {
      combatNumber(g,bx,bossFeet(m)-44,0,kind);
      return;
    }
  }
  if(m.field && damage>0){
    const pose=fieldPose(m);
    damage=fieldRules(id).fieldHit(pose,s,g.h,damage,kind);
    if(pose!==m){
      const {x,rush,...changes}=pose.field;
      Object.assign(m.field,changes);
    }
    if(!damage)return;
  }
  if(damage>0 && kind!=='periodic' && warning(m) && !danger(m) && attackFrame(m).signature==='forge')
    m.interrupted=true;
  m.hp=Math.max(0,m.hp-damage);
  combatNumber(g,bx,bossFeet(m)-44,damage,kind);
  m.hurt=.16;
  g.sounds.push('hit');
  if(!m.hp){
    rememberDefeat(s,m,g.t);
    if(m.enhanced){
      if(!g.bossRematchWins.has(id)){
        enemyCoins(g,60);
        g.bossRematchWins.add(id);
        s.lootNotice={text:'Открыт бонус комплекта · '+bossNames[id],until:g.t+5};
      }
    }else if(!g.bossWins.has(id)){
      enemyCoins(g,30);victoryHeal(g);g.bossWins.add(id);
      award(g,'boss',id);
      wolfVictory(g,{x:bx,y:bossFeet(m)});
      const prize=grantVictoryLoot(g,'boss-'+id);
      if(prize)s.lootNotice={text:prize.items,hint:prize.hint,until:g.t+5};
    }
    g.sounds.push('win');
    if(s.ancient?.bridge)s.ancient={bridge:s.ancient.bridge};
    else delete s.ancient;
    s.boss=null;g.h.action=null;g.h.charge=0;return;
  }
  if(m.hp<=(m.maxHp??bossMax)/2 && m.phase===1){
    if(m.field){
      if(m.pattern===2 && bx!==m.field.x)m.returnX=bx;
      delete m.field.origin;
    }else if(m.pattern && bx!==bossX)m.returnX=bx;
    m.phase=2;m.time=0;m.change=0;m.hit=false;
    if(id==='mushroom')m.mask=3;
    if((id==='valley' || id==='crystal') && arenaFloor(id,s.x,2)<s.y)s.y=arenaFloor(id,s.x,2);
    message(m,id==='frost'?'Пожиратель замораживает пол':id==='crystal'?'На полу выросли кристаллы':'Вторая фаза');
  }
}
function mirrorAim(g,cast,sign) {
  return {...cast,x:cast.x+sign*Math.floor((g.viewWidth??512)/2),
    y:cast.y+sign*(Math.floor((g.viewHeight??288)/2)+64)};
}

function arenaCast(g,s,m,cast,origin=s) {
  const mana=g.h.mana;
  castAtMirror(g,origin,m,cast,label=>message(m,label));
  if(g.h.mana>=mana)return false;
  if(origin===s) {
    const aim=mirrorAim(g,cast,-1);
    if(aim.kind==='ice' && aim.x===s.x && aim.y===s.y-16)aim.x+=g.h.face;
    recordAncientSpell(g,aim,s);
  }
  return true;
}

function arenaSpecial(g,s,m) {
  const bx=bossPosition(m);
  const h=g.h;
  if(h.guarding || h.action || h.dash || h.charge || h.hurt>=.16 || h.stun || h.grab)return;
  const ancient=activeAncient(h);
  if(ancient===dawnThread)message(m,formDawnBridge(g,s));
  if(ancient!==hollowStar || !m.mirror)return;
  const floor=x=>arenaFloor(s.portal.biome,x,m.phase);
  const occupied=(_game,mark)=>Math.abs(mark.x)>arenaEdge ||
    mark.y>Math.min(floor(mark.x-6),floor(mark.x),floor(mark.x+6)) ||
    Math.abs(mark.x-bx)<22 && mark.y>bossFeet(m)-48 && mark.y-32<bossFeet(m);
  const label=swapAncientSpell(g,(cast,origin)=>arenaCast(g,s,m,mirrorAim(g,cast,1),origin),s,occupied);
  if(label)message(m,label);
}

function arenaAncientCombat(g,s,m) {
  const bx=bossPosition(m);
  if(!s.ancient)return false;
  const floor=x=>arenaFloor(s.portal.biome,x,m.phase);
  const target={id:'arenaBoss',x:bx,y:bossFeet(m),hp:m.hp};
  const clear=(_game,x,y,toX,toY)=>{
    const steps=Math.max(1,Math.ceil(Math.hypot(toX-x,toY-y)));
    for(let i=0;i<=steps;i++)if(y+(toY-y)*i/steps>=floor(x+(toX-x)*i/steps))return false;
    return true;
  };
  tickAncientCombat(g,(_game,_m,_y,_dir,power)=>{
    if(s.boss===m)hitBoss(g,s,m,power*strikeHP,'periodic');
  },(_game,anchor,stroke)=>strike(g,s,m,stroke,anchor),s,[target],clear);
  target.y=bossFeet(m);
  return !!s.boss && threadSlows(g,target,s,clear);
}

function arrows(g,s,m,input,dt,charged){
  let fired=false;
  if(m.poison>0){
    m.poison=timer(m.poison,dt);
    if(!m.poison)hitBoss(g,s,m,strikeHP,'periodic');
    if(!s.boss)return;
  }
  const h=g.h;
  const cast=input.cast;
  const special=cast?.kind==='arrow'||cast?.kind==='poisonArrow';
  if(charged || (special && !h.charge) || h.tool===bowTool && input.attack && input.press && !input.slash &&
      !h.action && !h.dash && !h.guarding && !h.charge){
    const aim=special && !charged?cast:input.bowAim;
    const kind=special && !charged?cast.kind:'arrow';
    const dx=aim?aim.x-Math.floor((g.viewWidth??512)/2)-s.x:h.face;
    const dy=aim?aim.y-Math.floor((g.viewHeight??288)/2)-64-s.y+16:0;
    if(Number.isFinite(dx) && Number.isFinite(dy)){
      const error=spendArrow(g,kind,charged);
      if(error)message(m,error);
      else {
        fired=true;
        if(h.bowSeries===3)message(m,'Z Z V · Две стрелы и яд');
        const len=Math.hypot(dx,dy);
        (s.arrows??=[]).push({x:s.x,y:s.y-16,dx:len?dx/len:h.face,dy:len?dy/len:0,
          ...(h.ambush && h.shadow>0 && {fromShadow:true}),
          remaining:charged?1.6:.8,kind,charged,power:attackPower(h)*(charged?2:1)});
      }
    }
  }
  if(!s.arrows)return;
  const id=s.portal.biome;
  const bx=bossPosition(m);
  s.arrows=s.arrows.filter(a=>{
    if(!s.boss)return false;
    a.x+=a.dx*300*dt;a.y+=a.dy*300*dt;a.remaining-=dt;
    if(a.y>=arenaFloor(id,a.x,m.phase))return false;
    if(Math.abs(a.x-bx)<=16 && a.y>=bossFeet(m)-48 && a.y<=bossFeet(m)+1 && !m.field?.burrow){
      noteCombat(g.professions);
      catRefund(h,a);
      wolfHit(g);hitBoss(g,s,m,a.power*strikeHP);
      if(a.kind==='poisonArrow')m.poison=1;
      return false;
    }
    return a.remaining>0 && Math.abs(a.x)<224;
  });
  return fired;
}
function hurtHero(g,s,base,lava,sourceX) {
  const h=g.h;
  if (h.charge) {h.charge=0;h.chargeBlocked=true;}
  const loss=shielded(h,lava?incomingDamage(h,base):defend(g,null,null,false,s.x-sourceX,base));
  h.hp=Math.max(0,h.hp-loss);
  if(loss>0) {g.heroHitAt=g.t;heroNumber(g,loss);}
  wolfHurt(g,loss);
  g.sounds.push('hurt');
  return loss;
}
function attacks(g,s,m,dt,fired) {
  const id=s.portal.biome;
  // Snap the shared animation and damage clock at exact step boundaries.
  const end=period(m), tell=end-warningLength, impact=end-impactLength;
  m.time+=dt;
  if(m.time>=end-1e-8){m.time=0;m.hit=false;m.pattern=nextPattern(m);delete m.returnX;delete m.interrupted;
    if(m.field)delete m.field.origin;}
  else if(Math.abs(m.time-tell)<1e-8)m.time=tell;
  else if(Math.abs(m.time-impact)<1e-8)m.time=impact;
  if(!warning(m) && !g.h.shadow)m.target=s.x;
  if(m.field && warning(m))m.field.origin??=m.field.x;
  if(id==='jungle' && m.plant){
    m.heal+=dt;
    if(m.heal>=2-1e-8 && m.hp<(m.maxHp??bossMax)){
      const heal=Math.min(strikeHP,(m.maxHp??bossMax)-m.hp);
      const x=bossPosition(m);
      combatNumber(g,x,bossFeet(m)-44,heal,'heal');
      m.hp+=heal;m.heal=0;message(m,'Сердце чащи +'+heal);
    }
  }
  const lava=id==='depths' && s.y>lavaY(m);
  const height=arenaFloor(id,s.x,m.phase)-s.y;
  const frame=!m.hit && danger(m)?attackFrame(m):null;
  const area=frame && !duelSafe(frame,s) && !withstand(frame.signature,s,g.h,bossPosition(m),fired) && frame.zones.some(z=>
    s.x>z.left && s.x<z.right && height<z.high && height+32>z.low);
  if(!m.inv && (lava || area)){
    if(!lava)m.hit=true;
    const h=g.h;
    if(h.inv || !lava && dashProtected(h))return;
    hurtHero(g,s,lava?5:arenas[id].damage,lava,bossPosition(m));
    m.inv=.5;
  }
}
export function tickArena(g,s,input,dt) {
  const id=s.portal.biome;
  const h=g.h;
  h.comboLeft=timer(h.comboLeft,dt);
  updateGuard(h,input,dt);
  if(input.dash && !h.dash && (!h.action || canCancelSwing(h.action)) && spendDash(h)){
    h.action=null;h.combo=0;h.charge=0;h.dash=dashTime;
  }
  move(s,input,dt,g);
  h.dash=timer(h.dash,dt);
  if(!s.boss && input.press && input.use && near(s,altar)){
    const enhanced=g.bossWins.has(id);
    delete s.arrows;
    restoreFight(s,{hp:fightHealth(g,enhanced,s.portal.biome),enhanced,field:{x:bossX,y:0,age:0},intro:1.4,plant:id==='jungle',target:s.x},g);
    g.sounds.push('rattle');
  }
  const m=s.boss;
  if(m)m.arena??=id;
  if(m?.field && !m.intro && !m.mirror?.copy && (m.pattern!==2 || !warning(m) || m.field.burrow)){
    const f=m.field;
    f.age+=dt;
    const from=f.x,buried=f.burrow;
    const contact=fieldRules(id).stepField(m,s,h,dt);
    if(f.burrow && !buried){
      // Suspend the normal attack underground. Show a fresh tell on return.
      m.time=Math.min(m.time,period(m)-warningLength);
      delete f.origin;
    }
    if(buried && !f.burrow)m.target=s.x;
    f.speed=clamp((f.x-from)/dt,-400,400);
    f.walk=((f.walk??0)+Math.min(3,Math.abs(f.x-from))*.105)%(Math.PI*2);
    if(contact && !m.inv && !h.inv && !dashProtected(h)){
      // A patch of spores chips health once. Direct collisions carry the full blow.
      hurtHero(g,s,id==='mushroom'?6:arenas[id].damage,false,f.x);
      m.inv=.5;
      if(h.hp<=0)return;
    }
  }
  const bx=bossPosition(m);
  const target=m && !m.intro?{x:bx,y:bossFeet(m),hp:m.hp,id:'arenaBoss'}:null;
  tickWolves(g,dt,input.ability,(_game,_target,_y,_dir,power)=>{
    hitBoss(g,s,m,power*strikeHP);
    target.hp=m.hp;
  },{x:s.x,y:s.y,target});
  if(!s.boss)return;
  if(m.intro>0){m.intro=timer(m.intro,dt);return;}
  m.inv=timer(m.inv,dt);m.flash=timer(m.flash,dt);m.hurt=timer(m.hurt,dt);
  m.change=Math.min(1,m.change+dt*.6);
  if (m.mirror) {
    tickMirror(g,s,m,dt,bx,x=>arenaFloor(id,x,m.phase),shot=>{
      noteCombat(g.professions);
      catRefund(h,shot);
      wolfHit(g);
      hitBoss(g,s,m,shot.power*strikeHP);
    },(base,x)=>hurtHero(g,s,base,false,x),label=>message(m,label),bossFeet(m));
    if (!s.boss || h.hp<=0) return;
    if(input.cast)arenaCast(g,s,m,input.cast);
  }
  if(input.special)arenaSpecial(g,s,m);
  if(input.bite && holdsTool(g,'sword'))startBite(g);
  const charged=chargeWeapon(g,!h.guarding && input.charge && (h.tool===bowTool || holdsTool(g,'sword')),dt);
  const fired=arrows(g,s,m,input,dt,charged);
  if(!s.boss)return;
  if(!charged && !h.action && !h.dash && !h.charge && !h.guarding && (input.attack && h.tool!==bowTool || input.slash) && holdsTool(g,'sword') && !onDisplay(g,'sword')){
    h.action=swing(g);
  }
  if(h.action){
    const a=h.action;
    if(!a.t)g.sounds.push('swing');
    a.t+=dt*attackRate(h)*gloveRate(h)*rageRate(g);
    if(a.t>=.18 && !a.hit) {
      a.hit=true;
      if(!a.ancient || a.ancient===activeAncient(h)) {
        if(a.heavy && a.ancient)releaseAncientCharge(g,a,s);
        const point=strike(g,s,m,a);
        if(s.boss)recordAncientStrike(g,a,point,s);
      }
    }
    if(a.t>=swingDuration(a)){h.action=null;h.comboLeft=.8;}
    if(!s.boss)return;
  }
  const slowed=arenaAncientCombat(g,s,m);
  if (s.boss && !m.mirror?.copy && !m.field?.burrow) attacks(g,s,m,slowed?dt*.6:dt,fired);
}
