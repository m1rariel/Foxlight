import { floor, mix, surface } from './art.js';
import { text, width } from './type.js';
import { itemName } from './inventory.js';
import { packItem } from './item-art.js';
import { recipeSilhouette } from './discovery-art.js';
import { recipeHint } from './recipe-discovery.js';
import { linkedRecipe, recipePageEntries } from './recipe-book.js';
import { stationNames } from './workshop.js';
import { RECIPES } from './craft.js';

const cream='fff1c8', gold='ffcb62', tan='d8b7a0', mint='a4e6cc', rose='ff9fb7';
const plum='21192e', line='634359';
const stations = new Map(Object.entries(stationNames).map(([item,name])=>[name,item]));
const landscapes = new Map();
const portraits = new Map();

// Balance long clues across two lines without leaving a short preposition behind.
function clueLines(hint, limit) {
  const total=width(hint);
  if (total<=limit) return [hint];
  let split=0, best=Infinity;
  for (let i=hint.indexOf(' ');i>=0;i=hint.indexOf(' ',i+1)) {
    const first=hint.slice(0,i), second=hint.slice(i+1);
    const a=width(first), b=width(second);
    if (a>limit) break;
    if (b>limit) continue;
    const score=Math.abs(a-total/2)+(/(?:^| )\S{1,2}$/.test(first)?total:0);
    if (score<best) { best=score; split=i; }
  }
  return split ? [hint.slice(0,split),hint.slice(split+1)] : [hint];
}

// Two panel widths, one when the backpack replaces the index.
function landscape(w) {
  if (landscapes.has(w)) return landscapes.get(w);
  const scene = surface(w,54,b=>{
    for (let y=0;y<54;y+=2) b.r(0,y,w,2,mix('412b53','f39560',y/54));
    const mid=floor(w/2);
    b.oval(mid,40,44,32,'e98664');
    b.oval(mid,40,34,27,'ffb963');
    b.oval(mid,40,27,23,'ffe098');
    for(let i=0;i<32;i++) b.p((i*73+11)%w, (i*i*3+5*i+2)%29,'ffe4a1');
    for (const flip of [false,true]) {
      const px = n => flip ? w-1-n : n;
      for(let x=0;x<=mid;x+=3) {
        const y=25+floor(21*x/mid+4*Math.sin(x/11));
        b.r(flip?px(x)-2:x,y,3,54-y,'85465a');
      }
      for(const [x,h] of [[5,49],[19,31],[33,39],[50,22],[64,29],[79,17]]) {
        const cx=px(x);
        b.r(cx-1,54-h,3,h,'2c2039');
        for(let j=0;j<h-4;j+=2) {
          const r=floor(j*.19+(j%10)*.47);
          b.r(cx-r,54-h+j,2*r+1,2,'2c2039');
        }
      }
    }
    b.r(0,49,w,5,plum);
    b.r(mid-37,46,74,4,plum);
    b.r(mid-36,46,72,1,'ffcb83');
  });
  landscapes.set(w,scene);
  return scene;
}

function portrait(item) {
  if (!portraits.has(item)) {
    const src=surface(20,20,b=>packItem(b,10,10,item));
    const large=surface(60,60,b=>{
      for(let j=0;j<src.data.length;j++) if(src.data[j])
        b.r(j%20*3,floor(j/20)*3,3,3,src.data[j]);
    });
    portraits.set(item,large);
  }
  return portraits.get(item);
}

function fit(value, pixels) {
  if (width(value)<=pixels) return value;
  while (value && width(value+'...')>pixels) value=value.slice(0,-1);
  return value+'...';
}

// The index shows only the clue. Selecting the row always opens its full text.
function cluePreview(id) {
  const hint=recipeHint(id).replace(/^Найди материал · /,'Материал · ');
  if (width(hint)<=132) return hint;
  let end=hint.lastIndexOf(' ');
  while (end>0 && width(hint.slice(0,end)+'…')>132) end=hint.lastIndexOf(' ',end-1);
  return end>0 ? hint.slice(0,end).replace(/ ·$/,'')+'…' : fit(hint,132);
}

function controls(b,app,button,x,y) {
  const query=app.recipeQuery || '';
  // The longest 22-character query needs 131 pixels plus its shadow.
  const search=button(b,app,'recipes:search',x+138,y+10,query?144:168,23,'thin');
  text(b,fit(query || (app.recipeTyping?'Введите название':'Поиск рецепта'),132),x+144,y+18,
    app.recipeTyping?gold:query?search:tan);
  if(app.recipeTyping) b.r(x+142,y+29,query?136:160,1,gold);
  if(query) {
    const clear=button(b,app,'recipes:clear',x+284,y+10,22,23,'thin');
    text(b,'X',x+295,y+18,clear,0.5);
  }
  const filters=app.selectedStation ? [['all','Все',40],['ready','Доступные',75]] :
    [['all','Все',40],['hand','Вручную',58],['bench','Верстак',58],['ready','Доступные',74]];
  let left=x+12;
  for(const [id,label,w] of filters) {
    const active=(app.recipeFilter ?? 'all')===id;
    const color=button(b,app,'recipes:'+id,left,y+38,w,18,active?'thin':'plain');
    text(b,label,left+w/2,y+43,active?gold:color,0.5);
    if(active) b.r(left+4,y+54,w-8,1,gold);
    left+=w+3;
  }
  const station=button(b,app,'recipes:stations',left,y+38,x+389-left,18,'thin');
  text(b,(app.selectedStation || 'Все станции')+' >',(left+x+389)/2,y+43,app.stationMenu?gold:station,0.5);
  const bag=button(b,app,'recipes:bag',x+393,y+38,91,18,'thin');
  text(b,app.recipeBag?'< Рецепты':'Мой рюкзак',x+439,y+43,bag,0.5);
}

function indexPanel(b,g,app,button,x,y,{entries,current,page,pages}) {
  if(app.stationMenu) {
    for(const [i,name] of ['Все станции',...stations.keys()].entries()) {
      const top=y+61+i*18;
      const active=(app.selectedStation || 'Все станции')===name;
      const color=button(b,app,'station:'+i,x+12,top,168,17,active?'thin':'plain');
      text(b,name,x+18,top+5,active?gold:color);
    }
    return;
  }
  for(const [i,info] of entries.entries()) {
    const {recipe,known,ready}=info;
    const top=y+61+i*29;
    const hover=button(b,app,'recipe:'+recipe.id,x+12,top,168,28,'plain')===gold;
    b.r(x+12,top,168,28,info===current?'573747':hover?'412e46':plum);
    if(info===current) b.r(x+12,top,2,28,gold);
    if(!known) {
      text(b,'?',x+27,top+10,info===current?gold:tan,0.5);
      text(b,cluePreview(recipe.id),x+41,top+10,info===current?gold:hover?cream:tan);
      continue;
    }
    packItem(b,x+27,top+14,recipe.output.item);
    const fresh=g.newRecipes?.has(recipe.id);
    // Each page is grouped by station. The detail pane keeps the exact requirement.
    const heading=!app.selectedStation && (!i || entries[i-1].recipe.station!==recipe.station);
    text(b,fit(recipe.title ?? itemName(recipe.output.item),124),x+41,top+(heading || fresh?5:10),info===current?gold:cream);
    if(heading) text(b,recipe.station || 'Вручную',x+41,top+16,tan);
    if(fresh) text(b,'Нов',x+165,top+16,gold,1);
    if(ready) {
      b.r(x+168,top+14,2,3,mint);
      b.r(x+170,top+16,2,2,mint);
      for(let d=0;d<5;d++) b.r(x+171+d,top+15-d,2,2,mint);
    }
  }
  if(page>0) text(b,'<',x+32,y+252,button(b,app,'recipes:prev',x+12,y+245,40,20,'thin'),0.5);
  text(b,(page+1)+' / '+pages,x+96,y+252,tan,0.5);
  if(page+1<pages) text(b,'>',x+160,y+252,button(b,app,'recipes:next',x+140,y+245,40,20,'thin'),0.5);
}

function bagPanel(b,g,app,button,paintCell,remainingStack,x,y) {
  const cells=g.pack.cells;
  let hint;
  for(const [slot,source] of cells.entries()) {
    const cx=x+12+slot%10*24, cy=y+65+floor(slot/10)*28;
    const hover=button(b,app,'craftCell:'+slot,cx,cy,21,26,'plain')===gold;
    const selection=app.packSelection;
    const active=selection?.chestId===undefined && selection?.slot===slot;
    if(hover && source) hint=itemName(source.item)+' · '+source.count;
    paintCell(b,cx,cy,21,26,remainingStack(source,active?selection:null),hover,active);
  }
  text(b,hint || 'Рюкзак · '+cells.filter(Boolean).length+' / '+cells.length,x+14,y+252,tan);
}

function ingredients(b,g,app,button,info,x,y,w) {
  const {recipe,costs,stationReady}=info;
  const station=stations.get(recipe.station);
  const link=linkedRecipe(g,info,station);
  const tag=station ? (stationReady?'Рядом · ':'Подойди к станции · ')+recipe.station : 'Вручную';
  const hover=link && button(b,app,'link:'+station,x,y+135,w,15,'plain')===gold;
  text(b,tag+(link?' >':''),x+w/2,y+139,hover?gold:stationReady?mint:rose,0.5);
  for (const [i,cost] of costs.entries()) {
    const top=y+151+i*23;
    const target=linkedRecipe(g,info,cost.item);
    const hot=target && button(b,app,'link:'+cost.item,x,top,w,22,'plain')===gold;
    b.r(x,top,w,22,hot?'553649':'291f32');
    packItem(b,x+11,top+11,cost.item);
    const pack=cost.have-cost.nearby;
    const sources=[pack && 'Рюкзак '+pack,cost.nearby && 'Сундуки '+cost.nearby].filter(Boolean).join(' · ');
    const labelY=top+(sources || target?2:7);
    text(b,itemName(cost.item),x+24,labelY,cream);
    if(sources) text(b,sources,x+24,top+13,tan);
    text(b,cost.have+' / '+cost.count,x+w-8,labelY,cost.missing?rose:mint,1);
    if(target) text(b,width(sources)+width('Рецепт >')<=w-36?'Рецепт >':'>',x+w-8,top+13,gold,1);
  }
}

function actions(b,app,button,info,x,y,w) {
  const {recipe,ready,kits,costs,stationReady}=info;
  const item=recipe.output.item;
  const legacy=item==='workbench'?'Workbench':item==='chest'?'Chest':null;
  const suffix=legacy || ':'+recipe.id;
  const canPlace=legacy || Object.hasOwn(stationNames,item);
  if (info.maxBatch > 1) {
    const left = x + floor((w-204)/2);
    text(b,'Порции',left,y+206,tan);
    for (let n=1;n<=info.maxBatch;n++) {
      const bx = left+46+(n-1)*32;
      const color = button(b,app,'batch:'+n,bx,y+200,29,18,'thin');
      if (n===info.batches) b.r(bx+2,y+216,25,2,gold);
      text(b,n,bx+14,y+206,n===info.batches?gold:color,0.5);
    }
  }
  const shortage=costs.filter(c=>c.missing).map(c=>itemName(c.item)+' '+c.missing);
  const state=app.packSelection?'На курсоре есть предмет':
    info.missingTool?info.missingTool:
    shortage.length?'Не хватает · '+shortage.join(', '):
    !stationReady?'':
    !ready?'Нет места в рюкзаке':'Можно создать';
  if(app.packHint || state)
    text(b,fit(app.packHint || state,w-4),x+w/2,y+226,app.packHint?cream:ready&&!app.packSelection?mint:rose,0.5);
  if (!ready && info.batches===1 && app.recipeFilter==='ready') {
    const color=button(b,app,'recipes:reveal',x,y+244,w,21,'thin');
    text(b,'Показать в списке всех рецептов',x+w/2,y+251,color,0.5);
    return;
  }
  const size=canPlace?floor((w-4)/2):w;
  const hot=button(b,app,'make'+suffix,x,y+244,size,21,'plain')===gold;
  const active=ready&&!app.packSelection;
  b.r(x,y+244,size,21,active?(hot?'ffdc87':gold):'523b4b');
  b.r(x,y+263,size,2,active?'a85d39':line);
  const returned=recipe.returns?.find(part=>part.item==='bucket');
  const label='Создать · '+recipe.output.count+(returned?' · Вернётся ведро ×'+returned.count:'');
  text(b,label,x+size/2,y+251,active?plum:tan,0.5,1,0);
  if(canPlace) {
    const color=button(b,app,'place'+suffix,x+size+4,y+244,size,21,'thin');
    text(b,'Установить · '+kits,x+size+4+size/2,y+251,kits&&!app.packSelection?color:tan,0.5);
  }
}

export function workshop(b,g,app,button,paintCell,remainingStack,x,y) {
  const page=recipePageEntries(g,app);
  const info=page.current;
  controls(b,app,button,x,y);
  if(app.recipeBag) bagPanel(b,g,app,button,paintCell,remainingStack,x,y);
  else indexPanel(b,g,app,button,x,y,page);
  const left=x+(app.recipeBag?262:192), w=x+484-left, mid=left+w/2;
  b.r(left-6,y+61,1,204,line);
  b.blit(landscape(w),left,y+61);
  if(app.recipeTrail?.length) {
    const previous=RECIPES.find(r=>r.id===app.recipeTrail.at(-1).recipeId);
    const size=floor(w/2)-32;
    const color=button(b,app,'recipes:back',left+3,y+64,size,18,'thin');
    text(b,fit('< '+itemName(previous.output.item),size-6),left+6,y+69,color);
  }
  if(!info) {
    text(b,'Нет подходящих рецептов',mid,y+153,cream,0.5);
    text(b,'Измени поиск или фильтр',mid,y+169,tan,0.5);
    if(app.packHint) text(b,fit(app.packHint,w),mid,y+226,cream,0.5);
    return;
  }
  const {recipe,known}=info;
  const item=recipe.output.item;
  if(!known) {
    recipeSilhouette(b,mid,y+88,item);
    text(b,'?',mid,y+81,cream,0.5,2);
    text(b,'Неизвестный рецепт',mid,y+129,gold,0.5,2);
    text(b,'Как открыть',mid,y+166,tan,0.5);
    const lines=clueLines(recipeHint(recipe.id),w-8);
    lines.forEach((s,i)=>text(b,s,mid,y+184+i*12,cream,0.5));
    return;
  }
  b.blit(portrait(item),mid-30,y+57);
  const name=itemName(item);
  const scale=width(name,2)<=w?2:1;
  text(b,name,mid,y+(scale===2?118:122),gold,0.5,scale);
  ingredients(b,g,app,button,info,left,y,w);
  actions(b,app,button,info,left,y,w);
}
