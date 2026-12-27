import { CELL } from './grid.js';
import { houseTile } from './house-art.js';
import { materialTile } from './material-art.js';
import { drawDecor, drawFinish } from './decor-art.js';
import { packItem } from './item-art.js';
import { furnishings } from './decor.js';
import { itemName } from './inventory.js';
import { houseProjects } from './blueprint-catalog.js';
import { text, width } from './type.js';
import { acquiredPlanIds, blueprintCost, blueprintCursor, footprint, previewBlueprint, selection } from './blueprint.js';

const mint='a4e6cc', amber='ffcb62', cream='fff1c8', coral='ff807c';

function frame(b,x,y,w,h,color) {
  b.r(x,y,w,1,color);
  b.r(x,y+h-1,w,1,color);
  b.r(x,y,1,h,color);
  b.r(x+w-1,y,1,h,color);
}

function outline(b,app,rect) {
  const x=rect.x*CELL-app.cam, y=rect.y*CELL+app.viewTop;
  const w=rect.width*CELL, h=rect.height*CELL;
  b.shade(x,y,w,h,'50c3be',.22);
  frame(b,x,y,w,h,mint);
  for (const i of [x,x+w-1]) for (const j of [y,y+h-1]) b.r(i-1,j-1,3,3,amber);
}

function ghost(b,g,app,plan,cursor) {
  const {left,top,conflicts}=previewBlueprint(g,plan,cursor);
  const x=left-app.cam, y=top+app.viewTop;
  for (const p of plan.parts) {
    for (const [u,v] of footprint(p)) {
      const dx=x+u*CELL, dy=y+v*CELL;
      const back=p.layer==='back', color=back?'9ad0ff':p.layer==='object'?amber:mint;
      const image=houseTile(v===p.y?p.item:p.item.replace('Bottom','Top')) ?? materialTile(p.item);
      if (image) b.blit(image,dx,dy);
      else if (!back && u===p.x && v===p.y) {
        if (furnishings.includes(p.item) && p.item!=='torch') drawDecor(b,{decor:[{...p,x:dx,y:dy}]},0);
        else packItem(b,dx+8,dy+8,p.item);
      }
      if (p.color) drawFinish(b,dx,dy,p);
      b.shade(dx,dy,CELL,CELL,back?'357ab6':'388e88',.48);
      frame(b,dx+1,dy+1,CELL-2,CELL-2,color);
    }
  }
  for (const key of conflicts) {
    const [u,v]=key.split(',').map(Number);
    const dx=x+u*CELL, dy=y+v*CELL;
    b.shade(dx,dy,CELL,CELL,'b42c42',.76);
    b.line(dx+4,dy+4,dx+11,dy+11,cream);
    b.line(dx+4,dy+11,dx+11,dy+4,cream);
  }
  frame(b,x-1,y-1,plan.width*CELL+2,plan.height*CELL+2,conflicts.size?coral:mint);
  return conflicts.size;
}

function price(b,plan) {
  const rows=['Нужно'];
  for (const [item,count] of Object.entries(blueprintCost(plan))) {
    const label=itemName(item)+' '+count, row=rows.at(-1)+'   '+label;
    if (width(row)>b.w-26) rows.push(label);
    else rows[rows.length-1]=row;
  }
  const top=b.h-rows.length*12-9;
  b.shade(4,top,b.w-8,b.h-top-3,'21182c',.95);
  b.r(5,top,b.w-10,1,'d88a4d');
  rows.forEach((row,i)=>text(b,row,12,top+5+i*12,cream));
  return top;
}

export function paintBlueprint(b,g,app) {
  const state=app.blueprint, cursor=blueprintCursor(app);
  const draft=state.stage==='draft', preview=state.stage==='preview';
  const ids=acquiredPlanIds(g);
  let label, color=amber;
  if (preview) {
    const count=ghost(b,g,app,state.plan,state.anchor ?? cursor);
    const project=state.purchased && houseProjects.find(p=>p.id===state.id);
    const source=project ? project.name : !state.purchased?'Мой':ids.length>1?'Проект '+(ids.indexOf(state.id)+1)+'/'+ids.length:
      state.id===null?'Купленный':'Готовый';
    label=state.error || source+' · '+(count?'Помехи '+count:state.anchor?'Свободно':'Выберите место');
    color=count || state.error?coral:mint;
  } else if (draft) {
    outline(b,app,state.rect);
    label='Чертёж · '+state.plan.width+' х '+state.plan.height;
  } else {
    outline(b,app,selection(state.first ?? cursor,cursor));
    label=state.error?'Выделите постройку целиком':state.first?'Укажите противоположный угол':'Чертёж · Укажите первый угол';
  }
  if (draft || preview) {
    const top=price(b,state.plan);
    app.hits.push({id:'blueprint-price',x:4,y:top,w:b.w-8,h:b.h-top});
  }
  b.shade(4,3,b.w-8,26,'21182c',.95);
  text(b,label,12,12,color);
  let right=b.w-8;
  function action(id,title) {
    const w=width(title)+16, x=right-w;
    const hover=app.px>=x && app.px<right && app.py>=6 && app.py<26;
    app.hits.push({id:'blueprint-'+id,x,y:6,w,h:20});
    b.r(x,6,w,20,hover?'804022':'4d2a35');
    frame(b,x,6,w,20,hover?amber:'d88a4d');
    text(b,title,x+w/2,12,hover?amber:cream,.5);
    right=x-4;
  }
  action('close','Выйти');
  if (preview && state.anchor) {
    action('move','Переместить');
    action('build','Построить');
  } else if (draft || preview || state.first) action('new',preview?'Новый чертёж':'Заново');
  if (draft) action('save',g.blueprint?'Заменить и примерить':'Сохранить и примерить');
  else if (!state.anchor) {
    if ((!preview || state.purchased) && g.blueprint) action('previous','Мой чертёж');
    if (!state.purchased && ids.length) action('purchased',ids[0]===null && ids.length===1?'Купленный':'Готовые');
    if (state.purchased && ids.length>1) action('next','Следующий');
  }
  app.hits.push({id:'blueprint-toolbar',x:4,y:3,w:b.w-8,h:26});
}
