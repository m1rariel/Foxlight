// Временный прототип /?variant=A13 объединяет оформление A1 и переходы A3.
import {RECIPES,fixtureInfo,makeFixture,STATIONS} from '../craft.js';
import {recipeHint,restoreRecipes} from '../recipe-discovery.js';
import {createBackpack} from '../backpack.js';
import {insert,withdraw} from '../stock.js';
import {itemName} from '../inventory.js';
import {craftIcon} from '../discovery-art.js';
import {stationNames} from '../workshop.js';

const $=s=>document.querySelector(s), section=$('section'), search=$('input'), station=$('header select');
const layouts={A:'Книга рецептов',A1:'Атлас',A2:'Запасы',A3:'Цепочки',B:'Витрина',C:'Ведомость',C1:'По станциям',C2:'Быстрый крафт',C3:'По материалам'};
layouts.A13='Атлас цепочек';
let variant=new URLSearchParams(location.search).get('variant');
if(!Object.hasOwn(layouts,variant)) variant='A13';
const original=variant==='B'||new URLSearchParams(location.search).has('original');
const trail=[];
let material='',order='ready';
let g, selected, readyOnly, message;
station.innerHTML=['Все станции','Вручную',...STATIONS].map(s=>'<option>'+s+'</option>').join('');
function reset(){
  trail.length=0;
  material='';order='ready';
  const scene=$('#scene').selectedIndex;
  g={pack:createBackpack(),h:{x:0,y:0},workbenches:scene===1?[]:[{x:0,y:0}],stations:[],chests:[]};
  for(const [item,n] of Object.entries({wood:scene===2?8:5,stone:12,plank:4,iron:variant==='A13'?5:2,fiber:6,ironOre:3,sand:2,crop:2})) insert(g.pack,item,n);
  if(scene!==1) g.chests.push({id:1,x:0,y:0,slots:[{item:'wood',count:9},{item:'stone',count:3}]});
  if(scene===2) for(const [i,c] of g.pack.cells.entries()) if(!c) g.pack.cells[i]={item:'dirt',count:999};
  restoreRecipes(g,{knownRecipes:['R157','R150','R153','R129']});
  selected=variant==='A13'?'fence':'chest'; readyOnly=false; message=''; search.value=''; station.selectedIndex=0;
  render(true);
}
const custom={
  chest:['..##########..','.#yyyyyyyyyy#.','#yhhhhhhhhhhy#','#ywwwwwwwwwwy#','#ydddd##ddddy#','######yy######','#ywwwwyywwwwy#','#yhwww##wwwhy#','#ywwwwwwwwwwy#','#yddddddddddy#','##############'],
  workbench:['.........###..','........#yy#..','..####..#ww#..','.#hhhh###dd#..','##############','#hhhhhhhhhhhh#','#wwwwwwwwwwww#','##############','.#hw#....#hw#.','.#ww######ww#.','.#wwwwwwwwww#.','.#wd######wd#.','.#wd#....#wd#.','.####....####.']
};
const icons={};
function icon(item){
  if(!item) return '<span class="mystery" aria-hidden="true">?</span>';
  if(!icons[item]){
    const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d');
    canvas.width=canvas.height=16;
    function stamp(x,y,map,p){
      map.forEach((row,j)=>[...row].forEach((ch,i)=>{
        if(p[ch]){ctx.fillStyle='#'+p[ch];ctx.fillRect(x+i,y+j,1,1)}
      }));
    }
    if(custom[item]) stamp(1,item==='chest'?3:1,custom[item],{'#':'231827',y:'ffd16b',h:'f3af63',w:'b36338',d:'703a30'});
    else craftIcon({stamp},8,8,item);
    icons[item]=['wood','stone','crop'].includes(item)?'/'+item+'.png':canvas.toDataURL();
  }
  return '<img alt="" src="'+icons[item]+'">';
}
const product=i=>i.recipe.output.item;
const title=i=>i.known?itemName(product(i)):'Неизвестный рецепт';
const where=i=>i.recipe.station||'Вручную';
function status(i){
  if(!i.known) return recipeHint(i.recipe.id);
  if(!i.stationReady) return 'Нужна станция · '+where(i);
  if(i.missing) return i.costs.filter(c=>c.missing).map(c=>itemName(c.item)+' −'+c.missing).join(', ');
  return i.space?'Можно создать':'Нет места в рюкзаке';
}
function pick(i,content){
  return '<button class="pick" data-pick="'+product(i)+'" aria-pressed="'+(product(i)===selected)+'">'+icon(i.known&&product(i))+content+'</button>';
}
function action(i){
  if(!i.known) return '';
  const item=product(i);
  const place=(stationNames[item]||item==='chest')&&i.kits;
  return '<div class="actions">'+(place?'<button data-place="'+item+'">Установить ('+i.kits+')</button>':'')+
    '<button class="make" data-make="'+item+'" '+(i.ready?'':'disabled')+'>Создать ×'+i.recipe.output.count+'</button></div>';
}
function costs(i){
  if(!i.known) return '';
  return i.costs.map(c=>'<div class="cost">'+icon(c.item)+'<div>'+itemName(c.item)+'<small>Рюкзак '+(c.have-c.nearby)+' · Сундук '+c.nearby+'</small></div><b class="'+(c.missing?'bad':'good')+'">'+c.have+' / '+c.count+'</b></div>').join('');
}
function detail(i){
  return '<article><div class="hero">'+icon(i.known&&product(i))+'<div><small>'+ (i.known?where(i):'Подсказка')+'</small><h2>'+title(i)+'</h2></div></div>'+
    (i.known?'<div class="materials"><small>Материалы · есть / нужно</small>'+costs(i)+'</div>':'')+
    '<div class="decision"><b class="'+(i.ready?'good':'bad')+'">'+status(i)+'</b>'+action(i)+'</div></article>';
}
export function VariantA(list,current){
  return '<div class="scroll list">'+list.map(i=>pick(i,'<span>'+title(i)+'<small class="'+(i.ready?'good':'')+'">'+status(i)+'</small></span>')).join('')+'</div>'+detail(current);
}
function decision(i){
  return '<div class="decision"><b class="'+(i.ready?'good':'bad')+'">'+status(i)+'</b>'+action(i)+'</div>';
}
function book(list,body){
  return '<div class="scroll list">'+list+'</div><article>'+body+'</article>';
}
function entry(i,subtitle){
  return pick(i,'<span>'+title(i)+(subtitle?'<small>'+subtitle+'</small>':'')+'</span>'+
    (i.ready?'<b class="good" aria-label="Можно создать">✓</b>':''));
}
export function VariantA1(list,i,linked=false){
  const index=['Вручную',...STATIONS,'Не открыто'].map(name=>{
    const group=list.filter(r=>(r.known?where(r):'Не открыто')===name);
    return group.length?'<h3>'+name+'<span>'+group.length+'</span></h3>'+group.map(r=>entry(r)).join(''):'';
  }).join('');
  if(linked) return book(index,linkedRecipe(i));
  return book(index,'<div class="vista">'+icon(i.known&&product(i))+'</div>'+
    '<div class="caption"><small>'+(i.known?where(i):'Подсказка')+'</small><h2>'+title(i)+'</h2></div>'+
    (i.known?'<div class="materials"><small>Есть / нужно</small>'+costs(i)+'</div>':'')+decision(i));
}
function hasRecipe(id){
  return RECIPES.some(r=>r.output.item===id)&&fixtureInfo(g,id).known;
}
function linkedRecipe(i){
  const back=trail.length?'<button id="back">← '+itemName(trail.at(-1).id)+'</button>':'';
  const banner='<div class="vista">'+back+icon(i.known&&product(i))+'</div>';
  if(!i.known) return banner+'<div class="caption"><h2>'+title(i)+'</h2></div>'+decision(i);
  const bench=Object.keys(stationNames).find(id=>stationNames[id]===i.recipe.station);
  const stationLabel=bench?(i.stationReady?'Рядом · ':'Нужна станция · ')+itemName(bench):'Вручную';
  const stationLink=hasRecipe(bench)?'<button data-link="'+bench+'">'+stationLabel+' ›</button>':stationLabel;
  const rows=i.costs.map(c=>{
    const linked=hasRecipe(c.item);
    const start=linked?'<button class="cost" data-link="'+c.item+'">':'<div class="cost">';
    return start+icon(c.item)+'<span>'+itemName(c.item)+'<small>Рюкзак '+(c.have-c.nearby)+' · Сундуки '+c.nearby+'</small></span>'+
      '<b class="'+(c.missing?'bad':'good')+'">'+c.have+' / '+c.count+'</b>'+
      (linked?'<span class="jump">Рецепт ›</span></button>':'<span class="jump"></span></div>');
  }).join('');
  return banner+'<div class="caption"><h2>'+title(i)+'</h2><div class="station '+(i.stationReady?'good':'bad')+'">'+stationLink+'</div></div>'+
    '<div class="materials"><small>Материалы · есть / нужно</small>'+rows+'</div>'+
    '<div class="decision"><b class="'+(i.ready?'good':'bad')+'">'+(i.missing&&i.stationReady?'Не хватает · '+i.costs.filter(c=>c.missing).map(c=>itemName(c.item)+' ×'+c.missing).join(', '):status(i))+'</b>'+action(i)+'</div>';
}
export function VariantA13(list,i){return VariantA1(list,i,true)}
export function VariantA2(list,i){
  const index=[...list].sort((a,b)=>Number(b.ready)-Number(a.ready))
    .map(r=>entry(r,r.ready?where(r):status(r))).join('');
  const rows=i.known?'<table><thead><tr><th>Материал</th><th>Нужно</th><th>Рюкзак</th><th>Сундуки</th><th>'+(i.ready?'Остаток':'Всего')+'</th></tr></thead><tbody>'+
    i.costs.map(c=>{
      const bag=c.have-c.nearby, used=Math.min(bag,c.count), fromChest=Math.min(c.nearby,c.count-used);
      const forecast=(n,spent)=>i.ready?n+' → '+(n-spent):n;
      return '<tr><th>'+icon(c.item)+itemName(c.item)+'</th><td>'+c.count+'</td><td>'+forecast(bag,used)+
        '</td><td>'+forecast(c.nearby,fromChest)+'</td><td class="'+(c.missing?'bad':'good')+'">'+
        (i.ready?c.have-c.count:c.have)+'</td></tr>';
    }).join('')+'</tbody></table><small>'+(i.ready?'До и после одного изготовления. Сначала расходуется рюкзак.':'Текущие запасы. Материалы не расходуются.')+'</small>':'';
  return book(index,'<div class="hero">'+icon(i.known&&product(i))+'<div><small>'+(i.known?where(i):'Подсказка')+
    '</small><h2>'+title(i)+'</h2></div></div>'+decision(i)+rows);
}
export function VariantA3(list,i){
  const index=list.map(r=>entry(r,r.known?where(r):status(r))).join('');
  const back=trail.length?'<button id="back">← '+itemName(trail.at(-1).id)+'</button>':'';
  function link(id,label){
    const known=hasRecipe(id);
    const text=icon(id)+'<span>'+itemName(id)+'<small>'+label+'</small></span>';
    return known?'<button class="part" data-link="'+id+'">'+text+'<b>Рецепт ›</b></button>':'<div class="part">'+text+'</div>';
  }
  const bench=Object.keys(stationNames).find(id=>stationNames[id]===i.recipe.station);
  const parts=i.known?'<div class="parts">'+(bench?link(bench,i.stationReady?'Станция рядом':'Нужна станция'):'')+
    i.costs.map(c=>link(c.item,'Есть '+c.have+' из '+c.count+(c.missing?' · Не хватает '+c.missing:''))).join('')+'</div>':'';
  return book(index,back+'<div class="hero">'+icon(i.known&&product(i))+'<div><small>'+(i.known?'Результат ×'+i.recipe.output.count:'Подсказка')+
    '</small><h2>'+title(i)+'</h2></div></div>'+parts+decision(i));
}
export function VariantB(list,current){
  return '<div class="scroll tiles">'+list.map(i=>pick(i,'<span>'+ (i.known?title(i):'Не открыто')+'</span>'+(i.ready?'<b class="good">✓</b>':''))).join('')+'</div>'+detail(current);
}
export function VariantC(list){
  return '<div class="scroll ledger">'+list.map(i=>'<div class="row">'+pick(i,'<span>'+title(i)+'<small>'+ (i.known?where(i):'Подсказка')+'</small></span>')+
    '<div class="summary">'+(i.known?i.costs.map(c=>'<span class="'+(c.missing?'bad':'')+'">'+itemName(c.item)+' '+c.have+'/'+c.count+'</span>').join(''):'')+
    '<small class="'+(i.ready?'good':'bad')+'">'+status(i)+'</small></div>'+action(i)+
    (selected===product(i)&&i.known?'<aside>'+costs(i)+'</aside>':'')+'</div>').join('')+'</div>';
}
function ingredients(i){
  return i.known?i.costs.map(c=>'<span class="ingredient '+(c.missing?'bad':'')+'">'+
    icon(c.item)+itemName(c.item)+' <b>'+c.have+'/'+c.count+'</b></span>').join(''):'';
}
function breakdown(i){
  return selected===product(i)&&i.known?'<aside>'+costs(i)+'</aside>':'';
}
export function VariantC1(list){
  const groups=['Вручную',...STATIONS,'Не открыто'];
  return '<div class="scroll ledger">'+groups.map(name=>{
    const items=list.filter(i=>(i.known?where(i):'Не открыто')===name);
    if(!items.length) return '';
    const label=name==='Не открыто'?items.length:items.filter(i=>i.ready).length+' из '+items.length+' доступно';
    return '<div class="chapter"><h3>'+name+'</h3><span>'+label+'</span></div>'+
      items.map(i=>'<div class="row">'+pick(i,'<span>'+title(i)+'</span>')+
        '<div>'+ingredients(i)+(!i.ready?'<small class="bad">'+status(i)+'</small>':'')+'</div>'+
        action(i)+breakdown(i)+'</div>').join('');
  }).join('')+'</div>';
}
export function VariantC2(list){
  const sortBy={ready:(a,b)=>Number(b.ready)-Number(a.ready),name:(a,b)=>title(a).localeCompare(title(b),'ru'),
    station:(a,b)=>where(a).localeCompare(where(b),'ru')};
  const by=(key,label)=>'<button data-order="'+key+'" aria-pressed="'+(order===key)+'">'+label+(key===order?' ↓':'')+'</button>';
  return '<div class="scroll ledger"><div class="row headings">'+by('name','Предмет')+by('station','Станция')+
    '<span>Есть / нужно</span>'+by('ready','Доступные выше')+'</div>'+
    [...list].sort((a,b)=>Number(b.known)-Number(a.known)||(a.known?sortBy[order](a,b):0))
      .map(i=>'<div class="row">'+pick(i,'<span>'+title(i)+'</span>')+
        '<span class="'+(i.stationReady?'':'bad')+'">'+(i.known?where(i):'—')+'</span>'+
        '<div class="summary">'+(i.known?i.costs.map(c=>'<span class="'+(c.missing?'bad':'')+'">'+itemName(c.item)+' <b>'+c.have+'/'+c.count+'</b></span>').join(''):'')+
        (!i.ready?'<small class="bad">'+status(i)+'</small>':'')+'</div>'+action(i)+breakdown(i)+'</div>').join('')+'</div>';
}
export function VariantC3(list){
  const stock=new Map();
  for(const i of list) if(i.known) for(const c of i.costs) stock.set(c.item,c.have);
  if(!stock.has(material)) material='';
  const choice=(id,label)=>'<button data-material="'+id+'" aria-pressed="'+(material===id)+'">'+label+'</button>';
  const filtered=material?list.filter(i=>i.known&&i.costs.some(c=>c.item===material)):list;
  return '<div class="pantry"><h3>Материалы</h3>'+choice('','Все рецепты')+
    [...stock].sort((a,b)=>b[1]-a[1]).map(([id,count])=>choice(id,icon(id)+itemName(id)+'<b>'+count+'</b>')).join('')+'</div>'+
    '<div class="scroll ledger"><div class="chapter"><h3>'+(material?'Из материала «'+itemName(material)+'»':'Все рецепты')+'</h3>'+filtered.length+'</div>'+
    filtered.map(i=>'<div class="row">'+pick(i,'<span>'+title(i)+'<small>'+(i.known?where(i):'Подсказка')+'</small></span>')+
      action(i)+'<div class="formula">'+ingredients(i)+'<small class="'+(i.ready?'good':'bad')+'">'+status(i)+'</small></div>'+
      breakdown(i)+'</div>').join('')+'</div>';
}
function render(reveal=false){
  const scroll=$('.scroll')?.scrollTop||0;
  const pantryScroll=$('.pantry')?.scrollTop||0;
  document.body.className=variant==='A13'?'A1 A13':variant;
  const list=RECIPES.map(r=>fixtureInfo(g,r.output.item))
    .filter(i=>(!readyOnly||i.ready)&&(!station.selectedIndex||where(i)===station.value)
      &&title(i).toLowerCase().includes(search.value.trim().toLowerCase()))
    .sort((a,b)=>Number(b.known)-Number(a.known));
  if(variant==='C3'&&material&&!list.some(i=>i.known&&i.costs.some(c=>c.item===material))) material='';
  const visible=variant==='C3'&&material?list.filter(i=>i.known&&i.costs.some(c=>c.item===material)):list;
  const current=visible.find(i=>product(i)===selected)||visible[0];
  if(current) selected=product(current);
  section.innerHTML=current?({A:VariantA,A1:VariantA1,A2:VariantA2,A3:VariantA3,A13:VariantA13,B:VariantB,C:VariantC,C1:VariantC1,C2:VariantC2,C3:VariantC3})[variant](list,current):
    '<div class="empty">Рецептов по этим условиям нет. <button id="clear">Снять фильтры</button></div>';
  if(current){
    if($('.pantry')) $('.pantry').scrollTop=pantryScroll;
    $('.scroll').scrollTop=reveal?0:scroll;
    if(reveal||variant==='A2') $('.pick[aria-pressed=true]').scrollIntoView({block:'nearest'});
  }
  $('#ready').setAttribute('aria-pressed',readyOnly);
  $('#notice').textContent=message||'Рецептов · '+visible.length+' из '+RECIPES.length;
  $('#stock').textContent='Рюкзак '+g.pack.cells.filter(Boolean).length+'/30 · Сундуки рядом '+g.chests.length+'  ›';
  $('nav strong').textContent=variant+' · '+layouts[variant];
}
function cycle(step){
  const keys=original?['A','B','C']:variant.startsWith('A')?['A','A1','A2','A3','A13']:['C','C1','C2','C3'];
  variant=keys[(keys.indexOf(variant)+step+keys.length)%keys.length];
  const url=new URL(location.href);
  url.searchParams.set('variant',variant);
  if(original) url.searchParams.set('original','1');
  history.replaceState(null,'',url);
  render(true);
}
$('#prev').onclick=()=>cycle(-1);
$('#next').onclick=()=>cycle(1);
document.onkeydown=e=>{
  if(e.target.closest('input,textarea,select,[contenteditable]')||$('dialog').open||e.metaKey||e.altKey||e.ctrlKey) return;
  if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();cycle(e.key==='ArrowLeft'?-1:1)}
};
function filter(){trail.length=0;message='';render(true)}
search.oninput=station.onchange=filter;
$('#ready').onclick=()=>{readyOnly=!readyOnly;filter()};
$('#scene').onchange=$('#reset').onclick=reset;
section.onclick=e=>{
  const button=e.target.closest('button');
  if(!button) return;
  if(button.dataset.link){
    trail.push({id:selected,query:search.value,index:station.selectedIndex,readyOnly});
    selected=button.dataset.link;search.value='';station.selectedIndex=0;readyOnly=false;
    message='';render(true);return;
  }
  if(button.id==='back'){
    const prev=trail.pop();
    selected=prev.id;search.value=prev.query;station.selectedIndex=prev.index;readyOnly=prev.readyOnly;
    message='';render(true);return;
  }
  if('order' in button.dataset){order=button.dataset.order;message='';render();$('.scroll').scrollTop=0;return}
  if('material' in button.dataset){material=button.dataset.material;filter();return}
  const {pick,make,place}=button.dataset;
  if(pick) trail.length=0;
  if(button.id==='clear'){readyOnly=false;search.value='';station.selectedIndex=0;filter();return}
  selected=pick||make||place;
  message='';
  if(make&&makeFixture(g,make)) message='Создано · '+itemName(make)+' ×'+fixtureInfo(g,make).recipe.output.count;
  if(place&&withdraw(g.pack,place,1)){
    const point={x:0,y:0,item:place};
    if(place==='chest') g.chests.push({...point,id:g.chests.length+1,slots:[]});
    else if(place==='workbench') g.workbenches.push(point);
    else g.stations.push(point);
    message='Установлено рядом · '+itemName(place);
  }
  render();
  const next=section.querySelector('[data-'+(pick?'pick':make?'make':'place')+'="'+selected+'"]');
  if(next) next.focus({preventScroll:true});
};
$('#stock').onclick=()=>{
  const group=(label,cells)=>{
    const sums=new Map();
    for(const c of cells) if(c) sums.set(c.item,(sums.get(c.item)||0)+c.count);
    return '<h3>'+label+'</h3>'+([...sums].map(([id,n])=>'<p>'+itemName(id)+' ×'+n+'</p>').join('')||'Пусто');
  };
  $('#contents').innerHTML=group('Рюкзак',g.pack.cells)+g.chests.map(c=>group('Сундук '+c.id,c.slots)).join('');
  $('dialog').showModal();
};
$('#close').onclick=()=>$('dialog').close();
reset();
