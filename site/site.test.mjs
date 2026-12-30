import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {RECIPES} from '../game/craft.js';
import {gearItems,mimicItems} from '../game/gear.js';
import {rates} from '../game/encounter-rates.js';
import {mobStats} from '../game/mob-ai.js';
import {huntTable} from '../game/hunt-loot.js';
import {treasureRows} from '../game/treasure-table.js';
import {regaliaRows} from '../game/regalia-table.js';
import {anglerRows} from '../game/angler-table.js';
import {catchModes} from '../game/fishing-items.js';
import {stationNames} from '../game/workshop.js';
import {locate} from './atlas.mjs';
import {project,currentTag,releaseLinks,latestDownloads,checkLinks} from './github.mjs';
import {createGame} from '../game/world.js';
import {CELL} from '../game/grid.js';
import {gateId} from '../game/gates.js';
import {GENERATOR_VERSION} from '../game/generator.js';

const load=name=>readFileSync(new URL(name,import.meta.url),'utf8');
const {pages,recipes,portals,notices}=JSON.parse(load('catalog.js').split(' = ').slice(1).join(' = ').trim().slice(0,-1));
const downloads=releaseLinks();
const entries=new Map(pages.map(p=>[p.id,p]));
const get=id=>{assert(entries.has(id),id);return entries.get(id)};
const item=k=>get('item-'+k);

test('Ссылки, статьи, иллюстрации и источники всех предметов',()=>{
  assert.equal(entries.size,pages.length);
  assert.equal(Object.keys(portals).length,6);
  for(const p of pages){
    assert(p.title&&p.category&&p.id,p.id);
    assert(!/undefined|NaN|\[object Object\]/.test(JSON.stringify({...p,icon:null})),p.id);
    if(p.icon)assert.match(p.icon,/^data:image\/png;base64,iVBOR/);
    for(const id of p.related??[])get(id);
    for(const d of p.drops??[]){
      item(d.item);
      assert(d.qty&&d.percent>0&&d.percent<=100,p.id);
    }
    if(p.item)assert(p.sections.length||recipes.some(r=>r.output.item===p.item)||
      pages.some(s=>s.drops?.some(d=>d.item===p.item)),p.id);
  }
  for(const [,url] of load('index.html').matchAll(/(?:src|href)="([^"]+)"/g)){
    if(url.startsWith('#wiki/'))get(url.slice(6));
    if(url.startsWith('https:'))assert([project,project+'/releases',...Object.values(downloads)].includes(url),url);
    else if(!url.startsWith('#'))assert(existsSync(new URL(url,import.meta.url)),url);
  }
});

test('#614 · macOS и Windows в шапке и подвале относятся к одному выпуску GitHub',()=>{
  const html=load('index.html');
  checkLinks(html,downloads);
  assert.throws(()=>checkLinks(html.replace(downloads.macos,downloads.windows)));
  assert.throws(()=>checkLinks(html.replace(downloads.windows,'../outputs/Foxlight-Windows-x64.zip')));
  const release=(tag,day,extra={})=>({tag_name:tag,published_at:'2026-12-'+day+'T10:00:00Z',
    assets:['Foxlight-macOS.zip','Foxlight-Windows-x64.zip'].map(name=>({name,state:'uploaded',size:1024,
      browser_download_url:project+'/releases/download/'+tag+'/'+name})),...extra});
  const current=release(currentTag,29,{prerelease:true});
  assert.deepEqual(latestDownloads([release('old',22),release('draft',31,{draft:true}),
    release('empty',30,{assets:[]}),current]),downloads);
  assert.throws(()=>latestDownloads([]));
  for(const damaged of ['missing','empty','incomplete','spoof']) {
    const bad=release('new',30), asset=bad.assets[0];
    if(damaged==='missing')bad.assets.shift();
    if(damaged==='empty')asset.size=0;
    if(damaged==='incomplete')asset.state='starter';
    if(damaged==='spoof')asset.browser_download_url='https://example.com/archive.zip';
    assert.throws(()=>latestDownloads([current,bad]),damaged);
  }
});

test('Документы, авторство, лицензии и переходы к отдельным разделам',()=>{
  const html=load('index.html');
  const {infoPages:pages,infoLinks:links}=runInNewContext(load('info.js')+'\n({infoPages,infoLinks})');
  assert.deepEqual(Object.keys(pages),['terms','privacy','credits']);
  const sections=new Set();
  for(const [id,p] of Object.entries(pages)){
    assert(html.includes('href="#'+id+'">'+p.label+'</a>'));
    assert(p.lead&&p.sections.length>=3);
    for(const [part,title,...body] of p.sections){
      assert.match(part,/^[a-z-]+$/);
      assert(title&&body.length&&body.every(s=>typeof s==='string'&&s.length));
      assert(!sections.has(id+'/'+part));
      sections.add(id+'/'+part);
    }
  }
  for(const [source,list] of Object.entries(links)){
    assert(sections.has(source),source);
    for(const [href,label] of list){
      assert(label);
      if(href.startsWith('#wiki/'))get(href.slice(6));
      else if(href.startsWith('#'))assert(['#wiki','#atlas'].includes(href)||
          Object.hasOwn(pages,href.slice(1))||sections.has(href.slice(1)),href);
      else if(href.startsWith('https:'))assert(href==='https://www.cloudflare.com/privacypolicy/'||['github.com','docs.github.com'].includes(new URL(href).hostname));
      else assert(existsSync(new URL(href,import.meta.url)),href);
    }
  }
  assert(html.includes('© 2026 Команда Foxlight'));
  assert.deepEqual(notices,[load('../pixelfx/LICENSE'),load('../pixelfx/NOTICE.md')]);
  for(const font of ['manrope','cormorantgaramond']){
    const file='fonts/'+font+'-OFL.txt';
    assert(load('info.js').includes(file));
    assert.match(load(file),/SIL Open Font License, Version 1\.1/);
  }
});

test('Статистика и сбои остаются двумя добровольными целями с разными сроками',()=>{
  const {privacy}=runInNewContext(load('info.js')+'\ninfoPages');
  const body=id=>privacy.sections.find(s=>s[0]===id).slice(2).join(' ');
  assert.match(body('website'),/Cloudflare Pages/);
  assert.match(privacy.lead,/не отправляет/);
  assert.match(body('choice'),/по умолчанию обе функции выключены/);
  assert.match(body('choice'),/Настройки» → «Конфиденциальность/);
  assert.match(body('choice'),/Старые записи автоматически не отправятся/);
  assert.match(body('processing'),/diagnostics-v1\.json/);
  assert.match(body('processing'),/foxlight\.diagnostics\.v1/);
  assert.match(body('processing'),/квитанци/);
  assert.match(body('choice'),/отозвать отдельно/);
  assert.match(body('choice'),/Время согласия хранится на устройстве до его отзыва/);
  assert.match(body('statistics'),/до 90 дней/);
  assert.match(body('crashes'),/до 30 дней/);
  assert.match(body('browser'),/foxlight\.favorites/);
  assert.match(body('browser'),/foxlight\.motion/);
  assert.match(body('coop'),/шифрования нет/);
  assert.match(body('coop'),/зерно, размер карты и версия генератора/);
  assert.match(body('coop'),/названия сундуков/);
  assert.match(load('index.html'),/name="referrer" content="no-referrer"/);
  assert.match(load('index.html'),/connect-src 'none'/);
  assert.doesNotMatch(load('info.js'),/Локальная версия|из папки проекта|открытии с диска|file:\/\//i);
  const saves=JSON.stringify(get('saves'));
  for(const token of ['Application Support','APPDATA','foxlight.coop.v1','coop-v1.json'])assert(saves.includes(token));
});

test('Очистка данных требует подтверждения и оставляет посторонние записи',()=>{
  const nodes={'#clear-settings':{textContent:'Удалить',focus(){}},'#cancel-clear':{hidden:true},'.data-status':{}};
  const keys=new Set(['foxlight.favorites','foxlight.motion','other']);
  const context={ $:s=>nodes[s],favorites:new Set(['first']),motionAllowed:false,motionKey:'foxlight.motion',
    applyMotion(){},localStorage:{removeItem:key=>keys.delete(key)} };
  runInNewContext(load('info.js')+'\nbindClearSettings()',context);
  const press=nodes['#clear-settings'].onclick;
  press();
  assert.equal(keys.size,3);
  nodes['#cancel-clear'].onclick();
  assert.equal(context.favorites.size,1);
  press();
  assert.equal(keys.size,3);
  press();
  assert.deepEqual([...keys],['other']);
  assert.equal(context.favorites.size,0);
  assert.equal(context.motionAllowed,true);
});

test('Каждый рецепт, расход, инструмент, возврат, станция и открытие',()=>{
  assert.equal(recipes.length,RECIPES.length);
  for(const rule of RECIPES){
    const r=recipes.find(r=>r.id===rule.id);
    assert.deepEqual(r.inputs,rule.inputs);
    assert.deepEqual(r.output,rule.output);
    assert.deepEqual(r.returns,rule.returns);
    assert.equal(r.title,rule.title);
    assert.equal(r.previous,gearItems[r.output.item]?.previousTool);
    assert.equal(stationNames[r.station],rule.station);
    assert(r.hint);
    for(const part of [...r.inputs,r.output,...r.returns??[]])item(part.item);
    if(r.previous)item(r.previous);
    if(r.station)item(r.station);
  }
});

test('Все виды противников, их базовые шансы и взаимоисключающие награды',()=>{
  for(const [zone,{weights}] of Object.entries(rates)){
    for(const id of Object.keys(weights)){
      const p=get('mob-'+id);
      assert.equal(p.zone,zone);
      assert(p.sections[0][1].length>40);
      if(id==='mimic'){
        assert.equal(p.drops.length,Object.keys(mimicItems).length);
        assert(p.drops.every(d=>mimicItems[d.item]&&d.percent===100/6));
        continue;
      }
      const table=huntTable(id,mobStats[id]?.heavy);
      if(id==='slime')table.push({item:'spark',percent:100,max:1});
      assert.equal(p.drops.length,table.length);
      for(const row of table){
        const d=p.drops.find(d=>d.item===row.item);
        assert.equal(d.percent,row.percent);
        assert.equal(d.qty,row.max>1?'1–'+row.max:1);
      }
    }
  }
  for(const r of regaliaRows){
    const d=get(r.source).drops;
    assert.deepEqual(d.map(i=>i.item),[r.guaranteed,r.extra,r.part]);
    assert.deepEqual(d.map(i=>i.percent),[100,r.percent,100-r.percent]);
  }
  for(const r of treasureRows){
    const d=get('chest-'+r.id).drops;
    assert.deepEqual(d.map(i=>i.item),[...r.supplies.map(i=>i.item),r.item,r.part]);
    assert.deepEqual(d.map(i=>i.percent),[...r.supplies.map(i=>i.percent),r.percent,100-r.percent]);
  }
});

test('Все рыбные места и три режима ловли',()=>{
  for(const r of anglerRows)for(const mode of catchModes){
    const d=get('fish-'+r.zone).drops.filter(d=>d.mode.startsWith(mode.name));
    const o=r.odds[mode.id];
    assert.deepEqual(d.map(d=>d.percent),[100,o.local,o.ready,o.pieces,o.extra]);
    assert.equal(d[3].qty,o.quantity);
  }
});

test('Карта в браузерной сборке совпадает с игрой, все ссылки и награды валидны',()=>{
  const context={};
  const bundle=load('map.js');
  for(const name of ['LICENSE','NOTICE.md'])assert(bundle.includes(load('../pixelfx/'+name)),name);
  runInNewContext(bundle,context);
  for(const size of ['small','medium','large'])for(const seed of [0,42,999999]){
    const points=JSON.parse(JSON.stringify(context.FoxAtlas.locate(seed,size)));
    assert.deepEqual(points,locate(seed,size));
    const g=createGame(undefined,'fox',{seed,size,generatorVersion:GENERATOR_VERSION});
    assert.equal(points.length,42);
    assert.equal(new Set(points.map(p=>p.link)).size,42);
    for(const portal of g.gates){
      const id=portal.biome?'boss-'+portal.biome:'chest-'+gateId(portal);
      const p=points.find(p=>p.link===id);
      assert.equal(p.dx,Math.round((portal.x-g.h.x)/CELL));
      assert.equal(p.dy,Math.round((portal.y-g.h.y)/CELL));
    }
    for(const p of points){
      const target=get(p.link);
      assert(p.zone&&p.name&&p.hint);
      if(p.kind==='Маяк')continue;
      assert(p.loot.length);
      for(const {item,count} of p.loot)assert(count>0&&target.drops.some(d=>d.item===item));
    }
  }
});
