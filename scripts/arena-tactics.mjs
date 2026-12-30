import { attackFrame, bossPosition, arenaFloor, period, warning } from '../game/boss-fight.js';
import { addStock } from '../game/inventory.js';
import { editPack } from '../game/pack-controls.js';
import { series } from '../game/series.js';
import { yesterdayLight } from '../game/ancient-items.js';
import { startEffect } from '../game/consumables.js';
import assert from 'node:assert/strict';

export function prepare(g,tier=4,buffs=true) {
  for(const item of Object.values(series)) {
    if(item.tier!==tier || !(item.kind==='sword' || item.defense && item.metal))continue;
    addStock(g,item.item,1);
    const app={};
    editPack(g,app,'cell:'+g.pack.cells.findIndex(c=>c?.item===item.item));
    assert.ok(editPack(g,app,'wear:'+item.slots[0]));
  }
  if(buffs) {
    startEffect(g.h,'defensePotion');
    startEffect(g.h,'stew');
  }
}

export function counter(g) {
  const {boss:m,x,grounded,portal:{biome}}=g.expedition;
  if(m.field)return react(g,m,g.expedition);
  const {kind,signature}=attackFrame(m);
  if(signature){
    const toward=m.target<=130?1:-1;
    const move=goal=>({left:x>goal+1.5,right:x<goal-1.5});
    const turn=(dir)=>g.h.action?{}:{left:dir<0,right:dir>0};
    const face=x<=130?1:-1;
    const strike=()=>g.h.face===face?{slash:true}:turn(face);
    const approach=goal=>Math.abs(goal-x)>2?move(goal):strike();
    if(signature==='sleep')return {};
    if(signature==='gaze')return g.h.face===-face && x!==130?{}:turn(-face);
    if(signature==='bellows')return g.h.face===face?{guard:true}:turn(face);
    if(signature==='iceBrake')return {jump:grounded && Math.abs(g.expedition.iceVx)>55,slash:true};
    if(signature==='iceRun' && warning(m))return {...move(130+toward*100),jump:grounded,slash:true};
    if(!warning(m))return Math.abs(x-130)>45?move(130):strike();
    switch(signature){
      case 'uproot':case 'gale':return approach(130+toward*19);
      case 'chorus':return approach(Math.max(148,m.target+19));
      case 'sporeRing':case 'mirrorTwin':case 'umbra':return approach(m.target+toward*31);
      case 'sinkingSand':return approach(m.target+toward*53);
      case 'sandEye':return approach(m.target+toward*40);
      case 'royalShelter':case 'slag':return approach(130-toward*15);
      case 'thornLink':return approach(148);
      case 'bloom':return m.plant?approach(m.target+toward*53):strike();
      case 'furnace':return approach(m.target<130?166:94);
      case 'skyMirror':return approach(m.target+(m.target>=0 && m.target<22?-1:toward)*18);
      case 'prismReturn':case 'sunrise':return {...strike(),jump:grounded && period(m)-m.time<=(signature==='sunrise'?.62:.54)};
      default:return strike();
    }
  }
  // The sky's low gravity keeps a jump airborne past the next wind-up.
  // Cross behind the caster after it commits to one side.
  const cross=biome==='sky' && m.phase===2 && ['bolt','wave','melee'].includes(kind);
  const retreat=kind==='native' && (biome==='desert' || biome==='sky');
  if(warning(m) && (retreat || cross || kind==='rain')) {
    const toward=m.target<=130?1:-1;
    const goal=biome==='sky'?130+toward*Math.max(22,(retreat?36:20)-Math.abs(m.target-130)):retreat?130+toward*32:m.target+toward*32;
    if(Math.abs(x-goal)>2)return {left:x>goal,right:x<goal,jump:biome==='frost' && grounded};
  }
  const left=period(m)-m.time;
  const jump=!retreat && !cross && kind!=='split' && kind!=='rain' && grounded && left<=.54 && left>.3;
  if((x-130)*g.h.face>0)return g.h.action?{jump}:{left:x>130,right:x<130,jump};
  return {slash:true,jump};
}

// Follow the actual body, including a change of side or a broken platform.
// Every response below is normal player input.
function hunt(g,m,s){
  const {x,y,grounded}=s,f=m.field,id=m.arena;
  const bx=bossPosition(m),dx=bx-x,left=period(m)-m.time;
  const {signature,kind}=attackFrame(m);
  const walk=(to,margin=2)=>({left:x>to+margin,right:x<to-margin});
  const face=dx<0?-1:1;
  const turn=dir=>g.h.action?{}:{left:dir<0,right:dir>0};
  const toward=m.target<=(f.origin??bx)?1:-1;
  const ready=left<.55 && left>.3;
  const follow=(to=bx,jump=false,margin=id==='mushroom'?6:16)=>{
    const step=walk(to,margin);
    if(Math.abs(dx)>60 || step.left || step.right)return {...step,jump,slash:Math.abs(dx)<55 && g.h.face===face};
    return g.h.face===face?{slash:true,jump}:{...turn(face),jump};
  };
  if(id==='sky' && m.phase===2 && kind==='native' && warning(m))return follow(m.target+(m.target>0?-38:38),false,3);
  if(id==='sky' && signature==='zenith')return {...follow(bx),down:true};
  if(id==='sky' && signature==='sunrise')return {...walk(x),jump:grounded && left<=.63,slash:Math.abs(dx)<55};
  if(id==='depths' && (f.armor??0)<2){
    const high=f.armor===1,goal=bx+(high?32:-39);
    if(grounded && y===(high?-116:-86) && Math.abs(x-goal)<=20)
      return g.h.face===face?{slash:true}:turn(face);
    if(high && y> -86 && grounded)return {...walk(bx-39),jump:true};
    return {...walk(goal,5),jump:grounded,down:!high && y===-116};
  }
  if(id==='jungle' && m.plant)return Math.abs(x-26)>52?walk(26):g.h.face===Math.sign(26-x)?{slash:true}:turn(Math.sign(26-x));
  if(id==='desert' && f.burrow)return walk(f.pit+(f.pit>0?-80:80));
  if(id==='crystal' && !f.refract && Math.abs(x-96)<26 && grounded && y===0)return {jump:true,slash:true};
  if(id==='frost' && f.skate>=2.45 && Math.abs(dx)<90)return follow(bx,grounded);
  if(id==='valley' && f.lift>=2.75 && f.lift<3.1)return follow(bx,grounded);
  if(id==='mushroom' && f.bloom>1.63 && !f.spent){
    const escape=f.spot+(f.spot>0?-58:58);
    const jump=grounded && (ready && !['gaze','sleep','sporeRing'].includes(signature) || f.bloom>2.34 && Math.abs(x-f.spot)<30);
    if(signature==='gaze' && warning(m))return {...turn(-face),jump};
    if(kind==='rain' && warning(m))return {...walk(m.target+(m.target>=f.spot?1:-1)*30),jump:grounded && left>.65};
    if(signature!=='sporeRing' && !(kind==='rain' && warning(m)))
      return {...walk(escape),jump,slash:signature!=='sleep' && Math.abs(dx)<55 && g.h.face===face};
  }
  const obstacle=grounded && arenaFloor(id,x+Math.sign(dx)*6,m.phase)<y;
  const climb=id==='sky' && grounded && y>-28 && f.y<-20 && (left>1.1 || m.phase===2);
  if(warning(m) && !m.hit){
    if(signature==='chorus')return follow(m.target+(m.target>0?-36:36),grounded && ready,3);
    if(signature==='gaze')return turn(-face);
    if(signature==='sleep')return {};
    if(signature==='bellows')return g.h.face===face?{guard:true}:turn(face);
    if(signature==='tremor')return g.h.face===face?{slash:true}:{};
    if(signature==='iceBrake')return {slash:true};
    if(signature==='iceRun')return {...walk(x>0?-190:190),slash:true};
    if(signature==='sunrise')return follow(bx,grounded && left<=.7);
    if(signature==='canopy' || signature==='iceCeiling' || signature==='zenith')return follow(bx);
    if(signature==='furnace')return follow(m.target<(f.origin??bx)?192:88,false,4);
    if(signature==='sporeRing' || signature==='umbra')return follow(m.target+toward*31,false,2);
    if(signature==='hedge' || signature==='vineJaws')return follow(m.target,false,3);
    if(signature==='sandEye')return follow(m.target+toward*40,false,2);
    if(signature==='sinkingSand'||signature==='mirrorTwin')return follow(m.target+toward*57,obstacle,2);
    if(signature==='slag'||signature==='royalShelter')return follow(f.origin??bx,obstacle,5);
    if(signature==='gale'||signature==='uproot')return follow((f.origin??bx)+toward*20,obstacle,6);
    if(signature==='skyMirror')return follow(m.target+(m.target>=0 && m.target<22?-1:toward)*18,obstacle,2);
    if(kind==='rain' || kind==='native' && id==='desert')return follow(m.target+toward*(id==='desert'?57:29),obstacle,3);
    if(!signature && kind==='split')return follow(m.target,false,3);
    if(signature==='forge')return follow(bx);
    return follow(bx,grounded && (ready||obstacle||climb));
  }
  return follow(bx,obstacle||climb);
}

const underAttack=new WeakSet();
const islandMargin=new WeakMap();
export function miniCounter(game) {
  const boss=game.miniBoss;
  const {h}=game,a=boss.attack;
  if(boss.biome==='mushroom' && boss.phase==='idle' && !boss.read?.turn &&
     game.slimes?.some(m=>m.hp>0 && Math.abs(m.x-h.x)<140 && Math.abs(m.y-h.y)<54))underAttack.add(boss);
  const width=boss.arena.right-boss.arena.left;
  const tight=width<110 && !underAttack.has(boss);
  const move=x=>{
    const goal=Math.max(boss.arena.left+5,Math.min(boss.arena.right-5,x));
    return {left:h.x>goal+2,right:h.x<goal-2,slash:true,aim:boss.x};
  };
  if(boss.disengaged)return {left:h.x>boss.arena.right,right:h.x<boss.arena.left};
  if(boss.biome==='sky') {
    // Stay on the island even when the falcon changes flanks. Meet it in the
    // air with a rising sword swing and use learned magic at range.
    const {left,right}=boss.arena;
    const magicSword=game.gear.mainHand===yesterdayLight;
    if(!islandMargin.has(boss)) {
      const nearby=game.slimes.filter(m=>Math.abs(m.x-boss.x)<130 && Math.abs(m.y-boss.y)<90);
      // Leave space for knockback, but keep the flight path in reach when
      // multiple enemies prevent a long chase across the island.
      const margin=magicSword?(right-left>200?26:24):(nearby.length>1?28:36);
      islandMargin.set(boss,margin);
    }
    const pad=islandMargin.get(boss);
    const goal=Math.max(left+pad,Math.min(right-pad,boss.x));
    const input=move(goal);
    if(Math.abs(h.x-goal)>52)input.slash=false;
    const flying=h.y-boss.y>32;
    input.jump=h.grounded && (flying || boss.phase==='warning' &&
      (a?.kind==='skim' && boss.time>.4 || a?.kind==='wingbeat' && boss.time>.47));
    if(magicSword && game.knowsSpark && h.mana>=1 && Math.round(game.t*120)%15===0)
      input.cast={x:boss.x,y:boss.y-12};
    return input;
  }
  if(a && !boss.hit && (boss.phase==='warning'||boss.phase==='attack')) {
    const remaining=boss.phase==='attack'?0:(a.warning??.85)-boss.time;
    if(['stomp','sandbed','icewheel'].includes(a.kind))
      return {...move(boss.x),jump:h.grounded && remaining<.17};
    if(a.kind==='rain') {
      // The outside spores land last, leave the whole strip clear.
      const side=a.targetX-boss.arena.left>boss.arena.right-a.targetX?-1:1;
      const goal=a.targetX+side*35;
      return move(goal);
    }
    if(a.kind==='skipcap'||a.kind==='clods')return move(boss.x-boss.dir*21);
    if(a.kind==='seed') {
      const gap=width>200?24:tight?14:width<150 && !underAttack.has(boss)?17:16;
      const input=move(boss.x+boss.dir*gap);
      if((h.conditions?.poison || h.hp<=50 && width<150) && game.knowsSpark && h.mana>=1 && Math.round(game.t*120)%30===0)input.cast={x:boss.x,y:boss.y-12};
      return input;
    }
    if(a.kind==='magma' || a.kind==='briar') {
      const target=a.kind==='briar'?a.rays[0]?.p.x:a.shots[0].path.at(-1).x;
      if(Number.isFinite(target))return move(target+(target-boss.arena.left>boss.arena.right-target?-32:32));
    }
    if(boss.biome==='valley' && a.kind!=='furrow' && remaining<.29)
      return {guard:true,left:h.x>boss.x,right:h.x<boss.x};
    if(['mandibles','rime'].includes(a.kind))return move(boss.x-boss.dir*24);
    if(['furrow','snare','split','cinders'].includes(a.kind)) {
      return {...move(boss.x),jump:h.grounded && remaining<.15};
    }
    if(['sirocco','icicles','halo'].includes(a.kind) && remaining<.32)
      return {guard:true,left:h.x>boss.x,right:h.x<boss.x};
  }
  // The spore cloud reaches 50 px including the hero's half-width.
  // Stay on the wider side and strike from the outer edge of sword reach.
  if (boss.biome==='mushroom') {
    if(h.conditions?.poison && game.knowsSpark && h.mana>=1 && Math.round(game.t*120)%18===0)
      return {...move(boss.x),cast:{x:boss.x,y:boss.y-12}};
    const {left,right}=boss.arena;
    const side=boss.x-left>right-boss.x?-1:1;
    const goal=Math.max(left+3,Math.min(right-3,boss.x+side*(tight?57:54)));
    if(game.h.x<left || game.h.x>right)return {left:game.h.x>right,right:game.h.x<left};
    if(Math.abs(goal-boss.x)<52 && !boss.hit &&
       (boss.phase==='attack' || boss.phase==='warning' && boss.time>=.35))
      return {guard:true,aim:boss.x};
    return {left:game.h.x>goal+1,right:game.h.x<goal-1,aim:boss.x,slash:true,
      jump:game.h.grounded && game.h.y>boss.y && Math.abs(game.h.x-goal)>18};
  }

}

function react(g,m,s){
  const next=hunt(g,m,s);
  const h=g.h;
  if(!['sky','mushroom'].includes(m.arena) || m.hit || h.dash || !h.stamina || m.inv || m.mirror?.copy)return next;
  const left=period(m)-m.time;
  if(left>.35)return next;
  const imminent=attackFrame({...m,time:Math.max(m.time,period(m)-.3)});
  const height=arenaFloor(m.arena,s.x,m.phase)-s.y;
  if(!imminent.zones.some(z=>s.x>z.left-2 && s.x<z.right+2 && height<z.high+2 && height+32>z.low))return next;
  if(['tremor','gaze','sleep','bellows','iceBrake','iceRun'].includes(imminent.signature))return next;
  if(left>.31 && !h.action)return {...next,slash:false};
  return {...next,dash:true,slash:false};
}
