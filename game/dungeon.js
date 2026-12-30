import { jumpVelocity } from './mimic-loot.js';
import { walkingRate } from './vitals.js';
import { noteMovement, practiceRate } from './professions.js';
import { runSpeed, strideLength } from './mob-tactics.js';
import { trailClue } from './trail-rooms.js';

import { layout } from './dungeon-plans.js';
import { features, open, prompt, operate, advanceMechanisms, hazard, restoreMechanisms, overlaps, touchesHazard } from './dungeon-mechanics.js';
export const threshold=64;
export const dungeonId=p=>p.room??p.color??'green';
export const dungeonMap=p=>layout(dungeonId(p));
export const dungeonFeatures=s=>features(s,dungeonId(s.portal));
export const dungeonOpen=s=>open(s,dungeonId(s.portal));

export function startDungeon(portal) {
  const s={portal,trail:true,x:threshold,y:0,vy:0,grounded:true,progress:0};
  restoreMechanisms(s);
  return s;
}

const groundAt=(map,x)=>Math.min(map.ground[Math.floor((x-6)/64)],map.ground[Math.ceil((x+6)/64)-1]);
const above=(x,r)=>x+6>r.x && x-6<r.x+r.w;

export function restoreDungeon(portal,raw) {
  const s=startDungeon(portal),map=dungeonMap(portal);
  restoreMechanisms(s,raw.mechanisms);
  s.x=Number.isFinite(raw.x)&&raw.x>=6&&raw.x<=map.width-6?raw.x:threshold;
  const floor=groundAt(map,s.x);
  s.y=Number.isFinite(raw.y)&&raw.y>=-460&&raw.y<=floor?raw.y:floor;
  // A mushroom launch with both jump rings and the Mimic boots reaches
  // 472 * sqrt(1.20 * 1.15) upward. The falling speed is unchanged.
  const fastestRise=portal.room===131 ? -555 : -510;
  s.vy=Number.isFinite(raw.vy)&&raw.vy>=fastestRise&&raw.vy<=510?raw.vy:0;
  s.grounded=!s.vy&&(s.y===floor||map.ledges.some(r=>above(s.x,r)&&s.y===r.y));
  if(s.railDir && (portal.room!==126||s.x!==s.railX||s.y!==0))s.railDir=0;
  for(const r of dungeonFeatures(s)){
    if(r.kind==='sluice'&&overlaps(s,r)&&s.y<r.y+r.h+32)s.y=r.y+r.h+32;
    if(moving(r)&&overlaps(s,r)&&!s.vy&&s.y===r.y)s.grounded=true;
  }
  s.progress=Number.isInteger(raw.progress)?raw.progress&15:0;
  s.roomSeen=raw.roomSeen===true;
  return s;
}

function clueAt(s) {
  return dungeonMap(s.portal).clues.find(r=>s.grounded&&s.y===r.y&&Math.abs(s.x-r.x)<22);
}
const directions={
  127:['Следы глины ведут к дому ткача за дальней дверью.','За дверью ищи последний дом верхней улицы.'],
  128:['Гримуар в дальнем зале, на верхней полке.','В дальнем зале ищи полку с полумесяцем.'],
  129:['За дальней дверью ищи проход с двумя чертами.','К погребальной камере ведёт верхний проход в зале.'],
  131:['За дверью иди по тропе голубых грибов.','В дальнем зале поляна на верхнем ярусе.'],
  133:['Следы уходят за дверь в конце пути.','В дальнем зале ищи лежанку на уступе.'],
  136:['Рудная крошка ведёт к вагонетке в дальнем зале.','За дверью иди вдоль верхнего рельса к горну.'],
};
const moving=r=>r.kind==='lift'||r.kind==='orbit'||r.kind==='cart';
const atDoor=(s,door)=>s.grounded&&Math.abs(s.x-door.x)<=24&&s.y===door.y;

export function dungeonPrompt(s) {
  const id=dungeonId(s.portal),map=layout(id);
  if(s.grounded&&s.y===0&&Math.abs(s.x-threshold)<=24)return 'E · Вернуться к порталу';
  if(atDoor(s,map.exit))return dungeonOpen(s)?'E · Войти в зал':'Заперто · '+map.goal;
  const clue=clueAt(s);
  if(clue && s.progress&(1<<clue.index))return directions[id][clue.index/2];
  return (clue&&trailClue(s,clue.index))||prompt(s,id);
}

function velocity(s,g,input,dir,jump,items,dt) {
  const h=g.h;
  const wet=items.some(r=>r.kind==='water'&&Math.abs(s.x-r.x)<r.w/2&&s.y>=r.y+6);
  const wind=items.find(r=>r.kind==='wind'&&overlaps(s,r)&&s.y>=r.y);
  const ice=items.some(r=>r.kind==='ice'&&overlaps(s,r)&&s.y===r.y);
  const spring=items.some(r=>r.kind==='spring'&&overlaps(s,r)&&s.y===r.y);
  if(jump)s.vy=jumpVelocity(h,spring?-472:-300);
  if(wind&&!input.down)s.vy=Math.max(-172,s.vy-1160*dt);
  else if(wet){
    if(input.down)s.vy=110;
    else if(input.up||input.jump)s.vy=s.y<=10?-212:-112;
    else s.vy=Math.min(67,s.vy+150*dt);
  }else s.vy=Math.min(420,s.vy+780*dt);
  const speed=runSpeed*walkingRate(h,s.grounded)*(h.guarding?.5:1);
  if(ice){
    const target=dir*speed*1.35,change=(dir?450:96)*dt;
    s.glide+=Math.max(-change,Math.min(change,target-s.glide));
    return s.glide;
  }
  const running=s.grounded && !jump && !h.guarding && !h.action && !wind &&
    !items.some(r=>r.kind==='lava' && touchesHazard(s,r));
  s.glide=dir*(wet?89:speed*(running?practiceRate(g.professions,'athletics'):1));
  return s.glide;
}

function move(s,map,items,dx,dt,down){
  const x=Math.max(6,Math.min(map.width-6,s.x+dx));
  const blocked=items.some(r=>r.kind==='sluice'&&Math.abs(x-r.x)<r.w/2+5&&s.y<r.y+r.h+32);
  if(!blocked&&s.y<=groundAt(map,x))s.x=x;
  let floor=groundAt(map,s.x);
  if(!down){
    for(const r of map.ledges)if(s.y<=r.y&&above(s.x,r))floor=Math.min(floor,r.y);
    for(const r of items)if(moving(r)&&s.y<=r.y&&overlaps(s,r))floor=Math.min(floor,r.y);
  }
  s.y=Math.min(floor,s.y+s.vy*dt);
  for(const r of items)if(r.kind==='sluice'&&overlaps(s,r)&&s.y<r.y+r.h+32){
    s.y=r.y+r.h+32;s.vy=Math.max(0,s.vy);
  }
  s.grounded=s.y===floor;
  if(s.grounded)s.vy=0;
}

export function walkDungeon(g,input,dt) {
  const s=g.expedition,id=dungeonId(s.portal),map=layout(id),h=g.h,old=s.x;
  const dir=Number(!!input.right)-Number(!!input.left);
  const steps=Math.max(1,Math.ceil(dt*120)),step=dt/steps;
  let items;
  for(let i=0;i<steps;i++){
    const riding=s.railDir;
    items=advanceMechanisms(s,id,step,input);
    if(!riding){
      // Measure only the player's movement, after the platform has carried them.
      const x=s.x,y=s.y,jump=input.jump && s.grounded && !s.jumpHeld;
      const vx=velocity(s,g,input,dir,jump,items,step);
      move(s,map,items,vx*step,step,input.down);
      noteMovement(g.professions,{moved:dir*(s.x-x)>0,jumped:jump && s.y<y,dt:step});
    }
    s.jumpHeld=!!input.jump;
    hazard(g,s,id,items,step);
    if(h.hp<=0)return;
  }
  h.vx=(s.x-old)/dt;
  if(dir&&!h.action)h.face=dir;
  if(s.grounded&&!s.railDir)h.stride+=Math.abs(s.x-old)/strideLength;
  if(!s.grounded||!input.press||!input.use)return;
  if(s.y===0 && Math.abs(s.x-threshold)<=24)return 'exit';
  if(atDoor(s,map.exit)&&dungeonOpen(s))return 'hall';
  const clue=clueAt(s);
  if(clue)s.progress|=1<<clue.index;
  else operate(s,id,items);
}
