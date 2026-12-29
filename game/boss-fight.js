import { refund as catRefund } from './cat-talents.js';
import { award } from './progression.js';
import { combatNumber, heroNumber } from './combat-numbers.js';
import { activeAncient, dawnThread, hollowStar, yesterdayLight } from './ancient-items.js';
import { bridgeFloor, formDawnBridge, recordAncientStrike, releaseAncientCharge, threadSlows, tickAncientCombat } from './ancient-combat.js';
import { recordAncientSpell, swapAncientSpell } from './ancient-spell.js';
import { rememberDefeat } from './boss-exit.js';
import { enemyCoins, hungerHeal, victoryHeal, jumpVelocity, gloveRate } from './mimic-loot.js';
import { noteCombat, practiceRate } from './professions.js';
import { bossNames } from './gates.js';
import { holdsTool } from './death.js';
import { swing, swingDuration, startBite, swordDamage, chargeWeapon, canCancelSwing } from './sword.js';
import { attackPower } from './abilities.js';
import { bowTool, selectedBow, durability } from './bow.js';
import { onDisplay, spendArrow } from './inventory.js';
import { updateGuard, defend } from './defense.js';
import { walkingRate, spendDash, dashProtected, dashTime, shielded } from './vitals.js';
import { castAtMirror, mirrorLedge, restoreIceLances, restoreMirror, tickMirror } from './boss-mirror.js';
import { rageRate, tickWolves, wolfHit, wolfHurt, wolfVictory } from './wolf-pack.js';
import { attackRate, movementRate, incomingDamage } from './conditions.js';
import { enemyHealth } from './difficulty.js';

export const altar=-96, bossX=130, bossMax=18;
export const copies=[-24,62], plantX=26;
export const isArena=p=>!!bossNames[p?.biome];
const arenaEdge=218;
const near=(s,x)=>Math.abs(s.x-x)<24 && !s.y;
const timer=(v,dt)=>v>dt+1e-8?v-dt:0;
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const warningLength=1.5, impactLength=.6;
function fightHealth(g,enhanced) {
  const base=enemyHealth(g,bossMax);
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
  if(m.flash>0)return m.message;
  if(s.portal.biome==='frost' && m.phase===2)return 'Лёд сохраняет инерцию · тормози заранее или прыгай';
  if(s.portal.biome==='jungle' && m.plant)return 'Разруши цветок мечом, чтобы прервать лечение';
  if(activeAncient(g.h)===yesterdayLight)return 'X · Три удара   G · Повтор силуэта';
  if(activeAncient(g.h)===dawnThread)return 'X · Два попадания   F · Дорожка   G · Взрыв';
  if(activeAncient(g.h)===hollowStar && s.portal.biome==='crystal' && (g.knowsIce || g.knowsBarrier))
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
  const maxHp=fightHealth(g,enhanced);
  if(raw.hp>maxHp)return;
  const number=(v,lo,hi)=>Number.isFinite(v)?clamp(v,lo,hi):lo;
  s.boss={hp:raw.hp,maxHp,phase:raw.phase===2 || raw.hp<=maxHp/2?2:1,
    ...(enhanced && {enhanced:true}),
    intro:number(raw.intro,0,1.4),time:number(raw.time,0,10),target:number(raw.target,-224,224),
    inv:number(raw.inv,0,1),hurt:0,flash:0,hit:raw.hit===true,mask:Number.isInteger(raw.mask)?raw.mask&3:0,
    poison:number(raw.poison,0,1),
    plant:raw.plant===true,heal:number(raw.heal,0,3),change:number(raw.change,0,1),
    swordRemainder:number(raw.swordRemainder??0,-500,499),
    ...(s.portal.biome==='crystal' && {mirror:restoreMirror(raw.mirror)})};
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
  const pause=m.phase===2?.75:1.5;
  return (m.enhanced?pause*.8:pause)+warningLength;
}
export const danger=m=>m.time>=period(m)-impactLength;
export const warning=m=>m.time>=period(m)-warningLength;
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
  const ground=Math.min(arenaFloor(id,s.x,phase),s.y<=bridge ? bridge : Infinity);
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
  const id=s.portal.biome;
  const reach=x=>a.fangMove==='bite'
    ? (x-origin.x)*a.face>=0 && Math.abs(x-origin.x)<=118
    : Math.abs(x-origin.x)<=60+(a.reach??0) && (x-origin.x)*a.face>=-12;
  if(id==='mushroom' && m.phase===2){
    for(const [i,x] of copies.entries())if(m.mask&(1<<i) && reach(x)){
      m.mask&=~(1<<i);
      message(m,'Иллюзия рассеялась');
      return {x,y:arenaFloor(id,x,m.phase)-10};
    }
  }
  if(id==='jungle' && m.plant && reach(plantX)){
    m.plant=false;message(m,'Лечение прервано');
    return {x:plantX,y:arenaFloor(id,plantX,m.phase)-10};
  }
  const feet=arenaFloor(id,bossX,m.phase);
  if(!reach(bossX) || Math.abs(origin.y-feet)>70)return;
  const direct=origin===s;
  if(direct) {
    wolfHit(g);
    catRefund(g.h,a);
    noteCombat(g.professions);
    if(a.strong)s.shakeUntil=g.t+.115;
    if(a.critical)s.criticalHit={at:g.t,x:bossX,y:feet-24,dir:a.face};
  }
  hitBoss(g,s,m,swordDamage(m,a.power,direct?g.h:undefined),a.critical?'critical':'normal');
  if(direct && !m.hp)heroNumber(g,hungerHeal(g.h),'heal');
  return {x:clamp(origin.x,bossX-12,bossX+12),y:feet-10};
}
function hitBoss(g,s,m,damage,kind='normal') {
  const id=s.portal.biome;
  if(!m.hp)return;
  if (m.mirror?.barrier>0) {
    damage=shielded(m.mirror,damage);
    if (!damage) {
      combatNumber(g,bossX,arenaFloor(id,bossX,m.phase)-44,0,kind);
      return;
    }
  }
  combatNumber(g,bossX,arenaFloor(id,bossX,m.phase)-44,damage,kind);
  m.hp=Math.max(0,m.hp-damage);
  m.hurt=.16;
  g.sounds.push('hit');
  if(!m.hp){
    rememberDefeat(s,m,g.t);
    if(m.enhanced){
      if(!g.bossRematchWins.has(id)){
        enemyCoins(g,60);
        g.bossRematchWins.add(id);
      }
    }else if(!g.bossWins.has(id)){
      enemyCoins(g,30);victoryHeal(g);g.bossWins.add(id);
      award(g,x27bossx27,id);
      wolfVictory(g,{x:bossX,y:arenaFloor(id,bossX,m.phase)});
    }
    g.sounds.push('win');
    if(s.ancient?.bridge)s.ancient={bridge:s.ancient.bridge};
    else delete s.ancient;
    s.boss=null;g.h.action=null;g.h.charge=0;return;
  }
  if(m.hp<=(m.maxHp??bossMax)/2 && m.phase===1){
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
  const h=g.h;
  if(h.guarding || h.action || h.dash || h.charge || h.hurt>=.16 || h.stun || h.grab)return;
  const ancient=activeAncient(h);
  if(ancient===dawnThread)message(m,formDawnBridge(g,s));
  if(ancient!==hollowStar || !m.mirror)return;
  const floor=x=>arenaFloor(s.portal.biome,x,m.phase);
  const occupied=(_game,mark)=>Math.abs(mark.x)>arenaEdge ||
    mark.y>Math.min(floor(mark.x-6),floor(mark.x),floor(mark.x+6)) ||
    Math.abs(mark.x-bossX)<22 && mark.y>floor(bossX)-48 && mark.y-32<floor(bossX);
  const label=swapAncientSpell(g,(cast,origin)=>arenaCast(g,s,m,mirrorAim(g,cast,1),origin),s,occupied);
  if(label)message(m,label);
}

function arenaAncientCombat(g,s,m) {
  if(!s.ancient)return false;
  const floor=x=>arenaFloor(s.portal.biome,x,m.phase);
  const target={id:'arenaBoss',x:bossX,y:floor(bossX),hp:m.hp};
  const clear=(_game,x,y,toX,toY)=>{
    const steps=Math.max(1,Math.ceil(Math.hypot(toX-x,toY-y)));
    for(let i=0;i<=steps;i++)if(y+(toY-y)*i/steps>=floor(x+(toX-x)*i/steps))return false;
    return true;
  };
  tickAncientCombat(g,(_game,_m,_y,_dir,power)=>{
    if(s.boss===m)hitBoss(g,s,m,power,'periodic');
  },(_game,anchor,stroke)=>strike(g,s,m,stroke,anchor),s,[target],clear);
  target.y=floor(bossX);
  return !!s.boss && threadSlows(g,target,s,clear);
}

function arrows(g,s,m,input,dt,charged){
  if(m.poison>0){
    m.poison=timer(m.poison,dt);
    if(!m.poison)hitBoss(g,s,m,1,'periodic');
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
  s.arrows=s.arrows.filter(a=>{
    if(!s.boss)return false;
    a.x+=a.dx*300*dt;a.y+=a.dy*300*dt;a.remaining-=dt;
    if(a.y>=arenaFloor(id,a.x,m.phase))return false;
    if(Math.abs(a.x-bossX)<=16 && a.y>=arenaFloor(id,bossX,m.phase)-48){
      noteCombat(g.professions);
      catRefund(h,a);
      wolfHit(g);hitBoss(g,s,m,a.power);
      if(a.kind==='poisonArrow')m.poison=1;
      return false;
    }
    return a.remaining>0 && Math.abs(a.x)<224;
  });
}
function hurtHero(g,s,base,lava,sourceX) {
  const h=g.h;
  if(h.charge){h.charge=0;h.chargeBlocked=true;}
  const loss=shielded(h,lava?incomingDamage(h,base):defend(g,null,null,false,s.x-sourceX,base));
  h.hp=Math.max(0,h.hp-loss);
  if(loss>0){g.heroHitAt=g.t;heroNumber(g,loss,lava?'periodic':'hero');}
  wolfHurt(g,loss);
  g.sounds.push('hurt');
  return loss;
}
function attacks(g,s,m,dt) {
  const id=s.portal.biome;
  m.time+=dt;
  if(m.time>=period(m)){m.time=0;m.hit=false;}
  if(!warning(m) && !g.h.shadow)m.target=s.x;
  if(id==='jungle' && m.plant){
    m.heal+=dt;
    if(m.heal>=2 && m.hp<(m.maxHp??bossMax)){
      combatNumber(g,bossX,arenaFloor(id,bossX,m.phase)-44,1,'heal');
      m.hp++;m.heal=0;message(m,'Сердце чащи +1');
    }
  }
  const lava=id==='depths' && s.y>lavaY(m);
  const storm=id==='desert';
  const area=Math.abs(m.target-s.x)<(storm?50:30) && (storm || s.y>arenaFloor(id,s.x,m.phase)-32);
  if(!m.inv && (lava || !m.hit && danger(m) && area)){
    if(!lava)m.hit=true;
    const h=g.h;
    if(h.inv || !lava && dashProtected(h))return;
    hurtHero(g,s,lava?5:12,lava,bossX);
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
    restoreFight(s,{hp:fightHealth(g,enhanced),enhanced,intro:1.4,plant:id==='jungle',target:s.x},g);
    g.sounds.push('rattle');
  }
  const m=s.boss;
  const target=m && !m.intro?{x:bossX,y:arenaFloor(id,bossX,m.phase),hp:m.hp,id:'arenaBoss'}:null;
  tickWolves(g,dt,input.ability,(_game,_target,_y,_dir,power)=>{
    hitBoss(g,s,m,power);
    target.hp=m.hp;
  },{x:s.x,y:s.y,target});
  if(!s.boss)return;
  if(m.intro>0){m.intro=timer(m.intro,dt);return;}
  m.inv=timer(m.inv,dt);m.flash=timer(m.flash,dt);m.hurt=timer(m.hurt,dt);
  m.change=Math.min(1,m.change+dt*.6);
  if (m.mirror) {
    tickMirror(g,s,m,dt,bossX,x=>arenaFloor(id,x,m.phase),shot=>{
      noteCombat(g.professions);
      wolfHit(g);
      hitBoss(g,s,m,shot.power);
    },(base,x)=>hurtHero(g,s,base,false,x),label=>message(m,label));
    if (!s.boss || h.hp<=0) return;
    if(input.cast)arenaCast(g,s,m,input.cast);
  }
  if(input.special)arenaSpecial(g,s,m);
  if(input.bite)startBite(g);
  const charged=chargeWeapon(g,!h.guarding && input.charge && (h.tool===bowTool || holdsTool(g,'sword')),dt);
  arrows(g,s,m,input,dt,charged);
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
  if(s.boss && !m.mirror?.copy)attacks(g,s,m,slowed?dt*.6:dt);
}
