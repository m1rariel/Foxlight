'use strict';
const $=s=>document.querySelector(s);
const {pages,recipes,names,portals}=encyclopedia;
const index=new Map(pages.map(p=>[p.id,p]));
const paths={
  up:'M12 20V4m-7 7 7-7 7 7',
  book:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  compass:'M12 2a10 10 0 1 1 0 20 10 10 0 1 1 0-20ZM17 7l-3 7-7 3 3-7zM10 10l4 4',
  prev:'M20 12H4m7-7-7 7 7 7',next:'M4 12h16m-7-7 7 7-7 7',
  down:'M5 9l7 7 7-7',expand:'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
  close:'M5 5l14 14M5 19 19 5',menu:'M3 8h18M3 16h18',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
  star:'m12 2 3 6.6 7 .9-5.2 5 1.4 7L12 18l-6.2 3.5 1.4-7-5.2-5 7-.9Z',
  link:'M10 14a5 5 0 0 0 7 0l4-4a5 5 0 0 0-7-7l-2 2m2 5a5 5 0 0 0-7 0l-4 4a5 5 0 0 0 7 7l2-2'
};
const svg=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`;
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=svg(el.dataset.icon));
const art=(id,alt='')=>`<img class="pixel" src="${portals[id]??index.get(id)?.icon}" alt="${alt}">`;
const tag=(id,label)=>`<a class="tag" href="#wiki/${id}">${index.get(id).icon?art(id):''}${label??index.get(id).title}</a>`;
const slides=['Лисья долина','Грибной лес','Морозные вершины'];
let scene=0;
const menu=$('#menu');
function toggleMenu(open){
  menu.setAttribute('aria-expanded',open);
  menu.innerHTML=svg(open?'close':'menu');
  $('#nav').classList.toggle('open',open);
}
menu.onclick=()=>toggleMenu(!$('#nav').classList.contains('open'));
document.addEventListener('click',e=>{if(!e.composedPath().includes(menu))toggleMenu(false)});
$('.steps').innerHTML=slides.map((s,i)=>`<button aria-label="${s}" aria-pressed="${i===0}"></button>`).join('');
function changeScene(n){
  scene=(n+slides.length)%slides.length;
  document.querySelectorAll('.scenes img').forEach((el,i)=>{
    el.classList.toggle('active',i===scene);
    el.setAttribute('aria-hidden',i!==scene);
  });
  document.querySelectorAll('.steps button').forEach((b,i)=>b.setAttribute('aria-pressed',i===scene));
  $('#place').textContent=slides[scene];
}
document.querySelectorAll('.steps button').forEach((b,i)=>b.onclick=()=>changeScene(i));
$('#prev').onclick=()=>changeScene(scene-1);
$('#next').onclick=()=>changeScene(scene+1);
const panorama=$('.hero .panorama'),viewer=$('#panorama-view');
// Move just the artwork into the top layer. The page keeps its scroll position.
const scenes=$('.scenes'),sparks=$('.sparks');
let panoramaY;
function holdPosition(){
  window.scrollTo({top:panoramaY,behavior:'instant'});
}
panorama.onclick=()=>{
  panoramaY=window.scrollY;
  holdPosition();
  viewer.prepend(scenes,sparks);
  viewer.showModal();
  // An in-flight smooth scroll can deliver one more frame after the lock.
  requestAnimationFrame(()=>{if(viewer.open)holdPosition()});
};
function closePanorama(){
  if(!viewer.open)return;
  $('.hero').prepend(scenes,sparks);
  viewer.close();
  holdPosition();
  panorama.focus({preventScroll:true});
  // After a rotation the original position can be below the shorter hero.
  const bounds=panorama.getBoundingClientRect();
  if(bounds.top<0||bounds.bottom>innerHeight)
    panorama.scrollIntoView({block:'nearest',behavior:'instant'});
}
viewer.oncancel=e=>{e.preventDefault();closePanorama()};
viewer.querySelector('.panorama').onclick=closePanorama;
viewer.querySelector('[data-icon="prev"]').onclick=()=>changeScene(scene-1);
viewer.querySelector('[data-icon="next"]').onclick=()=>changeScene(scene+1);
$('.sparks').innerHTML=Array.from({length:34},()=>`<i style="left:${Math.random()*100}%;bottom:${Math.random()*47}%;animation-delay:-${Math.random()*12}s;animation-duration:${6+Math.random()*7}s"></i>`).join('');
for(const surface of [$('.hero'),viewer]){
  let startTouch;
  surface.addEventListener('touchstart',e=>{startTouch=e.touches.length===1?e.touches[0]:null},{passive:true});
  surface.addEventListener('touchcancel',()=>{startTouch=null});
  surface.addEventListener('touchend',e=>{
    if(!startTouch)return;
    const dx=e.changedTouches[0].clientX-startTouch.clientX;
    if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(e.changedTouches[0].clientY-startTouch.clientY)*2)changeScene(scene-Math.sign(dx));
    startTouch=null;
  });
}

// Soft, filtered wind. No audio context is created before an explicit click.
let forest;
$('#sound').onclick=async function(){
  if(!forest){
    forest=new AudioContext();
    const noise=forest.createBuffer(1,forest.sampleRate*6,forest.sampleRate);
    const samples=noise.getChannelData(0);
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
    for(const [hz,volume] of [[320,.16],[1350,.024]]){
      const wind=forest.createBufferSource(),filter=forest.createBiquadFilter(),gain=forest.createGain();
      wind.buffer=noise;wind.loop=true;filter.type='lowpass';filter.frequency.value=hz;
      gain.gain.value=volume;
      const gust=forest.createOscillator(),depth=forest.createGain();
      gust.frequency.value=hz===320?.13:.21;depth.gain.value=hz*.45;
      gust.connect(depth).connect(filter.frequency);
      wind.connect(filter).connect(gain).connect(forest.destination);
      gust.start();wind.start();
    }
  }
  if(this.getAttribute('aria-pressed')==='true')await forest.suspend();
  else await forest.resume();
  this.setAttribute('aria-pressed',forest.state==='running');
};
const regions=pages.filter(p=>p.category==='Биомы');
$('#regions').innerHTML=regions.map(p=>`<a href="#wiki/${p.id}">${art('mini-'+p.zone)}<span>${p.title}</span>${svg('next')}</a>`).join('');
const heroes=pages.filter(p=>p.category==='Герои');
$('#party').innerHTML=heroes.map(p=>`<button>${art(p.id)}${p.title}</button>`).join('');
function pickHero(n){
  const p=heroes[n];
  document.querySelectorAll('#party button').forEach((b,i)=>b.setAttribute('aria-pressed',i===n));
  $('#bio').innerHTML=`<div class="eyebrow">${p.title}</div><h3>${p.lead}</h3><p>${p.sections[0][1]} ${p.sections[1][1]}</p><a class="textlink" href="#wiki/${p.id}">Способности и таланты ${svg('next')}</a>`;
}
document.querySelectorAll('#party button').forEach((b,i)=>b.onclick=()=>pickHero(i));
pickHero(0);
const stories=[
  {name:'Огонь на перевале',pic:'beacon',target:'first',steps:[
    ['Посади и собери','Нажми E у грядки слева от дома. Через 9 секунд нажми E ещё раз.',['item-seeds','item-crop','item-apple']],
    ['Собери материалы','Удерживай E у дерева, затем у камня с голубыми вкраплениями. Для маяка хватит одной единицы каждого ресурса.',['item-axe','item-wood','item-pickaxe','item-stone']],
    ['Добудь искру','С мечом в руке удерживай J рядом с Искристым слизнем. Подбери искру после победы.',['item-sword','mob-slime','item-spark']],
    ['Зажги маяк','Иди направо и прыгай по уступам. Нажми E на перевале. Теперь клавиша K выпускает Искру к курсору.',['item-crop','item-wood','item-stone','item-spark']]
  ]},
  {name:'Тайны порталов',pic:'portal',target:'portal-colors',steps:[
    ['От зелёного к золотому','Найди Каменную пещеру у руин Пустыни. Открой сундук за дверью, чтобы получить ключ от Сокровищницы.',['green','chest-green','gold']],
    ['Испытание на время','Зажги первый маяк, чтобы открыть синий вход в долине. Внутри активируй три малых маяка по порядку за 16 секунд.',['blue','chest-blue']],
    ['Грибной лес','Одержи десять побед над обычными врагами в Грибном лесу. За фиолетовым порталом тебя ждут три ямы со стражами.',['mob-amanita','mob-snail','purple']],
    ['Владения босса','Победи мини-босса биома. Войди в красный портал и нажми E у алтаря. Для чёрного входа на островах победи всех восьмерых мини-боссов.',['mini-valley','red','boss-valley','black']]
  ]},
  {name:'Первая поклёвка',pic:'fishing',target:'fishing',steps:[
    ['Поставь верстак','Собери четыре дерева и открой рюкзак клавишей B. Нажми на молоток, изготовь верстак и установи его правой кнопкой мыши.',['item-wood','item-workbench']],
    ['Смастери удочку','Преврати ещё одно дерево в две доски на верстаке. Собери два волокна слева от грядок. Соедини их с досками.',['item-plank','item-fiber','item-fishingRod']],
    ['Найди берег','Выбери удочку на поясе. Открой Esc → L → F и нажми H для подсказки. Встань на сухую землю и щёлкни по открытой воде.',['hero-fox','item-fishingRod']],
    ['Подсекай!','В обычном режиме при поклёвке щёлкни ещё раз. Улов зависит от биома под поплавком. В долине можно поймать медового карася и приготовить его с яблоком.',['item-shoal-valley','item-apple','item-plate-valley']]
  ]}
];
const guide=$('#guide');
let story,step;
$('#stories').innerHTML=stories.map((s,i)=>`<button><img src="art/${s.pic}.jpg" alt=""><span class="eyebrow">Гайд 0${i+1} · ${s.steps.length} шага</span><strong>${s.name} ${svg('next')}</strong></button>`).join('');
function showStep(n){
  if(n<0||n>=story.steps.length)return;
  step=n;
  const [title,copy,items]=story.steps[n];
  const last=n===story.steps.length-1;
  $('#chapter').innerHTML=`<div class="plate" style="background-image:url(art/${story.pic}.jpg)">${items.map(i=>`<span>${art(i,index.get(i)?.title??'Портал')}</span>`).join('')}</div>
    <div class="lesson"><div class="eyebrow">${story.name} · ${n+1} / ${story.steps.length}</div><h2 id="story-title">${title}</h2><p>${copy}</p>
    <div class="lesson-foot"><button aria-label="Назад" class="round" ${n===0?'disabled':''}>${svg('prev')}</button>
    ${last?`<a class="btn primary" href="#wiki/${story.target}">Читать в вики ${svg('book')}</a>`:`<button class="btn primary">Дальше ${svg('next')}</button>`}</div></div>`;
  $('.lesson-foot button').onclick=()=>showStep(n-1);
  if(!last)$('.lesson-foot .btn').onclick=()=>showStep(n+1);
  if(guide.open)$('.lesson-foot .btn').focus({preventScroll:true});
}
document.querySelectorAll('#stories button').forEach((b,i)=>b.onclick=()=>{story=stories[i];showStep(0);guide.showModal()});
$('.close').onclick=()=>guide.close();
guide.onclick=e=>{if(e.target===guide)guide.close()};
document.addEventListener('keydown',e=>{
  if(e.key==='Escape')toggleMenu(false);
  if(e.altKey||e.metaKey||e.ctrlKey||!['ArrowLeft','ArrowRight'].includes(e.key))return;
  const dir=e.key==='ArrowRight'?1:-1;
  if(guide.open)showStep(step+dir);
  else if(viewer.open||(!$('#home').hidden&&scrollY<innerHeight*.45))changeScene(scene+dir);
});
$('#quick').onsubmit=e=>{
  e.preventDefault();
  location.hash='wiki?q='+encodeURIComponent($('#quick input').value.trim());
};
