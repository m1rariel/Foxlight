import { text, width } from './type.js';
import { packItem } from './item-art.js';
import { paths, guideModes, guideGoal, guideRecipe, guideCost, recipeTarget, setGuideMode,
  showGuideTarget, trackGuideRecipe } from './guide.js';
import { chapters, guideCard, guideLesson, lessonDone, pageFor, targetFor } from './guide-pages.js';
import { itemName } from './inventory.js';

const gold='ffce76', mint='9fe3bd', cream='fff1cf', sand='d9b498';
const chapterOf=id=>chapters.findIndex(([,pages])=>pages.includes(id));
const currentPage=(g,app)=>app.guidePage ?? pageFor(guideGoal(g));

function words(label,maxWidth) {
  const lines=[];
  for (const word of label.split(' ')) {
    const line=lines[lines.length-1];
    if (!line || width(line+' '+word)>maxWidth) lines.push(word);
    else lines[lines.length-1]+=' '+word;
  }
  return lines;
}
function fit(label,w) {
  if (width(label)<=w) return label;
  while (label && width(label+'…')>w) label=label.slice(0,-1);
  return label+'…';
}

function action(b,app,button,id,label,x,y,w,h,active=false) {
  const color=button(b,app,'guide:'+id,x,y,w,h,'thin');
  if (active) {
    b.r(x+2,y+1,w-4,h-3,'64403a');
    b.r(x+3,y+h-3,w-6,1,gold);
  }
  text(b,fit(label,w-6),x+w/2,y+(h-7)/2,active?gold:color,.5);
}

function highlight(b,g,app,cam) {
  const marker=g.guide.marker;
  if (!marker) return;
  const t=marker.target;
  let x,y,w=22,h=28;
  if (t.button) {
    const hit=app.hits.find(hit=>hit.id===t.button);
    if (!hit) return;
    x=hit.x+hit.w/2;
    y=hit.y+hit.h/2;
    w=hit.w+4;
    h=hit.h+4;
  } else {
    if (t.respawn>0 || t.hp<=0) return;
    // The HUD camera is already centred and scaled at the hero.
    const s=100/(app.scale || 100);
    x=g.h.x-cam+(t.x-g.h.x)*s;
    y=g.h.y+app.viewTop+(t.y-g.h.y-12)*s;
  }
  const dx=Math.sign(x-b.w/2),dy=Math.sign(y-b.h/2);
  const outsideX=x<13 || x>b.w-13, outsideY=y<16 || y>b.h-16;
  x=Math.round(Math.max(13,Math.min(b.w-13,x)));
  y=Math.round(Math.max(16,Math.min(b.h-16,y)));
  const color=Math.floor(marker.remaining*4)%2 ? gold : cream;
  if (outsideX || outsideY) {
    const u=outsideX?dx:0,v=outsideY?dy:0;
    b.oval(x,y,10,10,'2b1a33');
    b.poly(color,x+u*7,y+v*7,x-u*4+v*5,y-v*4-u*5,x-u*4-v*5,y-v*4+u*5);
    return;
  }
  for (const u of [-1,1]) for (const v of [-1,1]) {
    const a=Math.round(x+u*w/2),c=Math.round(y+v*h/2);
    b.line(a,c,a-6*u,c,color,2);
    b.line(a,c,a,c-6*v,color,2);
  }
  b.star(x,y-Math.round(h/2)-6,4,gold);
}

export function drawGuideHud(b,g,cam,app,panel,button,y=80) {
  const book=g.guide;
  if (!book || app.mode!=='play' || g.respawn>0) return;
  if (book.mode!=='off' || book.marker) highlight(b,g,app,cam);
  if (book.mode==='off') return;
  // Keep status bars and combat telegraphs clear. A collapsed journal can
  // still be opened while its goal and hint timers are suspended.
  if (book.quiet || book.collapsed) {
    action(b,app,button,book.quiet?'open':'collapse',book.quiet?'Журнал':'+ Журнал',b.w-73,y,63,17);
    return;
  }
  const card=guideCard(g);
  const detailed=book.mode==='novice' || book.hints.length || book.tracked;
  const w=192,x=b.w-w-10,h=detailed?56:43;
  panel(b,x,y,w,h);
  packItem(b,x+15,y+14,card.icon);
  text(b,fit(card.goal,146),x+27,y+10,book.signal?mint:gold);
  action(b,app,button,'collapse','-',x+w-21,y+6,16,15);
  if (detailed) text(b,fit(card.hint,w-14),x+7,y+24,cream);
  const bottom=y+h-21;
  const open=card.id==='next'?'Куда дальше':card.id==='tracking'?'Материалы':
    card.id==='tree' || card.id==='pick'?'Как создать':'Журнал';
  action(b,app,button,'open',open,x+6,bottom,88,16);
  if (card.id==='cast' || card.id==='next') action(b,app,button,'route','К маяку',x+97,bottom,89,16);
  else action(b,app,button,'show','Показать',x+97,bottom,89,16,book.idle>=25);
  // Do not mine or swing through the blank part of the objective.
  app.hits.push({id:'guide:card',x,y,w,h});
}

function openPage(g,app) {
  const card=guideCard(g);
  app.guideReturn=app.mode==='quest'?'quest':'play';
  app.mode='guide';
  app.guidePage=card.id==='tracking' ? null : pageFor(card.id);
  app.guideTracking=card.id==='tracking';
  app.guideMessage='';
}

function reveal(g,app,target) {
  if (showGuideTarget(g,target)) {
    app.mode='play';
    g.guide.quiet=0;
    return;
  }
  if (app.mode!=='guide') openPage(g,app);
  app.guideMessage='Цели рядом нет. Поищи в другом месте или позже.';
}

export function guideAction(g,app,id) {
  const book=g.guide;
  if (!book || !id.startsWith('guide:')) return false;
  const [,cmd,arg]=id.split(':');
  if (cmd==='open') openPage(g,app);
  else if (cmd==='route') {
    openPage(g,app);
    app.guidePage='beacon';
  }
  else if (cmd==='collapse') book.collapsed=!book.collapsed;
  else if (cmd==='show') {
    const card=guideCard(g);
    reveal(g,app,card.info ? recipeTarget(g,card.info) : targetFor(card.id));
  } else if (cmd==='card') return true;
  else if (app.mode!=='guide') return false;
  else if (cmd==='close') app.mode=app.guideReturn || 'play';
  else if (cmd==='mode') {
    setGuideMode(g,arg);
    app.guideMessage=book.mode==='off'?'Подсказки скрыты. Журнал доступен по Q и G.':
      book.mode==='standard'?'Краткая цель и помощь при затруднениях':'Подробные подсказки и помощь при задержке';
  } else if (cmd==='nav') {
    const page=currentPage(g,app),chapter=chapterOf(page),rows=chapters[chapter][1];
    if (arg==='ArrowLeft' || arg==='ArrowRight') {
      const next=(chapter+(arg==='ArrowLeft'?-1:1)+chapters.length)%chapters.length;
      return guideAction(g,app,'guide:chapter:'+next);
    }
    if (arg!=='ArrowUp' && arg!=='ArrowDown') return false;
    const next=(rows.indexOf(page)+(arg==='ArrowUp'?-1:1)+rows.length)%rows.length;
    return guideAction(g,app,'guide:page:'+rows[next]);
  }
  else if (cmd==='chapter' || cmd==='page') {
    const page=cmd==='chapter' ? chapters[Number(arg)]?.[1][0] : arg;
    if (chapterOf(page)<0) return false;
    Object.assign(app,{guidePage:page,guideTracking:false,guideMessage:''});
  } else if (cmd==='locate') {
    const info=app.guideTracking ? guideRecipe(g,book.tracked) : null;
    reveal(g,app,info ? recipeTarget(g,info) : targetFor(currentPage(g,app)));
  } else if (cmd==='track') {
    if (book.mode==='off') return false;
    const cancel=book.tracked===arg;
    if (!trackGuideRecipe(g,cancel?null:arg)) return false;
    app.guideTracking=false;
    app.guideMessage=cancel?'Отслеживание выключено':'Материалы появятся у цели на экране';
  } else if (cmd==='tracked' && book.tracked) {
    app.guideTracking=true;
    app.guideMessage='';
  } else if (cmd==='path' && paths.includes(arg) && g.lit && book.mode!=='off') {
    book.path=book.path===arg ? null : arg;
    trackGuideRecipe(g,null);
    app.mode='play';
  } else if (cmd==='again') {
    const page=currentPage(g,app);
    if (book.mode==='off') return false;
    Object.assign(book,{collapsed:false,idle:0,hints:[{id:page,remaining:10,more:false}]});
    app.mode='play';
  } else return false;
  return true;
}

export function drawGuide(b,g,app,panel,button) {
  const book=g.guide;
  const x=Math.floor((b.w-492)/2),y=Math.floor((b.h-270)/2);
  b.shade(0,0,b.w,b.h,'160e25',.74);
  panel(b,x,y,492,270);
  const act=(id,label,u,v,w,h=19,active=false)=>action(b,app,button,id,label,x+u,y+v,w,h,active);
  const link=(id,u,v,w,h)=>button(b,app,'guide:'+id,x+u,y+v,w,h,'flat');
  text(b,'Путеводитель',x+15,y+13,gold,0,2);
  text(b,'Подсказки',x+180,y+16,sand);
  b.r(x+240,y+9,170,21,'291e32');
  for (const [i,[key,label]] of Object.entries(guideModes).entries()) {
    const u=241+i*56,selected=book.mode===key;
    const color=link('mode:'+key,u,10,56,19);
    if (selected) b.r(x+u,y+10,56,19,'654039');
    text(b,label,x+u+28,y+16,selected?gold:color,.5);
  }
  act('close','Назад',421,9,59,21);

  const page=currentPage(g,app),chapter=chapterOf(page);
  const tracking=app.guideTracking && book.tracked;
  b.r(x+11,y+55,470,1,'69413f');
  chapters.forEach(([name],i)=>{
    const u=11+i*94,selected=chapter===i && !tracking;
    const color=link('chapter:'+i,u,34,94,22);
    text(b,name,x+u+47,y+41,selected?gold:color,.5);
    if (selected) b.r(x+u+9,y+54,76,2,gold);
  });
  b.r(x+9,y+61,143,200,'2d2135');
  chapters[chapter][1].forEach((id,i)=>{
    const top=62+i*20;
    const selected=!tracking && id===page;
    const color=link('page:'+id,10,top,141,20);
    if (selected) {
      b.r(x+10,y+top,141,20,'583439');
      b.r(x+10,y+top,3,20,gold);
    }
    text(b,guideLesson(g,id).title,x+21,y+top+6,selected?gold:color);
    if (lessonDone(g,id)) {
      b.line(x+137,y+top+10,x+139,y+top+12,mint);
      b.line(x+139,y+top+12,x+144,y+top+7,mint);
    }
  });
  if (book.tracked) act('tracked','Мои материалы',10,242,141,19,!!tracking);

  const lesson=guideLesson(g,page);
  const info=guideRecipe(g,tracking || lesson.recipe);
  const title=tracking ? itemName(info.item) : lesson.title;
  const body=tracking ? 'Считаются вещи из рюкзака и сундуков\nв пределах шести клеток. Для изготовления\nподойди к нужной станции.' : lesson.body;
  packItem(b,x+177,y+76,tracking ? info.item : lesson.icon);
  const size=width(title,2)<=284?2:1;
  text(b,title,x+194,y+(size===2?69:72),gold,0,size);
  if (!tracking && g.lit && paths.includes(page) && book.mode!=='off')
    act('path:'+page,book.path===page?'Снять цель':'Моя цель',386,66,93,20,book.path===page);
  body.split('\n').forEach((line,i)=>text(b,line,x+169,y+95+i*15,cream));

  if (info) {
    b.r(x+167,y+157,312,1,'69413f');
    const costs=info.known ? words(guideCost(info),309) : [];
    if (info.known) {
      costs.forEach((line,i)=>text(b,line,x+169,y+163+i*12,mint));
      act('recipe:'+info.id,'Открыть рецепт',167,199,153);
    } else text(b,'Как открыть рецепт',x+169,y+164,gold);
    text(b,info.hint,x+169,y+(costs.length>1?187:180),info.ready?mint:sand);
    if (book.mode!=='off') act('track:'+info.id,book.tracked===info.id?'Не отслеживать':'Отслеживать',326,199,153);
  } else if (page==='note' || page==='beacon') {
    ['crop','stone','wood','spark'].forEach((id,i)=>{
      packItem(b,x+184+i*76,y+175,id);
      const done=lessonDone(g,id==='crop'?'plant':id);
      text(b,done?'1 / 1':'0 / 1',x+196+i*76,y+172,done?mint:sand);
    });
  } else if (page==='cast') {
    text(b,g.knowsSpark?'Искра изучена · наведи курсор и нажми K':'Сначала зажги маяк',x+169,y+166,gold);
  }
  if (app.guideMessage) text(b,app.guideMessage,x+169,y+224,sand);
  if (tracking || page!=='cast') act('locate','Показать цель',167,239,153,21,true);
  if (!tracking && book.mode!=='off') act('again','Повторить подсказку',326,239,153,21);
}
