import { chosen } from './talents.js';
import { ancientItem } from './ancient-items.js';
import { CELL } from './grid.js';
import { deskClasp } from './scribe-ruins.js';
import { isPersonalChest, personalChest, CHEST_SIZE, validChestStack } from './chests.js';
import { MAX_STACK, copyStack, woodSpecies } from './backpack.js';
import { syncInventory } from './inventory.js';
import { wet } from './water.js';
import { text, width } from './type.js';

const talent = (g,rank,side) => g.h.species==='raccoon' && chosen(g.h,rank,side);
const personal = g => g.chests.filter(c=>isPersonalChest(g,c));

export function assignPersonal(g,chest) {
  const keep = talent(g,20,'b') && personalChest(g);
  if (g.guest) {
    g.personalChestIds=keep && keep!==chest ? [keep.id,chest.id] : [chest.id];
  } else {
    for (const other of g.chests) if (other!==keep) delete other.personal;
    chest.personal=true;
  }
  g.personalId=chest.id;
}

export function raccoonDelta(g) {
  if (g.h.species!=='raccoon') return {};
  const state={};
  if (g.guest && g.personalChestIds?.length) state.chests=personal(g).map(c=>c.id);
  if (talent(g,20,'b') && g.personalId) state.selected=g.personalId;
  if (g.slimeMemory>0) state.memory=g.slimeMemory;
  if (g.courier) state.courier={...g.courier};
  return Object.keys(state).length ? {raccoon:state} : {};
}

export function restoreRaccoon(g,save) {
  if (g.h.species!=='raccoon') return;
  const data=save?.raccoon;
  if (g.guest) {
    const ids=new Set(Array.isArray(data?.chests) ? data.chests : []);
    const limit=talent(g,20,'b') ? 2 : 1;
    g.personalChestIds=g.chests.filter(c=>ids.has(c.id)).slice(0,limit).map(c=>c.id);
    if (g.personalChestIds.includes(data?.selected)) g.personalId=data.selected;
  } else if (talent(g,20,'b') && Array.isArray(save?.chests)) {
    // The host's legacy chest format restores one binding before talents.
    const ids=new Set(save.chests.filter(c=>c?.personal===true).map(c=>c.id));
    const pair=g.chests.filter(c=>ids.has(c.id)).slice(0,2);
    for (const c of g.chests) {
      if (pair.includes(c)) c.personal=true;
      else delete c.personal;
    }
    if (pair.some(c=>c.id===data?.selected)) g.personalId=data.selected;
  }
  if (talent(g,30,'a') && Number.isFinite(data?.memory) && data.memory>0)
    g.slimeMemory=Math.min(20,data.memory);
  const job=data?.courier;
  if (talent(g,30,'b') && Number.isFinite(job?.left) && job.left>0 && job.left<=10 &&
      personal(g).some(c=>c.id===job.id)) g.courier={id:job.id,left:job.left};
}

function compatible(cell,stack) {
  return cell?.item===stack.item && !cell.favorite && !cell.instanceId && !stack.instanceId &&
    stack.item!=='bow' && woodSpecies(cell)===woodSpecies(stack) && cell.count<MAX_STACK;
}

function worn(g,stack) {
  if (stack.item==='bow') return stack.bowId && stack.bowId===g.equippedBowId;
  if (stack.item==='fangBlade') return stack.instanceId===g.equippedFangId;
  if (ancientItem(stack.item)) return stack.instanceId===g.equippedAncientId;
  // Gear without an instance number uses the first matching stack.
  return g.pack.cells.find(c=>c?.item===stack.item)===stack;
}

// Each delivery consumes at most one source slot. Recheck reservations and
// capacity at delivery time, even if the player rearranged either inventory.
function transfer(g,chest,matchOnly,preview=false) {
  const slots=chest?.slots;
  if (!Array.isArray(slots) || slots.length!==CHEST_SIZE ||
      !slots.every(c=>c===null || validChestStack(c))) return 0;
  const pack=g.pack, quick=new Set(pack.quick.map(ref=>ref?.slot));
  const equipped=new Set(Object.values(g.gear));
  let moved=0;
  for (const [i,stack] of pack.cells.entries()) {
    if (!stack || stack.favorite || quick.has(i) || !validChestStack(stack) ||
        (equipped.has(stack.item) && worn(g,stack))) continue;
    const targets=slots.filter(c=>compatible(c,stack));
    const empty=matchOnly ? -1 : slots.indexOf(null);
    if (!targets.length && empty<0) continue;
    if (preview) return 1;
    for (const target of targets) {
      const count=Math.min(stack.count,MAX_STACK-target.count);
      target.count+=count;
      stack.count-=count;
      moved+=count;
      if (!stack.count) break;
    }
    if (stack.count && empty>=0) {
      slots[empty]=copyStack(stack);
      moved+=stack.count;
      stack.count=0;
    }
    if (!stack.count) pack.cells[i]=null;
    if (!matchOnly) break;
  }
  if (moved) syncInventory(g);
  return moved;
}

export function remoteAction(g,app,chest,id,secondary) {
  if (secondary || app.packSelection || !app.remoteChest || !app.chestOpen ||
      chest!==personalChest(g) || chest.id!==app.chestId) return false;
  if (id==='matchChest' && talent(g,20,'a')) {
    const moved=transfer(g,chest,true);
    app.packHint=moved ? 'Перенесено · '+moved : 'Нет подходящих стопок';
    return moved>0;
  }
  if (!talent(g,20,'b')) return false;
  const next=personal(g).find(c=>'personal:'+c.id===id);
  if (!next || next===chest) return false;
  g.personalId=app.chestId=next.id;
  app.packHint='';
  return true;
}

export function drawRemoteActions(b,g,app,button,x,y) {
  if (talent(g,20,'a')) {
    const color=button(b,app,'matchChest',x+105,y+39,138,18,'thin');
    text(b,'Сложить совпадающие',x+174,y+44,color,.5);
  } else if (talent(g,20,'b')) {
    const pair=personal(g);
    if (pair.some(c=>width('Сундук '+c.id)>60)) {
      // The current chest is already named to the right of these controls.
      const other=pair.find(c=>c.id!==app.chestId);
      if (other) {
        const color=button(b,app,'personal:'+other.id,x+105,y+39,148,18,'thin');
        text(b,'Сундук '+other.id,x+179,y+44,color,.5);
      }
      return;
    }
    for (const [i,c] of pair.entries()) {
      const left=x+105+i*73;
      const color=c.id===app.chestId ? 'a4e6cc' : button(b,app,'personal:'+c.id,left,y+39,68,18,'thin');
      text(b,'Сундук '+c.id,left+34,y+44,color,.5);
    }
  }
}

export function rememberSlime(g,m) {
  if (talent(g,30,'a') && (m.id==null || m.id==='slime') && m.hp<=0) g.slimeMemory=20;
}

export function ultimate(g) {
  const h=g.h;
  if (h.species!=='raccoon' || g.expedition || g.noclip || g.respawn>0 || h.hp<=0 ||
      h.grab || h.stun>0 || h.dash || h.hurt>=.16) return false;
  if (talent(g,30,'a') && g.slimeMemory>0 && !wet(g,h.x,h.y-6)) {
    g.slimeMemory=0;
    g.raccoonJump=true;
    return true;
  }
  const chest=personalChest(g);
  if (!talent(g,30,'b') || g.courier || !chest || !transfer(g,chest,false,true)) return false;
  g.courier={id:chest.id,left:10};
  return true;
}

export function tickRaccoon(g,dt) {
  if (g.slimeMemory>0) g.slimeMemory=g.slimeMemory<=dt+1e-9 ? 0 : g.slimeMemory-dt;
  const job=g.courier;
  if (!job) return;
  const chest=g.chests.find(c=>c.id===job.id && isPersonalChest(g,c));
  if (!chest || !talent(g,30,'b') || g.h.hp<=0 || g.respawn>0) {
    delete g.courier;
    return;
  }
  const pending=t=>Math.ceil(Math.max(0,t-1e-9)/2);
  const before=pending(job.left);
  job.left=Math.max(0,job.left-dt);
  const after=pending(job.left);
  if (after<before && personalChest(g)) {
    for (let i=after;i<before;i++) transfer(g,chest,false);
  }
  if (!after) delete g.courier;
}

function label(b,x,y,str,color) {
  const w=width(str)+8;
  const left=Math.round(Math.max(2,Math.min(b.w-w-2,x-w/2)));
  b.r(left,y,w,13,'251d35');
  text(b,str,left+4,y+3,color);
}

export function drawRaccoon(b,g,cam) {
  const h=g.h, s=g.scribe;
  if (h.species!=='raccoon' || g.expedition || g.noclip || g.respawn>0 || h.hp<=0) return;
  const x=Math.round(h.x-cam), y=Math.round(h.y), gold='ffcf68', mint='8ef7dc';
  if (s && !s.opened && talent(g,10,'a')) {
    const dx=s.tiles[2].x-h.x, dy=s.tiles[2].y-h.y;
    const d=Math.hypot(dx,dy);
    if (d<=12*CELL) {
      const u=d ? dx/d : 0, v=d ? dy/d : 1;
      const r=10+Math.round(2*Math.sin(g.t*6));
      const a=x+Math.round(u*r), c=y-51+Math.round(v*r);
      for (const [size,col] of [[6,'241833'],[4,gold]]) {
        b.poly(col,a+u*size,c+v*size,a-(u+v)*size,c+(u-v)*size,a+(v-u)*size,c-(v+u)*size);
      }
    }
  }
  if (s && !s.dismantled && talent(g,10,'b') && Math.hypot(s.desk.x-h.x,s.desk.y-h.y)<=12*CELL) {
    const tx=s.desk.x-cam, ty=Math.round(s.desk.y)-81;
    label(b,tx,ty,'Стол · 2 доски, 1 гвоздь',gold);
    if (deskClasp(g)) label(b,tx,ty+13,'Серебряная застёжка',mint);
  }
  if (g.slimeMemory>0) label(b,x,y-97,'Enter · Прыжок '+Math.ceil(g.slimeMemory),mint);
  if (g.courier) {
    const a=x-23*h.face, c=y-36+Math.round(Math.sin(7*g.t)*2);
    const wing=3+Math.round(4*Math.abs(Math.cos(23*g.t)));
    b.r(a-wing,c-9,2*wing+1,2,'d4e4df');
    b.r(a-1,c-7,3,3,'97654d');
    b.r(a-7,c-5,15,11,'261d32');
    b.r(a-6,c-4,13,8,'d48742');
    b.r(a-5,c-3,11,4,'384459');
    b.r(a-3,c-2,2,2,mint);
    b.r(a+2,c-2,2,2,mint);
    b.r(a-4,c+2,Math.ceil(g.courier.left*.9),1,gold);
    const ray=Math.round(4*(1-g.courier.left%2/2));
    b.r(a-ray,c+8,2*ray+1,1,gold);
    b.r(a,c+8-ray,1,2*ray+1,'fff3cd');
  }
}
