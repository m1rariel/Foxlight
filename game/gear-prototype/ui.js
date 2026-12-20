// Временный прототип /?variant=A1|A1a|A1b|A1c. Как оформить руки под созвездием?
import {createGame} from '../world.js';
import {renderer} from '../render.js';
import {surface,mix} from '../art.js';
import {drawHero} from '../hero.js';
import {packItem} from '../item-art.js';
import {gearSlots,gearItems} from '../gear.js';
import {characters,characterFor} from '../characters.js';
import {editPack} from '../pack-controls.js';
import {addStock,itemName,itemSection,toolFor} from '../inventory.js';
import {maxVitals} from '../vitals.js';

const $=s=>document.querySelector(s);
const names={A:'Зал героя',A1:'Созвездие',A2:'Лесной двор',A3:'Оружейная',B:'Арсенал',C:'Полевой журнал',
  A1a:'Медальоны',A1b:'Стойка',A1c:'Примерка'};
let variant=new URLSearchParams(location.search).get('variant');
if(!Object.hasOwn(names,variant)) variant='A1a';
const constellation=()=>variant.startsWith('A1');
const params=new URLSearchParams(location.search);
const original=['B','C'].includes(variant)||params.has('original');
const halls=!original&&(!constellation()||params.has('halls'));
const hands=['mainHand','offHand'];
const labels=Object.fromEntries(gearSlots.map(s=>[s.id,s.label]));
let g,app,focusHand,previewItem;
const icons=new Map();
const world=renderer();
function raster(screen,canvas=document.createElement('canvas')){
  canvas.width=screen.w;canvas.height=screen.h;
  canvas.getContext('2d').putImageData(new ImageData(screen.bytes,screen.w,screen.h),0,0);
  return canvas;
}
function icon(item){
  if(!icons.has(item)) icons.set(item,raster(surface(20,20,b=>packItem(b,10,10,item))).toDataURL());
  return '<img alt="" src="'+icons.get(item)+'">';
}
function portrait(){
  const equipped=Object.values(g.gear);
  const tool=equipped.find(id=>toolFor(id)===g.h.tool)??equipped[0];
  const b=surface(84,58,b=>drawHero(b,{...g.h,grounded:true,tool:tool?toolFor(tool):5},39,53,0));
  return '<img class="hero" alt="'+characterFor(g.h.species).name+'" src="'+raster(b).toDataURL()+'">';
}
function vista(){
  const b=surface(170,108);
  for(let y=0;y<108;y++) b.r(0,y,170,1,mix('30223f','ed9363',Math.min(1,y/94)));
  for(let i=0;i<60;i++) b.p((i*37+7)%170,(i*i*11+i)%77,'f6cf8c');
  for(const [x,y] of [[48,17],[117,26],[88,9],[24,42],[135,10]]) b.star(x,y,2,'ffedc5');
  for(const [r,color] of [[34,'bc5c51'],[30,'e57b58'],[27,'ffb95c'],[24,'ffe090']]) b.oval(85,57,r,r,color);
  for(const [x,y,w] of [[19,48,31],[109,61,38],[42,55,26],[96,44,40]]) b.r(x,y,w,1,'ffbe83');
  for(let j=0;j<3;j++)for(let x=0;x<170;x+=2){
    const y=76+j*10+Math.floor(Math.sin(x*.06+j*4)*6+Math.sin(x*.17)*3-Math.abs(x-85)*.21);
    b.r(x,y,2,108-y,['944755','63354b','41293e'][j]);
  }
  for(const [x,y,h] of [[5,20,78],[24,43,59],[35,62,33],[159,24,76],[140,52,48],[129,65,33]]){
    b.r(x-1,y,3,h,'251d33');
    for(let i=0;i<h;i+=2){
      const w=Math.floor(i*.155+(i%13)*.45);
      b.r(x-w,y+i,2*w+1,2,'251d33');
    }
  }
  b.r(0,95,170,13,'251d33');
  for(let i=0;i<4;i++){b.r(52-5*i,88+3*i,66+10*i,3,'291e32');b.r(52-5*i,88+3*i,66+10*i,1,i?'704050':'f1a964')}
  return raster(b).toDataURL();
}
const sky=vista();
// Backdrops for the character only. Equipment and inventory use the live game sprites.
const stars=raster(surface(166,166,b=>{
  for(let y=0;y<166;y++) b.r(0,y,166,1,mix('12132b','54406c',y/166));
  for(let i=0;i<130;i++) b.p((i*71)%166,(i*i*11+23*i)%163,i%3?'887ba4':'fff0ae');
  for(const [x,y] of [[17,15],[145,24],[37,126],[124,103],[95,36],[58,55],[33,71],[151,141]]) b.star(x,y,2,'ffedc5');
  b.glow(83,74,55,'b081fc',.37);
  b.oval(83,74,33,33,'8163a8');
  b.oval(83,74,30,30,'dcc4eb');
  b.oval(83,74,27,27,'fff0bf');
  for(let x=0;x<166;x+=2){
    const y=95+Math.floor(Math.sin(x*.17)*5+Math.cos(x*.08)*10);
    b.r(x,y,2,166-y,'504270');
    b.r(x,110+Math.floor(Math.cos(x*.15)*9),2,66,'292440');
  }
  for(let i=0;i<4;i++){b.r(54-4*i,111+i*3,58+i*8,3,'211a36');b.r(54-4*i,111+i*3,58+i*8,1,i?'836688':'ffdd84')}
})).toDataURL();
const woods=raster(surface(100,160,b=>{
  for(let y=0;y<160;y++) b.r(0,y,100,1,mix('12535b','ffcd74',y/156));
  b.glow(50,74,49,'fff198',.6);
  for(const [x,y,r] of [[9,62,20],[96,74,26],[31,93,15],[70,92,17]]) b.oval(x,y,r,r,'659564');
  for(let i=0;i<10;i++){
    const x=(i*37)%99;
    b.r(x,0,2,132,'477668');
    b.line(x,76,x+12,57,'477668',2);
  }
  for(const side of [0,1]){
    const at=x=>side?99-x:x;
    for(let i=0;i<14;i++){
      const x=at(i*4);
      b.oval(x,12+Math.floor(10*Math.cos(i*.5)),15,20,'244d45');
      b.oval(x,9+Math.floor(9*Math.cos(i*.5)),11,16,'143c38');
    }
    b.r(at(6)-6,0,13,160,'202c30');
    b.line(at(6),65,at(34),24,'202c30',6);
    b.line(at(13),60,at(13),127,'89543b',2);
    b.r(at(25),38,1,16,'41313b');
    b.glow(at(25),56,12,'ffc248',.6);
    b.r(at(25)-3,52,7,10,'743d27');
    b.r(at(25)-2,53,5,7,'ffc355');
    b.r(at(25)-1,54,3,5,'fffac2');
  }
  b.r(0,123,100,37,'203337');
  b.r(0,122,100,2,'eebb77');
  for(let i=0;i<90;i++) b.r((i*29)%99,125+(i*i)%35,3,1,'385049');
  for(let i=0;i<36;i++) b.p(i*31%100,32+i*i%87,'fffaba');
})).toDataURL();
const outlines={
 head:'M3 16V9L6 5H8V3H12V5H14L17 9V16H13V11H7V16ZM10 3V10',
 body:'M6 3H8V6H12V3H14L18 7L15 10L13 8V17H7V8L5 10L2 7ZM7 13H13',
 gloves:'M6 17L3 10V7H5L7 10V3H9V7H10V2H12V7H13V4H15V9H16V6H17V12L14 17ZM7 14H14',
 legs:'M5 3H15L16 17H11L10 9L9 17H4ZM5 6H15',
 feet:'M5 3H12V10L17 13V17H4ZM4 14H17M5 6H12',
 cloak:'M7 6L9 3H11L13 6L17 16L13 15L10 18L7 15L3 16ZM7 6H13L10 9Z',
 mainHand:'M4 16L15 5M6 11L10 15M8 9L14 3H17V6L11 12',
 offHand:'M3 4L10 2L17 4V10L15 14L10 18L5 14L3 10ZM10 3V17',
 ring:'M7 7L5 4L7 2H13L15 4L13 7ZM7 7C0 10 5 18 10 18S20 10 13 7',
 amulet:'M3 3L6 9L10 10L14 9L17 3M10 10L14 14L10 18L6 14Z',
 accessory:'M10 2L13 7L18 10L13 13L10 18L7 13L2 10L7 7ZM10 8V12M8 10H12',
 pet:'M6 16C3 13 8 9 10 9S17 13 14 16L10 15ZM3 7V10M7 4V7M13 4V7M17 7V10',
 backpack:'M7 5V2H13V5M4 6L6 5H14L16 6V17H4ZM4 10H16M9 10V12H11V10'
};
function glyph(id){
  return '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="'+outlines[id.replace(/\d/,'')]+'"/></svg>';
}
function wear(id,mode='tile'){
  const item=g.gear[id], gear=gearItems[item], compatible=gearItems[app.packSelection?.item]?.slots.includes(id);
  const status=gear?gear.name+' · '+gear.effect:'Пусто';
  const label=labels[id]+' · '+status;
  const tag=mode==='tile'?'':'<span><small>'+labels[id]+'</small><b>'+(gear?.name??'Пусто')+'</b>'+
    (gear?'<em>'+gear.effect+'</em>':'')+'</span>';
  return '<button class="wear '+mode+(compatible?' valid':'')+(gear?' filled':'')+'" data-id="wear:'+id+'" data-tip="'+label+
    '" aria-label="'+label+'">'+(item?icon(item):glyph(id))+tag+'</button>';
}
function vitals(){
  return '<div class="vitals">'+[['hp','Здоровье'],['mana','Мана'],['stamina','Выносливость']].map(([key,title])=>
    '<div class="'+key+'">'+title+' <b>'+Math.ceil(g.h[key])+'/'+maxVitals[key]+'</b><i style="--pct:'+100*g.h[key]/maxVitals[key]+'%"></i></div>').join('')+'</div>';
}
function title(){
  const c=characterFor(g.h.species);
  return '<div class="title"><h2>'+c.name+'</h2><small>'+c.title+'</small></div>';
}
const tiles=ids=>ids.map(id=>wear(id)).join('');
export function VariantA(){
  return '<div class="rpg">'+title()+'<div class="stage" style="background-image:url('+sky+')">'+
    '<div>'+tiles(['head','body','gloves','legs'])+'</div>'+portrait()+'<div>'+tiles(['amulet','cloak','feet','backpack'])+'</div></div>'+
    '<div class="trinkets">'+tiles(['ring1','ring2','accessory1','accessory2','accessory3','pet'])+'</div>'+
    '<div class="hands">'+hands.map(id=>wear(id,'hand')).join('')+'</div>'+vitals()+'</div>';
}
const armor=['head','body','gloves','legs','feet','cloak','backpack'];
const jewels=['amulet','ring1','ring2','accessory1','accessory2','accessory3','pet'];
function starHall(panel){
  const ring=[...armor,...jewels].map((id,i)=>{
    const a=2*Math.PI*i/14;
    return '<div class="orbit" style="left:'+(50+42*Math.sin(a))+'%;top:'+(50-42*Math.cos(a))+'%">'+wear(id)+'</div>';
  }).join('');
  return '<div class="rpg constellation">'+title()+
    '<div class="disc" style="background-image:url('+stars+')">'+portrait()+ring+'</div>'+
    panel+vitals()+'</div>';
}
export function VariantA1(){
  return starHall('<div class="hands">'+hands.map(id=>wear(id,'hand')).join('')+'</div>');
}
export function VariantA1a(){
  return starHall('<div class="hands medallions">'+wear('mainHand','hand')+
    '<span aria-hidden="true">✦</span>'+wear('offHand','hand')+'</div>');
}
export function VariantA1b(){
  const rows=hands.map(hand=>{
    const choices=Object.entries(gearItems).map(([id,item])=>{
      const selected=g.gear[hand]===id;
      const move=!selected&&Object.values(g.gear).includes(id);
      const hint=(selected?'Снять':move?'Перенести':'Взять')+' · '+item.name+' · '+item.effect;
      return '<button data-equip="'+id+'" data-hand="'+hand+'" aria-pressed="'+selected+
        '" data-tip="'+hint+'" aria-label="'+labels[hand]+' · '+hint+'">'+icon(id)+'</button>';
    }).join('');
    return '<div>'+wear(hand,'hand')+'<div class="choices">'+choices+'</div></div>';
  }).join('');
  return starHall('<div class="weaponRows">'+rows+'</div>');
}
function candidate(){
  return gearItems[app.packSelection?.item]?app.packSelection.item:previewItem;
}
export function VariantA1c(){
  const item=candidate();
  const selector='<div class="tryTool"><button data-step="-1" aria-label="Предыдущий инструмент">‹</button>'+
    '<div data-tip="'+gearItems[item].effect+'">'+icon(item)+'<b>'+itemName(item)+'</b></div>'+
    '<button data-step="1" aria-label="Следующий инструмент">›</button></div>';
  const targets=hands.map(hand=>{
    const current=g.gear[hand];
    const next=current===item?'Снять':current?'Заменить':'Взять';
    const name=labels[hand]+' · '+(current?itemName(current):'Пусто');
    const action=current===item?'Снять · '+itemName(item):'Взять · '+itemName(item)+' · '+gearItems[item].effect;
    return '<button class="wear hand'+(current?' filled':'')+(gearItems[app.packSelection?.item]?' valid':'')+
      '" data-id="wear:'+hand+'" data-tip="'+action+'" aria-label="'+name+' · '+action+'">'+
      '<span><small>'+labels[hand]+'</small><b>'+(current?itemName(current):'Пусто')+'</b><em>'+next+'</em></span></button>';
  });
  return starHall('<div class="hands tryOn">'+targets[0]+selector+targets[1]+'</div>');
}
function nextTool(hand){
  const other=hands.find(h=>h!==hand);
  const available=Object.keys(gearItems).filter(item=>item!==g.gear[other]&&g.pack.cells.some(c=>c?.item===item));
  return available[(available.indexOf(g.gear[hand])+1)%available.length];
}
export function VariantA2(){
  const bank=ids=>'<div class="bank">'+ids.map(id=>wear(id,'named')).join('')+'</div>';
  return '<div class="rpg grove">'+title()+vitals()+
    '<div class="court">'+bank(armor)+'<div class="trees" style="background-image:url('+woods+')">'+portrait()+'</div>'+bank(jewels)+'</div>'+
    '<div class="hands">'+hands.map(id=>'<div class="grip">'+wear(id,'hand')+
      '<button class="swap" data-swap="'+id+'">Сменить → '+itemName(nextTool(id))+'</button></div>').join('')+'</div></div>';
}
export function VariantA3(){
  const loadout=hands.map(hand=>'<div class="loadout">'+wear(hand,'hand')+'<div class="tools">'+
    Object.entries(gearItems).map(([id,item])=>'<button data-hand="'+hand+'" data-equip="'+id+
      '" aria-pressed="'+(g.gear[hand]===id)+'" aria-label="'+labels[hand]+' · '+item.name+
      '" data-tip="'+item.name+' · '+item.effect+'">'+icon(id)+'</button>').join('')+'</div></div>').join('');
  return '<div class="rpg forge"><div class="balcony" style="background-image:url('+sky+')">'+title()+portrait()+'</div>'+
    '<div class="hands">'+loadout+'</div><div class="shelf">'+tiles(armor)+'</div><div class="shelf">'+tiles(jewels)+'</div>'+vitals()+'</div>';
}
export function VariantB(){
  const buttons=hands.map(id=>'<div class="tool">'+wear(id,'hand')+'<button class="choose" aria-pressed="'+(focusHand===id)+'" data-hand="'+id+'">Подобрать</button></div>').join('');
  return '<div class="armory"><div class="profile">'+portrait()+title()+'</div>'+vitals()+buttons+
    '<div class="rack"><small>Выбрать · '+labels[focusHand]+'</small><div>'+Object.entries(gearItems).map(([id,item])=>
    '<button data-equip="'+id+'" aria-pressed="'+(g.gear[focusHand]===id)+'">'+icon(id)+item.name+'</button>').join('')+'</div></div>'+
    '<div class="reserve">'+tiles(gearSlots.map(s=>s.id).filter(id=>!hands.includes(id)))+'</div></div>';
}
export function VariantC(){
  const column=(heading,ids)=>'<div class="column"><h3>'+heading+'</h3>'+ids.map(id=>wear(id,'entry')).join('')+'</div>';
  return '<div class="journal"><div class="profile">'+portrait()+title()+'</div><div class="columns">'+
    column('Снаряжение',[...hands,'head','body','gloves','legs','feet','cloak'])+
    column('Принадлежности',['amulet','ring1','ring2','accessory1','accessory2','accessory3','pet','backpack'])+'</div>'+vitals()+'</div>';
}

function pack(){
  const {cells,quick}=g.pack, held=app.packSelection;
  const tabs=[['all','Все'],['equipment','Экипировка'],['materials','Материалы']].map(([key,label])=>
    '<button data-id="filter:'+key+'" aria-pressed="'+(app.packFilter===key)+'">'+label+'</button>').join('');
  const grid=cells.map((cell,i)=>{
    const hidden=cell && app.packFilter!=='all' && itemSection(cell.item)!==app.packFilter;
    const name=cell&&!hidden?itemName(cell.item):'Пустая ячейка';
    const worn=cell&&hands.find(h=>g.gear[h]===cell.item);
    return '<button class="cell" data-id="cell:'+i+'" aria-pressed="'+(held?.slot===i)+'" aria-label="'+name+
      '" '+(hidden?'disabled':'')+(cell&&!hidden?' data-tip="'+name+(worn?' · '+labels[worn]:'')+'"':'')+'>'+
      (cell&&!hidden?icon(cell.item)+(cell.count>1?'<b>'+cell.count+'</b>':'')+(cell.favorite?'<u>★</u>':'')+(worn?'<i>✓</i>':''):'')+'</button>';
  }).join('');
  const belt=quick.map((ref,i)=>{
    const cell=ref&&cells[ref.slot];
    return '<button data-id="slot'+i+'" data-tip="'+(cell?itemName(cell.item):'Свободно')+'" aria-label="Быстрый доступ '+((i+1)%10)+'">'+
      (cell?icon(cell.item):'')+'<b>'+((i+1)%10)+'</b></button>';
  }).join('');
  const tips={
    A1:'Перетащи инструмент из рюкзака на руку. Чтобы снять предмет, нажми на занятую руку.',
    A1a:'Перетащи предмет на медальон. Нажми на него, чтобы освободить руку.',
    A1b:'Выбери инструмент в строке руки. Повторное нажатие снимает его.',
    A1c:'Листай инструменты в центре и нажми на нужную руку. Кнопка «Снять» освобождает её.',
    A2:'Кнопка под каждой рукой меняет инструмент, сохраняя предмет в другой руке.',
    A3:'Выбери инструмент под нужной рукой. Если он занят, он сменит руку.'
  };
  const tip=held?gearItems[held.item]?gearItems[held.item].effect+'. Нажми на подсвеченную руку.':'Этот предмет нельзя надеть. Выбери другую ячейку.':
    tips[variant]??'Выбери инструмент, затем руку. Нажми на занятую руку, чтобы снять предмет.';
  const active=Object.values(g.gear).find(id=>toolFor(id)===g.h.tool);
  const preview=cells.length===30&&active?'<div class="active">'+icon(active)+'<div><small>Сейчас в руке</small><h2>'+itemName(active)+'</h2><small>'+gearItems[active].effect+'</small></div></div>':'';
  return '<header><h1>Рюкзак</h1><span>'+cells.filter(Boolean).length+' / '+cells.length+'</span><button data-id="sort">Сортировать</button>'+
    (cells.length===30?'<button data-id="expand">+30 мест</button>':'')+'</header><div class="tabs">'+tabs+'</div><div class="grid">'+grid+'</div>'+
    preview+'<div class="hint" role="status">'+(held?icon(held.item):glyph('backpack'))+'<div><b>'+(app.packHint||(held?itemName(held.item):'Управление экипировкой'))+
    '</b><small>'+tip+'</small></div></div><div class="belt"><h3>Быстрый доступ</h3><div class="grid">'+belt+'</div></div>';
}
function render(){
  const prev=document.activeElement?.dataset.id;
  $('#tip').hidden=true;
  document.body.className=constellation()?'A1 '+variant:variant;
  $('#pack').innerHTML=pack();
  $('#gear').innerHTML=({A:VariantA,A1:VariantA1,A1a:VariantA1a,A1b:VariantA1b,A1c:VariantA1c,A2:VariantA2,A3:VariantA3,B:VariantB,C:VariantC})[variant]();
  if(constellation()) for(const cell of document.querySelectorAll('.cell:not(:disabled)')){
    if(gearItems[g.pack.cells[Number(cell.dataset.id.slice(5))]?.item]) cell.draggable=true;
  }
  $('nav strong').textContent=variant+' · '+names[variant];
  if(prev) document.querySelector('[data-id="'+prev+'"]')?.focus({preventScroll:true});
}
function reset(){
  g=createGame(undefined,$('select').value);
  app={packFilter:'all'};
  focusHand='mainHand';
  previewItem='axe';
  for(const [item,count] of Object.entries({wood:24,stone:16,iron:3,plank:8,berry:6,glass:2,fiber:5,coal:7,crystal:1,ironOre:4,sand:8,crop:3,nail:12,cloth:2})) addStock(g,item,count);
  for(const [i,id] of hands.entries()){
    editPack(g,app,'cell:'+(i+1));
    editPack(g,app,'wear:'+id);
  }
  app.packHint='';
  raster(world(g,{mode:'play',hits:[],px:-1,py:-1}),$('#world'));
  render();
}
function interact(e){
  const button=e.target.closest('button');
  if(!button) return;
  e.preventDefault();
  let {id,hand,swap,step}=button.dataset;
  let {equip}=button.dataset;
  if(e.type==='contextmenu'&&!/^(wear:|cell:|slot)/.test(id))return;
  if(step){
    const tools=Object.keys(gearItems).filter(item=>g.pack.cells.some(c=>c?.item===item));
    previewItem=tools[(tools.indexOf(candidate())+Number(step)+tools.length)%tools.length];
    app.packSelection=null;
    app.packHint=itemName(previewItem)+' · '+gearItems[previewItem].effect;
  }
  if(variant==='A1c'&&button.matches('.hand')&&e.type==='click'&&(!app.packSelection||gearItems[app.packSelection.item])){
    hand=id.slice(5);
    equip=previewItem=candidate();
    id=null;
  }
  if(equip&&g.gear[hand]===equip&&['A1b','A1c'].includes(variant)){
    app.packSelection=null;
    id='wear:'+hand;
    equip=null;
  }
  if(hand) {focusHand=hand;app.packHint='Выбор · '+labels[hand]}
  if(swap){
    focusHand=swap;
    equip=nextTool(swap);
  }
  if(equip){
    const slot=g.pack.cells.findIndex(c=>c?.item===equip);
    app.packSelection=null;
    app.packFilter='all';
    if(slot>=0){
      editPack(g,app,'cell:'+slot);
      editPack(g,app,'wear:'+focusHand);
      app.packSelection=null;
    }
  }
  if(id){
    if(id.startsWith('filter:')) app.packSelection=null;
    editPack(g,app,id,e.type==='contextmenu',e);
    if(id.startsWith('wear:')&&hands.includes(id.slice(5))) focusHand=id.slice(5);
  }
  render();
}
$('main').onclick=$('main').oncontextmenu=interact;
$('#pack').ondragstart=e=>{
  const cell=e.target.closest('.cell[draggable=true]');
  if(!cell){e.preventDefault();return}
  e.dataTransfer.setData('application/x-foxlight-slot',cell.dataset.id);
  e.dataTransfer.effectAllowed='move';
  $('#gear').classList.add('dragging');
};
$('#pack').ondragend=()=>$('#gear').classList.remove('dragging');
$('#gear').ondragover=e=>{
  if(constellation()&&e.target.closest('.hand')&&e.dataTransfer.types.includes('application/x-foxlight-slot')) e.preventDefault();
};
$('#gear').ondrop=e=>{
  e.preventDefault();
  const hand=e.target.closest('.hand'), from=e.dataTransfer.getData('application/x-foxlight-slot');
  if(!constellation()||!hand||!/^cell:\d+$/.test(from))return;
  app.packSelection=null;
  editPack(g,app,from);
  if(app.packSelection)editPack(g,app,hand.dataset.id);
  app.packSelection=null;
  $('#gear').classList.remove('dragging');
  render();
};
function tooltip(e){
  const el=e.target.closest('[data-tip]'), box=$('#tip');
  box.hidden=!el;
  if(!el)return;
  box.textContent=el.dataset.tip;
  const r=el.getBoundingClientRect();
  box.style.left=Math.max(6,Math.min(innerWidth-box.offsetWidth-6,r.x+(r.width-box.offsetWidth)/2))+'px';
  box.style.top=(r.y-box.offsetHeight-6)+'px';
}
$('main').onmouseover=$('main').onfocusin=tooltip;
$('main').onmouseleave=()=>$('#tip').hidden=true;
function cycle(step){
  const keys=original?['A','B','C']:halls?['A','A1','A2','A3']:['A1','A1a','A1b','A1c'];
  variant=keys[(keys.indexOf(variant)+step+keys.length)%keys.length];
  const url=new URL(location.href);
  url.searchParams.set('variant',variant);
  if(original)url.searchParams.set('original','1');
  if(halls)url.searchParams.set('halls','1');
  history.replaceState(null,'',url);
  render();
}
$('#prev').onclick=()=>cycle(-1);
$('#next').onclick=()=>cycle(1);
$('#reset').onclick=reset;
$('select').innerHTML=characters.map(c=>'<option value="'+c.id+'">'+c.name+'</option>').join('');
$('select').onchange=()=>{
  g.h.species=$('select').value;
  $('select').blur();
  raster(world(g,{mode:'play',hits:[],px:-1,py:-1}),$('#world'));
  render();
};
document.onkeydown=e=>{
  if(e.target.closest('input,textarea,select,[contenteditable]')||e.metaKey||e.altKey||e.ctrlKey) return;
  if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();cycle(e.key==='ArrowLeft'?-1:1)}
  if(e.key==='Escape'){app.packSelection=null;app.packHint='';render()}
};
reset();
