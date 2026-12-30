import { isFang, bonuses, fangDescription } from './fang.js';
import { pawOptions, transferPaw } from './paws.js';
import { workbenchInRange } from './craft.js';
import { nearbyChests } from './chests.js';
import { withdraw, insert } from './stock.js';
import { syncInventory } from './inventory.js';
import { text } from './type.js';
import { editScarf } from './tailor.js';
import { drawTailor } from './tailor-ui.js';
import { capacityDescription, upgradeDescription } from './gear-limits.js';
import { beginGearUpgrade, confirmGearUpgrade } from './gear-upgrade.js';
import { drawGearUpgrade } from './gear-upgrade-ui.js';

const order=Object.keys(bonuses);
export function dewBonus(blade,id) {
  if (!isFang(blade) || !blade.properties.some(p=>p.id===id)) return;
  const start=order.indexOf(id);
  return order.map((_,i)=>order[(start+i+1)%order.length]).find(v=>!blade.properties.some(p=>p.id===v));
}

// Plan the empty bucket as well, before spending the dew or changing the blade.
function dewPlan(g) {
  if (g.expedition || !g.stations?.some(s=>s.item==='enchanting' && workbenchInRange(g,s)))
    return {error:'Подойди к столу зачарования'};
  const pack={...g.pack,cells:g.pack.cells.slice()};
  let chest,slots;
  if (!withdraw(pack,'dewBucket',1)) {
    chest=nearbyChests(g).find(c=>c.slots.some(v=>v?.item==='dewBucket'));
    if (!chest) return {error:'Нужно ведро звёздной росы'};
    slots=chest.slots.slice();
    if (!withdraw({cells:slots,quick:[]},'dewBucket',1)) return {error:'Нет росы'};
  }
  if (!insert(pack,'bucket',1)) return {error:'Освободи место для пустого ведра'};
  return {pack,chest,slots};
}

function targets(g,slot) {
  return g.pack.cells.flatMap((c,i)=>c && pawOptions(g,slot,i).length?[i]:[]);
}

function choose(g,p,slot) {
  p.target=slot;
  p.targetId=g.pack.cells[slot]?.instanceId;
  p.take=pawOptions(g,p.slot,slot)[0];
  p.replace=g.pack.cells[slot]?.properties?.[0]?.id;
}

function preview(g,p) {
  const blade=g.pack.cells[p.slot];
  if (p.mode==='dew') {
    const next=dewBonus(blade,p.replace);
    return {next,...dewPlan(g)};
  }
  if (blade.favorite) return {error:'Сними отметку избранного с донора'};
  if (blade.instanceId===g.equippedFangId) return {error:'Сначала сними клинок с руки'};
  const target=g.pack.cells[p.target];
  if (!target || target.instanceId!==p.targetId ||
      !pawOptions(g,p.slot,p.target).includes(p.take) || !target.properties.some(v=>v.id===p.replace))
    return {error:'Нужен другой клинок с отличающимися бонусами'};
  return {next:p.take};
}

export function editProperties(g,app,id,secondary) {
  if (secondary || app.chestOpen || app.stashMenu) return false;
  if (id==='property:cancel') {delete app.properties;return false;}
  if (g.h.hp<=0 || g.respawn || g.noclip) return false;
  const selection=app.packSelection;
  const p=app.properties;
  if (!p && id==='property:scarf' && g.scarfGift) {
    app.properties={mode:'scarf'};
    app.packSelection=null;
    app.packHint='';
    return false;
  }
  if (p?.mode==='scarf') {
    if (id==='property:scarf-toggle') return editScarf(g,app,'toggle');
    if (id.startsWith('property:scarf-claim:')) return editScarf(g,app,'claim',id.slice(21));
    return false;
  }
  if (p?.mode==='gearUpgrade') {
    if (id!=='property:gear-confirm' || !confirmGearUpgrade(g,p)) return false;
    delete app.properties;
    return true;
  }
  if (!p && id.startsWith('property:gear:')) {
    const upgrade=beginGearUpgrade(g,selection,id.slice('property:gear:'.length));
    if (upgrade) {
      app.properties=upgrade;
      app.packSelection=null;
      app.packHint='';
    }
    return false;
  }
  const slot=p?.slot??selection?.slot, blade=g.pack.cells[slot];
  if (!isFang(blade) || !blade.properties.length) return false;
  if (!p) {
    if (id!=='property:open' || selection?.item!==blade.item || selection.chestId!==undefined) return false;
    app.properties={slot,instanceId:blade.instanceId,mode:'dew',replace:blade.properties[0].id};
    app.packSelection=null;
    app.packHint='';
    return false;
  }
  if (blade.instanceId!==p.instanceId) return false;
  const [group,action,value]=id.split(':');
  if (group!=='property') return false;
  if (action==='dew') {
    p.mode='dew';p.replace=blade.properties[0].id;
  } else if (action==='paws' && g.h.species==='raccoon') {
    p.mode='paws';choose(g,p,targets(g,slot)[0]);
  } else if (action==='cycle' && p.mode==='paws') {
    const list=targets(g,slot);
    choose(g,p,list[(list.indexOf(p.target)+list.length+(value==='left'?-1:1))%list.length]);
  } else if (action==='take' && p.mode==='paws' && pawOptions(g,slot,p.target).includes(value)) {
    p.take=value;
  } else if (action==='replace') {
    const target=p.mode==='paws'?g.pack.cells[p.target]:blade;
    if (target?.properties.some(v=>v.id===value)) p.replace=value;
  } else if (action==='apply') {
    const plan=preview(g,p);
    if (!plan.next || plan.error) return false;
    if (p.mode==='dew') {
      const properties=blade.properties.map(v=>v.id===p.replace?{...v,id:plan.next}:v);
      plan.pack.cells[slot]={...blade,properties};
      g.pack=plan.pack;
      if (plan.chest) plan.chest.slots=plan.slots;
      syncInventory(g);
    } else if (!transferPaw(g,slot,p.target,p.take,p.replace)) return false;
    app.packHint='Клинок · '+bonuses[p.replace]+'  >  '+bonuses[plan.next];
    delete app.properties;
    return true;
  }
  return false;
}

export function drawProperties(b,g,app,button,panel) {
  if (app.properties.mode==='gearUpgrade') return drawGearUpgrade(b,g,app,button,panel);
  if (app.properties.mode==='scarf') return drawTailor(b,g,app,button,panel);
  const p=app.properties, blade=g.pack.cells[p.slot], paws=p.mode==='paws';
  const x=Math.floor((b.w-462)/2),y=Math.floor((b.h-254)/2);
  const amber='ffcb62',mint='a4e6cc',cream='fff1c8';
  panel(b,x,y,462,254);
  const label=(str,u,v,color=cream)=>text(b,str,x+u,y+v,color);
  function btn(id,str,u,v,w,active=false) {
    const ink=button(b,app,'property:'+id,x+u,y+v,w,20);
    text(b,str,x+u+w/2,y+v+6,active?mint:ink,.5);
    if(active)b.r(x+u+4,y+v+18,w-8,1,mint);
  }
  btn('dew','Перековка росой',12,10,139,!paws);
  if(g.h.species==='raccoon')btn('paws','Очумелые лапки',156,10,140,paws);
  btn('cancel','Назад',369,10,80);
  if(!isFang(blade) || blade.instanceId!==p.instanceId)return;
  const plan=preview(g,p),target=g.pack.cells[p.target];
  const line=(c,i)=>'Яч. '+(i+1)+' · '+fangDescription(c)[0]+(c.instanceId===g.equippedFangId?' · в руке':'');
  label(paws?'Разобрать клинок':'Зубастый клинок',16,45,amber);
  label(line(blade,p.slot),16,60);
  const choices=pawOptions(g,p.slot,p.target);
  blade.properties.forEach(({id},i)=>{
    if(paws && !choices.includes(id))label(bonuses[id],26,91+i*25,'b49893');
    else btn((paws?'take:':'replace:')+id,bonuses[id],16,85+i*25,195,id===(paws?p.take:p.replace));
  });
  b.r(x+228,y+40,1,124,'876352');
  if(paws) {
    label('Получатель',244,45,amber);
    if(target && choices.length){
      if(targets(g,p.slot).length>1){
        btn('cycle:left','<',386,36,28);btn('cycle:right','>',420,36,28);
      }
      label(line(target,p.target),244,60);
      target.properties.forEach(({id},i)=>btn('replace:'+id,bonuses[id],244,85+i*25,201,id===p.replace));
    }
  } else {
    label('Смыть один бонус',244,45,amber);
    label('У стола зачарования',244,67);
    label('Цена · 1 ведро звёздной росы',244,88);
    label('Пустое ведро вернётся',244,106);
    label('в рюкзак',244,118);
  }
  label('Улучшение '+upgradeDescription(blade),16,161,mint);
  label(capacityDescription(blade),226,161,mint);
  b.r(x+15,y+175,430,1,'876352');
  if(plan.next)label(bonuses[p.replace]+'  >  '+bonuses[plan.next],16,181,mint);
  label(plan.error || (paws?'Первый клинок исчезнет вместе с остальными бонусами':'Редкость и особые свойства сохранятся'),16,199,paws||plan.error?'ffab91':cream);
  if(plan.next && !plan.error)btn('apply',paws?'Разобрать и перенести':'Смыть свойство',242,222,203);
}
