'use strict';
const reader=$('#reader');
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const percent=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:2})+'%';
const normalize=s=>String(s).toLowerCase().replaceAll('ё','е').replace(/[^a-zа-я0-9]+/g,' ').trim();
const byItem=id=>index.get('item-'+id);
const origins=new Map(),makes=new Map(),used=new Map();
function add(map,key,entry){
  if(!map.has(key))map.set(key,[]);
  map.get(key).push(entry);
}
for(const p of pages)for(const d of p.drops??[])add(origins,d.item,{...d,p});
for(const r of recipes){
  add(makes,r.output.item,r);
  for(const input of r.inputs)add(used,input.item,r);
}
const categories=['Путеводитель','Биомы','Герои','Противники','Мини-боссы','Боссы','Предметы','Рецепты','Снаряжение','Станции','Еда и зелья','Сундуки','Рыбалка','Реликвии','Механики','Подземелья','Сюжет','Развитие','Бестиарий','Жители','Избранное'];
const articles=pages.map(p=>{
  const formulas=makes.get(p.item)??[];
  const zones=new Set([p.zone,...(origins.get(p.item)??[]).map(d=>d.p.zone)].filter(Boolean));
  const terms=[p.title,p.lead,p.category,...[...zones].map(k=>names[k]),...(p.sections??[]).flat(2),
    p.id==='portals'?'карта порталов как найти вход зерно порталы координаты атлас где портал':null,
    p.id==='workshop'?'рецепты крафт как скрафтить':null,
    p.id==='mob-mimic'?'мимика сундук':null,
    ...(p.drops??[]).map(d=>byItem(d.item).title),...(origins.get(p.item)??[]).map(o=>o.p.title),
    ...formulas.flatMap(r=>[r.id,r.hint,r.title,byItem(r.station)?.title,...r.inputs.map(i=>byItem(i.item).title)])];
  return {p,zones,title:normalize(p.title),text:normalize(terms.join(' '))};
});
const catalogRecipes=recipes.map(r=>{
  const item=byItem(r.output.item);
  const title=r.title?r.title+' · '+item.title:item.title;
  const p={...item,id:item.id+'?recipe='+r.id,title,category:r.id+' · '+(byItem(r.station)?.title??'Вручную'),base:item.id};
  const terms=[title,r.id,p.category,r.hint,...r.inputs.map(i=>byItem(i.item).title)];
  return {p,zones:articles.find(a=>a.p===item).zones,title:normalize(title),text:normalize(terms.join(' '))};
});
let favorites=new Set();
try{favorites=new Set(JSON.parse(localStorage.getItem('foxlight.favorites')??'[]').filter(k=>index.has(k)))}catch{}
const thumb=p=>p.icon?art(p.base??p.id):p.zone?art('mini-'+p.zone):svg('book');
const card=p=>`<a class="entry" href="#wiki/${p.id}">${thumb(p)}<span>${esc(p.title)}<small>${p.category}${p.zone&&p.category!=='Биомы'?' · '+names[p.zone]:''}</small></span>${svg('next')}</a>`;
const group=(title,rows)=>rows?.length?`<section><h3>${esc(title)}</h3><div class="tags">${rows.join('')}</div></section>`:'';
const mapLink=`<a class="map-link" href="#atlas">${svg('compass')}Найти порталы по зерну мира ${svg('next')}</a>`;
const searchBox=`<form id="lookup" class="search">${svg('search')}<input type="search" autocomplete="off" placeholder="Поиск по вики…" aria-label="Поиск по вики"><button aria-label="Найти">${svg('next')}</button></form>`;
function searchLink(q){return '#wiki?q='+encodeURIComponent(q)}
function wikiTop(){
  return `<div class="wiki-top"><a href="#wiki">${svg('book')} Вики Foxlight</a>${searchBox}</div>`;
}
function bindSearch(){
  $('#lookup').onsubmit=e=>{
    e.preventDefault();
    location.hash=searchLink($('#lookup input').value.trim());
  };
}
function directory(params){
  const q=params.get('q')??'',active=params.get('cat')??'',area=params.get('zone')??'';
  reader.innerHTML=`<div class="eyebrow ornament">${pages.length} статей · ${recipes.length} рецептов</div><h2>Вики Foxlight</h2>${searchBox}
    <div class="filters"><select id="category" aria-label="Категория"><option value="">Все категории</option>${categories.map(c=>`<option>${c}</option>`).join('')}</select>
    <select id="area" aria-label="Биом"><option value="">Все биомы</option>${regions.map(p=>`<option value="${p.zone}">${p.title}</option>`).join('')}</select>
    <button id="saved">${svg('star')} Избранное</button><button id="reset">Сбросить</button></div>
    <div id="popular">${mapLink}<div class="shortcuts">${['portals','first','item-hunt-valley','magic','ores','controls'].map(k=>tag(k)).join('')}</div></div>
    <div class="result-head"><span id="count" aria-live="polite"></span><span id="pages"></span></div><div class="listing"></div><div id="paging"></div>`;
  const input=$('#lookup input'),cat=$('#category'),zone=$('#area');
  input.value=q;cat.value=active;zone.value=area;
  function show(n=1){
    const words=normalize(input.value).split(' ');
    const rows=(cat.value==='Рецепты'?catalogRecipes:articles).filter(({p,zones,text})=>{
      if(cat.value==='Рецепты')return (!zone.value||zones.has(zone.value))&&words.every(w=>text.includes(w));
      else if(cat.value==='Избранное'){if(!favorites.has(p.id))return false}
      else if(cat.value&&p.category!==cat.value)return false;
      return (!zone.value||zones.has(zone.value))&&words.every(w=>text.includes(w));
    });
    const rank=a=>a.title===normalize(input.value)?0:words.every(w=>a.title.includes(w))?1:2;
    if(input.value||cat.value)rows.sort((a,b)=>rank(a)-rank(b)||a.title.localeCompare(b.title,'ru'));
    const size=36,total=Math.ceil(rows.length/size);
    n=Math.max(1,Math.min(n,total));
    $('#count').textContent='Найдено · '+rows.length;
    $('#pages').textContent=total>1?n+' / '+total:'';
    $('#saved').setAttribute('aria-pressed',cat.value==='Избранное');
    const changed=!!(input.value||cat.value||zone.value||n>1);
    $('#popular').hidden=changed;
    $('#reset').hidden=!changed;
    $('.listing').innerHTML=rows.slice((n-1)*size,n*size).map(({p})=>card(p)).join('')||
      `<p>${cat.value==='Избранное'&&!favorites.size?'Пока пусто. Нажми звезду в статье, чтобы добавить её сюда.':'Совпадений нет. Попробуй другое название или сбрось фильтры.'}</p>`;
    $('#paging').innerHTML=total>1?`<button class="round" aria-label="Предыдущая страница" ${n<=1?'disabled':''}>${svg('prev')}</button>${n} из ${total}<button class="round" aria-label="Следующая страница" ${n===total?'disabled':''}>${svg('next')}</button>`:'';
    document.querySelectorAll('#paging button').forEach((el,i)=>el.onclick=()=>{
      show(n+(i?1:-1));$('#lookup').scrollIntoView({behavior:'instant'});
    });
    const next=new URLSearchParams();
    if(input.value)next.set('q',input.value);
    if(cat.value)next.set('cat',cat.value);
    if(zone.value)next.set('zone',zone.value);
    if(n>1)next.set('page',n);
    history.replaceState(null,'','#wiki'+(next.size?'?'+next:''));
  }
  input.oninput=cat.onchange=zone.onchange=()=>show();
  $('#lookup').onsubmit=e=>{e.preventDefault();show()};
  $('#reset').onclick=()=>{cat.value=zone.value=input.value='';show();input.focus()};
  $('#saved').onclick=()=>{cat.value=cat.value==='Избранное'?'':'Избранное';input.value=zone.value='';show()};
  show(parseInt(params.get('page'),10)||1);
}
function table(headers,rows){
  return `<div class="table-wrap"><table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function section([heading,...parts]){
  const rows=parts.filter(Array.isArray);
  return `<section>${heading?`<h3>${esc(heading)}</h3>`:''}${parts.map(x=>typeof x==='string'?`<p>${esc(x)}</p>`:x===rows[0]?table(x.map(esc),rows.slice(1).map(r=>r.map(esc))):'').join('')}</section>`;
}
function dropTable(p){
  const from=origins.get(p.item),entries=p.drops??from;
  if(!entries?.length)return '';
  const countable=p.category==='Противники'&&p.id!=='mob-mimic';
  const modes=[...new Set(entries.map(d=>d.mode))];
  return `<section><h3>${from?'Где добыть':'Добыча'}</h3>${countable?'<label class="qty">Побед <input type="number" id="kills" value="1" min="1" max="999"></label>':''}${modes.map(m=>
    (m?`<h4>${m}</h4>`:'')+table([from?'Источник':'Предмет','Кол-во','Шанс',...(countable?['Хотя бы раз']:[])],
    entries.filter(d=>d.mode===m).map(d=>[
      tag(from?d.p.id:'item-'+d.item)+`<small>${[from?names[d.p.zone]:null,d.note].filter(Boolean).join(' · ')}</small>`,
      '×'+d.qty,`<b>${percent(d.percent)}</b>`,...(countable?[`<span data-odds="${d.percent}">${percent(d.percent)}</span>`]:[])
    ]))).join('')}${countable?'<small>Оценка для независимых побед при базовых шансах. Количество указано за одну победу.</small>':''}</section>`;
}
function sourceList(item){
  const places=new Map();
  for(const d of origins.get(item)??[])add(places,d.p.id,d);
  const found=Array.from(places,([id,entries])=>{
    const chances=entries.map(d=>(d.mode?d.mode.split(' · ')[0]+' ':'')+percent(d.percent));
    return tag(id)+' <b>'+chances.join(' · ')+'</b>';
  });
  if(makes.has(item))found.unshift(tag('item-'+item,'Рецепт'));
  if(byItem(item).sections.length)found.unshift(tag('item-'+item,'Где найти'));
  if(found.length<=3)return found.join('<br>');
  return found.slice(0,2).join('<br>')+`<details><summary>Ещё ${found.length-2}</summary>${found.slice(2).join('<br>')}</details>`;
}
function formula(r){
  return `<section class="recipe" id="${r.id}"><div class="eyebrow">${esc(r.title??'Изготовление')}</div>
    <h3>${esc(byItem(r.output.item).title)}</h3><div class="recipe-head"><span>${r.id} · ${r.station?tag('item-'+r.station):'Вручную'}</span><label class="qty">Повторов <input type="number" value="1" min="1" max="999"></label></div>
    <p>${esc(r.hint)}. За один раз получится ×${r.output.count}.</p>
    ${r.previous?`<p>Нужно иметь ${tag('item-'+r.previous)}. Инструмент сохранится.</p>`:''}
    ${table(['Ингредиент','Нужно','Где взять'],r.inputs.map(i=>{
      return [tag('item-'+i.item),`<b data-qty="${i.count}">×${i.count}</b>`,sourceList(i.item)];
    }))}
    <p>Итого ${tag('item-'+r.output.item)} <b data-qty="${r.output.count}">×${r.output.count}</b>
    ${(r.returns??[]).map(i=>` · Вернётся ${tag('item-'+i.item)} <b data-qty="${i.count}">×${i.count}</b>`).join('')}</p></section>`;
}
function article(p){
  if(!p){
    reader.innerHTML=wikiTop()+'<h2>Статья не найдена</h2><a class="textlink" href="#wiki">Перейти к списку статей</a>';
    bindSearch();return;
  }
  const recipeLink=r=>tag('item-'+r.output.item,r.title??byItem(r.output.item).title).replace('">','?recipe='+r.id+'">');
  const uses=(used.get(p.item)??[]).map(recipeLink);
  const stationRecipes=recipes.filter(r=>r.station&&r.station===p.item);
  const related=new Set(p.related);
  for(const id of ({portals:['portal-colors','dungeon-trails','dungeon-obstacles','mini-bosses','bosses','finale'],'portal-colors':['portals','mini-bosses','bosses'],workshop:['ores','metals','trees'],first:['controls'],levels:['exploration-progress']})[p.id]??[])related.add(id);
  if(p.zone&&p.id!=='zone-'+p.zone)related.add('zone-'+p.zone);
  const local=p.category==='Биомы'?pages.filter(q=>q.zone===p.zone&&['Противники','Сундуки'].includes(q.category)):[];
  const map=['Путеводитель','Биомы','Подземелья','Мини-боссы','Боссы','Сундуки'].includes(p.category);
  reader.innerHTML=wikiTop()+`<article>
    <div class="article-top"><a class="eyebrow" href="#wiki?cat=${encodeURIComponent(p.category)}">${p.category}</a>
    <button class="round" id="bookmark" aria-label="В избранное" title="В избранное" aria-pressed="${favorites.has(p.id)}">${svg('star')}</button>
    <button class="round" id="share" aria-label="Скопировать ссылку" title="Скопировать ссылку">${svg('link')}</button></div>
    <div class="heading">${p.icon?art(p.id):''}<div><h2>${esc(p.title)}</h2>${p.zone&&p.category!=='Биомы'?tag('zone-'+p.zone):''}${p.lead?`<p>${esc(p.lead)}</p>`:''}</div></div>
    ${map?mapLink:''}
    ${p.id==='portal-colors'?`<div class="colors">${['green','blue','purple','gold','red','black'].map((k,i)=>`<figure>${art(k)}<figcaption>${['Зелёный','Синий','Фиолетовый','Золотой','Красный','Чёрный'][i]}</figcaption></figure>`).join('')}</div>`:''}
    ${dropTable(p)}${(makes.get(p.item)??[]).map(formula).join('')}
    ${(p.sections??[]).map(section).join('')}
    ${group('Используется в рецептах',uses)}
    ${group('На этой станции',stationRecipes.map(recipeLink))}
    ${group('Кого встретить и что найти',local.map(q=>tag(q.id)))}
    ${group('Смотри также',[...related].map(k=>tag(k)))}
    <a class="textlink" href="#wiki">${svg('prev')} Все статьи</a></article>`;
  bindSearch();
  $('#bookmark').onclick=function(){
    if(favorites.has(p.id))favorites.delete(p.id);else favorites.add(p.id);
    this.setAttribute('aria-pressed',favorites.has(p.id));
    try{localStorage.setItem('foxlight.favorites',JSON.stringify([...favorites]))}catch{}
  };
  $('#share').onclick=async function(){
    // A file URL contains the computer's private directory, including its user name.
    const url=location.protocol==='file:'?'index.html'+location.hash:location.origin+location.pathname+location.hash;
    try{
      await navigator.clipboard.writeText(url);
      this.textContent='✓';setTimeout(()=>this.innerHTML=svg('link'),1500);
    }catch{window.prompt('Скопируй ссылку',url)}
  };
  reader.querySelectorAll('.qty input').forEach(input=>{
    input.oninput=()=>{
      const n=Math.max(1,Math.min(Math.trunc(input.value)||1,999));
      input.closest('section').querySelectorAll('[data-qty]').forEach(el=>el.textContent='×'+el.dataset.qty*n);
      reader.querySelectorAll('[data-odds]').forEach(el=>{
        const chance=Number(el.dataset.odds);
        const result=(1-(1-chance/100)**n)*100;
        el.textContent=chance<100&&result>=99.995?'>99,99%':percent(result);
      });
    };
    input.onchange=()=>{input.value=Math.max(1,Math.min(Math.trunc(input.value)||1,999));input.oninput()};
  });
}
