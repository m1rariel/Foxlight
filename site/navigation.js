let atlasLoader,lastMap;
function loadAtlas(){
  if(!atlasLoader)atlasLoader=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='map.js';script.onload=resolve;
    script.onerror=()=>{atlasLoader=null;reject(new Error('Карта не загрузилась'))};
    document.head.append(script);
  });
  return atlasLoader;
}
function atlas(params){
  reader.innerHTML=wikiTop()+`<article><div class="eyebrow ornament">Атлас · Мир v9</div><h2>Поиск порталов</h2>
  <p>Укажи зерно и размер нового мира. Карта покажет расстояния в клетках от места старта, округлённые до целого. В старых сохранениях расположение может отличаться.</p>
  <form id="seed-form"><label>Зерно мира<input type="number" min="0" max="999999" step="1" required value="42" id="seed"></label>
  <label>Размер<select id="size"><option value="small">Маленький</option><option value="medium">Средний</option><option value="large">Большой</option></select></label>
  <button class="btn primary">Построить карту</button></form>
  <div id="map-results" aria-live="polite"></div></article>`;
  bindSearch();
  const results=$('#map-results'),form=$('#seed-form');
  const seed=params.get('seed'),size=params.get('size');
  if(seed!==null&&/^\d{1,6}$/.test(seed))$('#seed').value=seed;
  if(['small','medium','large'].includes(size))$('#size').value=size;
  form.onsubmit=async e=>{
    e.preventDefault();
    const s=Number($('#seed').value),z=$('#size').value;
    const url='#atlas?seed='+s+'&size='+z;
    history.replaceState(null,'',url);
    results.textContent='Ищем входы…';
    form.querySelector('button').disabled=true;
    try{
      await loadAtlas();
      if(!results.isConnected)return;
      if(lastMap?.url!==url)lastMap={url,points:FoxAtlas.locate(s,z)};
      renderMap(lastMap.points,results);
    }catch(err){
      console.error(err);
      results.textContent='Не удалось построить карту. Обнови страницу и попробуй ещё раз.';
    }finally{form.querySelector('button').disabled=false}
  };
  if(seed!==null&&form.checkValidity())form.requestSubmit();
}
function renderMap(points,results){
  const horiz=Math.max(...points.map(p=>Math.abs(p.dx)),1);
  const top=Math.min(...points.map(p=>p.dy),0),height=Math.max(...points.map(p=>p.dy),0)-top||1;
  const pos=p=>`left:${50+45*p.dx/horiz}%;top:${10+80*(p.dy-top)/height}%`;
  const delta=p=>[p.dx?(p.dx>0?'→ ':'← ')+Math.abs(p.dx):'по центру',p.dy?(p.dy>0?'↓ ':'↑ ')+Math.abs(p.dy):'на уровне старта'].join(' · ');
  results.innerHTML=`<h3>Ориентиры · ${points.length}</h3>
    <div class="legend"><span>✦ Старт</span><span>Порталы</span><span>Мини-боссы</span><span>Сундуки</span><span>Маяк</span></div>
    <div class="chart">
    <span style="${pos({dx:0,dy:0})}" title="Старт">✦</span>
    ${points.map(p=>`<button style="${pos(p)}" data-kind="${p.kind}" aria-label="${p.name}" title="${p.name}"></button>`).join('')}</div>
    <div class="point-picker"><button class="round" aria-label="Предыдущий ориентир">${svg('prev')}</button>
      <select id="target" aria-label="Ориентир на карте"></select>
      <button class="round" aria-label="Следующий ориентир">${svg('next')}</button></div>
    <div id="pin"></div><details id="spoiler"><summary>Показать награды для этого зерна</summary><div id="prize"></div></details>
    <div class="filters"><select id="kind" aria-label="Тип ориентира"><option value="">Все ориентиры</option>${[...new Set(points.map(p=>p.kind))].map(k=>`<option>${k}</option>`).join('')}</select>
    <select id="biome" aria-label="Биом"><option value="">Все биомы</option>${[...new Set(points.map(p=>p.zone))].map(k=>`<option>${k}</option>`).join('')}</select></div>
    <div id="landmarks"></div>`;
  const markers=results.querySelectorAll('.chart button');
  const picker=$('#target');
  picker.onchange=()=>select(Number(picker.value));
  results.querySelectorAll('.point-picker button').forEach((el,k)=>el.onclick=()=>{
    const n=picker.options.length;
    picker.selectedIndex=(picker.selectedIndex+(k?1:-1)+n)%n;
    picker.onchange();
  });
  function select(i){
    picker.value=String(i);
    markers.forEach((m,j)=>m.setAttribute('aria-pressed',j===i));
    const p=points[i];
    $('#spoiler').hidden=!p?.loot.length;
    $('#prize').innerHTML=p?'<p>Предметы за первую победу или при первом открытии сундука</p>'+p.loot.map(d=>tag('item-'+d.item)+' ×'+d.count).join(' · '):'';
    $('#pin').innerHTML=p?`${tag(p.link,p.name)} <b>${delta(p)}</b> · ${p.zone}<small>${p.hint}</small>`:'Здесь нет таких ориентиров.';
  }
  markers.forEach((m,i)=>m.onclick=()=>{
    // Repeated taps cycle through close markers without displacing their true coordinates.
    const visible=Array.from(markers).filter(b=>!b.hidden&&
      Math.hypot(m.offsetLeft-b.offsetLeft,m.offsetTop-b.offsetTop)<16);
    const current=visible.indexOf(markers[Number(picker.value)]);
    const next=current<0?m:visible[(current+1)%visible.length];
    select(Array.from(markers).indexOf(next));
  });
  function filter(){
    const rows=[];
    points.forEach((p,i)=>{
      markers[i].hidden=!!(($('#kind').value&&$('#kind').value!==p.kind)||($('#biome').value&&$('#biome').value!==p.zone));
      if(!markers[i].hidden)rows.push([`<button data-pin="${i}">${p.name}</button><small>${p.zone} · ${p.hint}</small>`,delta(p),tag(p.link,'Вики')]);
    });
    $('#landmarks').innerHTML=table(['Точка на карте','От старта','Статья'],rows);
    picker.innerHTML=points.map((p,i)=>markers[i].hidden?'':`<option value="${i}">${p.name}</option>`).join('');
    $('.point-picker').hidden=!rows.length;
    const first=Array.from(markers).findIndex(m=>!m.hidden);
    select(!markers[1].hidden?1:first);
    results.querySelectorAll('[data-pin]').forEach(b=>b.onclick=()=>{select(+b.dataset.pin);$('.chart').scrollIntoView({block:'center'})});
  }
  $('#kind').onchange=$('#biome').onchange=filter;filter();
}
function route(){
  const [path,query]=location.hash.slice(1).split('?');
  const params=new URLSearchParams(query);
  const [doc,topic]=path.split('/');
  const info=Object.hasOwn(infoPages,doc);
  const wiki=path==='wiki'||path.startsWith('wiki/')||path==='atlas';
  if(guide.open)guide.close();
  closePanorama();toggleMenu(false);
  document.body.classList.toggle('reading',wiki||info);
  $('#home').hidden=wiki||info;
  reader.hidden=!(wiki||info);
  document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('current',a.hash==='#'+(wiki?'wiki':path)));
  document.title='Foxlight — Лисий огонь';
  if(info){
    showInfo(doc,topic);
  }else if(wiki){
    const p=index.get(path.slice(5));
    document.title=(path==='atlas'?'Поиск порталов':p?.title??'Вики')+' · Foxlight';
    if(path==='atlas')atlas(params);
    else if(path==='wiki')directory(params);
    else article(p);
    window.scrollTo({top:0,behavior:'instant'});
    const recipe=params.get('recipe');
    if(p&&recipe&&makes.get(p.item)?.some(r=>r.id===recipe))
      document.getElementById(recipe)?.scrollIntoView({behavior:'instant'});
  }else{
    reader.replaceChildren();
    const target=document.getElementById(['world','heroes','guides','library'].includes(path)?path:'home');
    target.scrollIntoView();
  }
}
window.addEventListener('hashchange',route);
let contentsFrame;
function queueContentsUpdate(){
  if(contentsFrame||!reader.querySelector('.info-toc'))return;
  contentsFrame=requestAnimationFrame(()=>{
    contentsFrame=0;
    markInfoSection();
  });
}
window.addEventListener('scroll',queueContentsUpdate,{passive:true});
window.addEventListener('resize',queueContentsUpdate);
route();
