import { mix, Screen } from './art.js';
import { text, width } from './type.js';
import { drawPortrait } from './hero.js';
import { characters } from './characters.js';
import { presets } from './difficulty.js';
import { deathPreview, worldDifficulty } from './difficulty-ui.js';

const ink = '101d2c', cream = 'fff0cc', muted = 'a4beb9', gold = 'efb968';
// Limit the large animated sprite to the inside of one portrait.
const portrait = new Screen(36, 61);
// The idle fox needs extra room on the left for its tail and scarf.
const titleFox = new Screen(48, 61);
const idleHero = { face:1, grounded:true, vx:0, vy:0, stride:0, tool:5, action:null, charge:0, hurt:0, land:0 };

function fit(value, pixels) {
  const line = String(value ?? '').replace(/[\r\n\t]/g, ' ');
  if (width(line) <= pixels) return line;
  const source = Array.from(line);
  while (source.length && width(source.join('') + '...') > pixels) source.pop();
  return source.join('') + '...';
}

function frame(b, x, y, w, h, active = false) {
  b.r(x + 2, y + 3, w, h, '07151e');
  b.r(x, y, w, h, active ? gold : '50716e');
  b.r(x + 1, y + 1, w - 2, h - 2, ink);
  b.r(x + 3, y + 3, w - 6, 1, active ? '8c7350' : '29444a');
  for (const [u, v] of [[x,y], [x+w-1,y], [x,y+h-1], [x+w-1,y+h-1]]) b.p(u,v,ink);
}

function control(b, app, id, label, x, y, w, h = 22, options = {}) {
  const hover = app.px >= x && app.px < x+w && app.py >= y && app.py < y+h;
  const active = !options.disabled && (hover || app.focus === id || options.selected);
  frame(b, x, y, w, h, active);
  if (active) b.r(x+3,y+4,w-6,h-7,'294440');
  if (options.primary && !options.disabled) {
    b.r(x+3,y+4,2,h-7,gold);
    b.r(x+w-5,y+4,2,h-7,gold);
  }
  const color=options.disabled?'637879':active?cream:options.primary?gold:'d0dfcf';
  const baseline=y+Math.floor((h-7)/2);
  if(options.value) {
    text(b,fit(label,w-36-width(options.value)),x+12,baseline,color);
    text(b,options.value,x+w-12,baseline,gold,1);
  } else {
    text(b,fit(label,w-16),x+w/2,options.subtitle?y+4:baseline,color,.5);
    if(options.subtitle)text(b,fit(options.subtitle,w-16),x+w/2,y+13,cream,.5);
  }
  if (!options.disabled) app.hits.push({ id, x, y, w, h });
}

function pine(b, x, y, height, color) {
  b.r(x-2,y-height+8,4,height-8,color);
  for (let i=0;i<4;i++) {
    const top = y-height+i*height*.17, spread = height*(.16+i*.045);
    b.poly(color,x,top,x-spread,top+height*.4,x+spread,top+height*.4);
  }
}

function wisp(b, x, y, time, index) {
  x = Math.round(x+Math.sin(time*.7+index)*5);
  y = Math.round(y+Math.sin(time*1.6+index*2)*4);
  b.oval(x,y,6,6,'335254');
  b.oval(x,y,3,4,'558a78');
  b.r(x-1,y-3,3,6,'b9e8a4');
  b.r(x,y-2,1,3,'fff5bd');
  b.p(x+1,y-5,'b9e8a4');
}

function backdrop(b, ox, oy) {
  for (let y=0;y<b.h;y+=4) b.r(0,y,b.w,4,mix('10273a','768c79',Math.min(1,y/b.h)));
  b.oval(ox+218,oy+62,24,24,'a5bba0');
  b.oval(ox+218,oy+62,18,18,'d6d3ac');
  b.r(ox+194,oy+73,50,5,'80998b');
  for (let i=0;i<31;i++) {
    const x=(i*89+17)%b.w, y=(i*37+9)%Math.max(1,oy+108);
    b.p(x,y,i%3 ? '91b3ad' : 'd6d3ac');
  }
  b.poly('496d73',0,oy+181,ox+66,oy+114,ox+104,oy+136,ox+177,oy+90,ox+240,oy+160,ox+303,oy+118,ox+387,oy+168,ox+450,oy+101,b.w,oy+158,b.w,b.h,0,b.h);
  b.poly('2f535c',0,oy+197,ox+62,oy+165,ox+133,oy+188,ox+214,oy+144,ox+294,oy+197,ox+369,oy+151,b.w,oy+179,b.w,b.h,0,b.h);
  for (let i=0;i<22;i++) pine(b,i*(b.w/21),oy+215+(i%3)*5,29+(i*19%37),'284950');
  b.poly('1a353d',0,oy+240,ox+76,oy+213,ox+137,oy+225,ox+203,oy+211,ox+272,oy+236,b.w,oy+216,b.w,b.h,0,b.h);
  b.poly('253a39',ox+80,b.h,ox+151,oy+222,ox+174,oy+222,ox+226,b.h);
  for (let i=0;i<12;i++) {
    const y=oy+235+i*5, x=ox+149-i*3;
    b.r(x,y,9+i*2,1,'4c5c49');
  }
  pine(b,ox+24,oy+278,190,'112e34');
  pine(b,ox+491,oy+278,211,'112e34');
  for(let i=0;i<34;i++) {
    const x=(i*73+11)%b.w, y=oy+249+(i*17%39);
    b.line(x,y,x-2,y-6,'3b6351');
    if(i%3===0) { b.p(x-2,y-7,'b99059'); b.p(x-1,y-7,'e9c27d'); }
  }
  b.oval(ox+155,oy+229,26,4,'102a30');
}

function landscape(b, app) {
  const ox = Math.floor((b.w-512)/2), oy = Math.floor((b.h-288)/2);
  if(app.backdrop?.w===b.w && app.backdrop.h===b.h && app.backdrop.scale===app.scale && app.backdrop.fontHeight===app.fontHeight) {
    b.data.set(app.backdrop.pixels);
  } else {
    backdrop(b,ox,oy);
    // The title sits above the moving wisps. Every other panel covers it.
    // Equal layer sizes at different scales still sample the tagline differently.
    logo(b,ox,oy);
    app.backdrop={w:b.w,h:b.h,scale:app.scale,fontHeight:app.fontHeight,pixels:b.data.slice()};
  }
}

function animateTitle(b, ox, oy, time) {
  drawPortrait(titleFox,{ ...idleHero, species:'fox' },time,30);
  b.blit(titleFox,ox+158-30,oy+226-56);
  for (let i=0;i<5;i++) wisp(b,ox+95+i*28,oy+152+((i*23)%55),time,i);
}

function panel(b, title, x, y) {
  frame(b,x+28,y+20,456,248);
  b.r(x+34,y+26,444,23,'1d343c');
  text(b,title,x+44,y+33,cream);
  text(b,'FOXLIGHT',x+467,y+33,gold,1);
  b.r(x+44,y+49,424,1,'42605c');
}

function logo(b, x, y) {
  text(b,'FOXLIGHT',x+42,y+51,'1b3439',0,4,0);
  text(b,'FOXLIGHT',x+40,y+48,cream,0,4,2);
  b.r(x+42,y+83,108,2,gold);
  b.r(x+154,y+83,24,2,'88b5a2');
  text(b,'За огоньком — в новый мир',x+42,y+96,'e5dac0');
}

function title(b, app, x, y) {
  frame(b,x+291,y+113,185,132);
  const items = [];
  const primary=app.libraryUnavailable?'library':String(app.lastName ?? '').trim()?'continue':'create';
  if (primary==='continue') {
    items.push(['continue','Продолжить']);
    if(app.lastMark) {
      const mark='Слот '+app.lastMark;
      const half=Math.ceil(width(mark)/2);
      // A rare collision can require all 39 digits. Extend towards the left.
      const center=x+Math.min(383,468-half);
      frame(b,center-half-8,y+103,half*2+16,16);
      text(b,mark,center,y+108,gold,.5);
    }
  }
  items.push(['library','Мои миры']);
  if(!app.libraryUnavailable)items.push(['create','Новый мир']);
  items.push(['settings','Настройки']);
  items.forEach(([id,label],i)=>control(b,app,id,label,x+301,y+123+i*28,165,23,{
    primary:id===primary,subtitle:id==='continue'?app.lastName:''
  }));
  if(!app.error && !app.preferenceWarning)text(b,globalThis.foxNet?'F7 · подключиться     F6 в мире · стать хостом     F8 · выйти из сети':'Исследуй. Строй. Найди свой путь.',x+256,y+271,'b6c4ac',.5);
}

function library(b, app, x, y) {
  panel(b,'Мои миры',x,y);
  if(app.libraryUnavailable) {
    text(b,'Проверь доступ к папке сохранений',x+256,y+108,cream,.5);
    control(b,app,'retry','Повторить',x+178,y+139,156,22,{primary:true});
    control(b,app,'back','Назад',x+44,y+234,96);
    return;
  }
  const worlds = Array.isArray(app.worlds) ? app.worlds : [];
  const pages = Math.max(1,Math.ceil(worlds.length/4));
  const page = Math.max(0,Math.min(pages-1,Math.floor(app.page)||0));
  if (!worlds.length) {
    text(b,'Здесь начинается твоя история',x+256,y+111,cream,.5);
    text(b,'Создай мир и отправляйся за огоньками',x+256,y+132,muted,.5);
  }
  worlds.slice(page*4,page*4+4).forEach((world,i)=>{
    const u=x+44, v=y+60+i*35, id='open:'+(page*4+i);
    const hover = app.px>=u && app.px<u+424 && app.py>=v && app.py<v+30;
    frame(b,u,v,424,30,!world.disabled && (hover||app.focus===id));
    b.r(u+4,v+5,3,20,world.disabled?'637879':gold);
    const mark=world.mark?'Слот '+world.mark:'';
    text(b,fit(world.name,mark?370-width(mark):363),u+14,v+5,world.disabled?'81918c':cream);
    if(mark)text(b,mark,u+396,v+5,muted,1);
    text(b,fit(world.detail,389),u+14,v+17,muted);
    text(b,world.disabled?'×':'>',u+407,v+11,world.disabled?'81918c':gold);
    if(!world.disabled)app.hits.push({id,x:u,y:v,w:424,h:30});
  });
  control(b,app,'prev','<',x+44,y+205,28,18,{disabled:page===0});
  // Reserve the widest page number so the arrow stays put while paging.
  const widest = '9'.repeat(String(pages).length);
  const gap = Math.max(60,width(`${widest} / ${pages}`)+10);
  text(b,`${page+1} / ${pages}`,x+72+gap/2,y+211,muted,.5);
  control(b,app,'next','>',x+72+gap,y+205,28,18,{disabled:page>=pages-1});
  control(b,app,'back','Назад',x+44,y+234,96);
  control(b,app,'create','Новый мир',x+312,y+234,156,22,{primary:true});
}

function field(b, app, id, value, x, y, w, time) {
  frame(b,x,y,w,22,app.field===id);
  const shown=fit(value,w-20);
  const selected=app.field===id && app.replace && shown.length>0;
  if(selected)b.r(x+6,y+5,width(shown)+4,12,'315c67');
  text(b,shown,x+8,y+7,cream);
  if(app.field===id && !selected && Math.floor(time*2)%2===0) {
    const caret=x+9+width(shown);
    b.r(b.textX?.[caret]??caret,y+6,1,9,gold);
  }
  app.hits.push({id,x,y,w,h:22});
}

function setupPanel(b, app, x, y, time) {
  panel(b,'Новый мир',x,y);
  text(b,'Название мира',x+44,y+59,muted);
  field(b,app,'name',app.name,x+44,y+71,204,time);
  text(b,'Зерно мира',x+44,y+104,muted);
  field(b,app,'seed',app.seedText,x+44,y+116,139,time);
  control(b,app,'random','Случ.',x+189,y+116,59);
  text(b,'Размер мира',x+44,y+149,muted);
  [['small','Малый'],['medium','Средний'],['large','Большой']].forEach(([id,label],i)=>control(b,app,'size:'+id,label,x+44+i*69,y+161,66,21,{selected:app.worldSize===id}));
  const rules = app.rules ?? presets[1];
  control(b,app,'difficulty','Сложность',x+44,y+186,204,22,{value:worldDifficulty(rules)});
  text(b,'Выбери героя',x+270,y+59,muted);
  const selected = Math.max(0,Math.min(4,Number(app.selectedCharacter)||0));
  characters.forEach((hero,i)=>{
    const u=x+269+i*40, v=y+72, id='hero:'+i;
    const hover=app.px>=u && app.px<u+38 && app.py>=v && app.py<v+77;
    frame(b,u,v,38,77,i===selected||app.focus===id||hover);
    if(i===selected)b.r(u+3,v+3,32,71,'294440');
    text(b,hero.name,u+19,v+65,i===selected?gold:cream,.5);
    app.hits.push({id,x:u,y:v,w:38,h:77});
  });
  text(b,fit(characters[selected].title,196),x+369,y+158,characters[selected].accent,.5);
  text(b,'Героя после старта не сменить',x+369,y+171,muted,.5);
  control(b,app,'abilities','Способности героя',x+270,y+186,198,22);
  const [losses,exceptions]=deathPreview(rules);
  text(b,losses,x+256,y+212,rules.permanent?gold:cream,.5);
  text(b,exceptions,x+256,y+223,muted,.5);
  control(b,app,'back','Назад',x+44,y+234,96);
  const level={novice:'Новичок',standard:'Кратко',off:'Выкл.'}[app.guideMode] ?? 'Новичок';
  control(b,app,'training','Обучение · '+level,x+143,y+234,124,22);
  control(b,app,'launch','Начать приключение',x+270,y+234,198,22,{primary:true});
}

// The two animated menus share one unscaled panel. Keep animation, menu
// warnings and focus corners live, and cap the extra buffer at 2 MiB.
function drawAnimatedMenu(b,app,x,y,t) {
  const panel=app.backdrop?.panel;
  const setup=app.mode==='setup';
  const hover=hits=>hits.find(h=>app.px>=h.x && app.px<h.x+h.w &&
    app.py>=h.y && app.py<h.y+h.h)?.id;
  const content=setup
    ? [app.name,app.seedText,app.field,app.replace,app.field && Math.floor(t*2)%2,
       app.worldSize,app.rules,app.selectedCharacter,app.guideMode]
    : [app.libraryUnavailable,app.lastName,app.lastMark,!!(app.error || app.preferenceWarning)];
  const key=JSON.stringify([b.w,b.h,app.scale,app.fontHeight,app.mode,app.focus,content]);
  if(panel && panel.key===key && panel.hover===hover(panel.hits)) {
    b.data.set(panel.pixels);
    app.hits=panel.hits.slice();
  } else {
    landscape(b,app);
    if(setup)setupPanel(b,app,x,y,t);
    else title(b,app,x,y);
    if(b.data.byteLength<=2*1024*1024) {
      const pixels=app.backdrop.panel?.pixels ?? new Uint32Array(b.data.length);
      pixels.set(b.data);
      app.backdrop.panel={key,hover:hover(app.hits),hits:app.hits.slice(),pixels};
    }
  }
  if(!setup)return animateTitle(b,x,y,t);
  characters.forEach((hero,i)=>{
    drawPortrait(portrait,{...idleHero,species:hero.id},t);
    b.blit(portrait,x+270+i*40,y+73);
  });
}

function settings(b, app, x, y) {
  panel(b,app.hasDiagnostics?'Настройки · для всех миров':'Настройки',x,y);
  const items = [
    ['scale','Масштаб интерфейса · колесо 5%',(app.scale ?? 100)+'%'],
    ['weather','Погодные эффекты',app.weather?'Включены':'Выключены'],
    ['mute','Звук',app.mute?'Выключен':'Включён'],
    ['combat','Параметры боя','>'],
    ['fullscreen','Полный экран','Ctrl + Cmd + F'],
  ];
  items.forEach(([id,label,value],i)=>control(b,app,id,label,x+102,y+61+i*31,308,24,{value}));
  text(b,'Магический туман действует даже без погодных эффектов',x+256,y+218,muted,.5);
  if(app.hasDiagnostics)control(b,app,'privacy','Конфиденциальность',x+264,y+234,204,22,{value:'>'});
  control(b,app,'back','Назад',x+44,y+234,96);
  control(b,app,'font','Шрифт · '+({7:'Обычный',8:'Средний',9:'Крупный'})[app.fontHeight??7],x+144,y+234,116,22);
  if(!app.hasDiagnostics)text(b,'Настройки общие для всех миров',x+460,y+242,muted,1);
}

const purposes = {
  statistics: {
    name:'Игровая статистика', reason:'Оценка сложности боёв', term:'До 90 дней',
    goal:'Чтобы оценить сложность боёв и темп прохождения.',
    fields:[
      'Версия игры, семейство ОС, режим, час и длительность сеанса.',
      'Число входов в биомы и побед над боссами.',
      'В гостях не учитываем входы в биомы и победы над боссами.',
      'Без имён, сохранений и зерна мира.',
    ],
  },
  crashes: {
    name:'Отчёты о сбоях', reason:'Исправление ошибок', term:'До 30 дней',
    goal:'Чтобы воспроизводить сбои и проверять исправления.',
    fields:[
      'Версии игры и ОС, время сбоя, режим, код и тип ошибки.',
      'Этап работы и имена функций без путей и текста ошибки.',
      'Если игра закрылась внезапно, при следующем запуске запишем',
      'признак прерывания и время последней отметки работы.',
    ],
  },
};

function privacy(b, app, x, y) {
  const status=app.privacy;
  panel(b,'Конфиденциальность',x,y);
  text(b,status.online?'Получатель данных · команда Foxlight':'Только на этом устройстве · без отправки',x+44,y+61,gold);
  text(b,'Выбирай каждый пункт отдельно. Отказ не ограничивает игру.',x+44,y+76,cream);
  Object.entries(purposes).forEach(([id,info],i)=>{
    const top=y+93+i*53;
    const value=status[id]?'Включено  ·  Отключить':'Выключено  ·  Подробнее >';
    control(b,app,id,info.name,x+44,top,424,26,{value});
    text(b,info.reason+'  ·  '+info.term,x+56,top+33,muted);
    text(b,'На устройстве · '+status[id+'Count'],x+456,top+33,muted,1);
  });
  text(b,'При отключении игра удалит записи этого вида с устройства.',x+44,y+201,cream);
  if(status.online)text(b,'Игра также запросит удаление отправленных записей с сервера.',x+44,y+216,muted);
  control(b,app,'back','Назад',x+44,y+234,96);
  if(status.warning)text(b,fit(status.warning,310),x+468,y+242,'ffd09b',1);
}

function consent(b, app, x, y) {
  const info=purposes[app.purpose], online=app.privacy.online;
  panel(b,info.name,x,y);
  text(b,info.goal,x+44,y+61,cream);
  b.r(x+44,y+77,424,82,'1d343c');
  text(b,'Что собирает игра',x+56,y+86,gold);
  text(b,info.term,x+456,y+86,gold,1);
  info.fields.forEach((line,i)=>text(b,line,x+56,y+102+i*13,i>=2?muted:cream));
  text(b,online?'Команда Foxlight получит данные. Сервер увидит IP-адрес.':
    'Данные останутся на этом устройстве. Отправки нет.',x+44,y+169,gold);
  if(online)text(b,'У каждой записи своя случайная квитанция для удаления и защиты от повтора.',x+44,y+182,cream);
  text(b,'Отказ не ограничивает игру. Согласие можно отозвать в этом меню.',x+44,y+199,cream);
  text(b,online?'При отзыве игра удалит местные записи и запросит удаление с сервера.':
    'При отключении игра удалит эти записи с устройства.',x+44,y+212,muted);
  control(b,app,'back','Отказаться',x+44,y+232,205,24);
  control(b,app,'allow',online?'Разрешить сбор и отправку':'Разрешить сбор',x+263,y+232,205,24);
}

// Coordinates are screen pixels, matching the native pointer and keyboard hit map.
export function drawTitle(b, app, time = 0, layoutOnly = false) {
  const t = Number.isFinite(time) ? time : 0;
  app.hits = [];
  const x = Math.floor((b.w-512)/2), y = Math.floor((b.h-288)/2);
  if(['library','settings','privacy','privacy-confirm'].includes(app.mode)) {
    if(!layoutOnly)landscape(b,app);
    if(app.mode==='library') library(b,app,x,y);
    else if(app.mode==='privacy') privacy(b,app,x,y);
    else if(app.mode==='privacy-confirm') consent(b,app,x,y);
    else settings(b,app,x,y);
  } else if(layoutOnly) {
    // Use the same controls without rendering scenery or warming a panel
    // cache for a temporary, unscaled keyboard layout.
    if(app.mode==='setup')setupPanel(b,app,x,y,t);
    else title(b,app,x,y);
  } else drawAnimatedMenu(b,app,x,y,t);
  if(!layoutOnly)drawMenuWarning(b,app);
}

export function drawMenuWarning(b,app) {
  const error=app.saveConflict?'Файл мира изменён · запись остановлена':app.error || app.preferenceWarning;
  if(error) {
    const x=Math.floor((b.w-512)/2),y=Math.floor((b.h-288)/2);
    b.r(x+32,y+272,448,14,'30282d');
    text(b,fit(error,430),x+256,y+275,'ffd09b',.5);
  }
}

// Mark the keyboard target in screen pixels, even on an already selected option.
export function drawMenuFocus(b,app) {
  if(!app.focus)return;
  const hit=app.hits.find(item=>item.id===app.focus);
  if(!hit)return;
  const {x,y,w,h}=hit;
  for(const left of [x,x+w-6])for(const top of [y,y+h-5]) {
    b.r(left,top===y?top:top+3,6,2,cream);
    b.r(left===x?left:left+4,top,2,5,cream);
  }
}
