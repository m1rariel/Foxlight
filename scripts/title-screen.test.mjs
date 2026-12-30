import assert from 'node:assert/strict';
import test from 'node:test';
import { text } from '../game/type.js';
import { Screen, c, mix } from '../game/art.js';
import { combatOptions } from '../game/combat-options.js';
import { titlePanel } from '../game/ui.js';
import { interfaceLayer } from '../game/ui-scale.js';
import { drawTitle } from '../game/title-screen.js';
import { drawHero, drawPortrait } from '../game/hero.js';
import { characters } from '../game/characters.js';
import { presets } from '../game/difficulty.js';

const worlds = Array.from({length:10},(_,i)=>({name:`Мир ${i}`,detail:'Лис · Малый мир · Обычный режим',disabled:i===5}));
function render(options={},w=512,h=288,time=0) {
  const b = new Screen(w,h);
  const app = {mode:'title',px:-1,py:-1,selectedCharacter:0,worldSize:'small',rules:presets[1],worlds,...options};
  drawTitle(b,app,time);
  return {b,app,ids:app.hits.map(hit=>hit.id)};
}
function geometry(app,b) {
  assert.equal(new Set(app.hits.map(h=>h.id)).size,app.hits.length,'IDs must be unique');
  for(const hit of app.hits) {
    assert.ok(hit.w>0 && hit.h>0,`${hit.id}: positive dimensions`);
    assert.ok(hit.x>=0 && hit.y>=0 && hit.x+hit.w<=b.w && hit.y+hit.h<=b.h,`${hit.id}: within surface`);
    for(const other of app.hits) {
      if(other===hit)continue;
      const overlaps=hit.x<other.x+other.w && hit.x+hit.w>other.x && hit.y<other.y+other.h && hit.y+hit.h>other.y;
      assert.equal(overlaps,false,`${hit.id} overlaps ${other.id}`);
    }
  }
  assert.ok(b.data.every(pixel=>(pixel>>>24)===255),'Every pixel is painted opaque');
}

test('title controls expose continue only for a named world',()=>{
  assert.deepEqual(render().ids,['library','create','settings']);
  assert.deepEqual(render({lastName:'   '}).ids,['library','create','settings']);
  assert.deepEqual(render({lastName:'Долина'}).ids,['continue','library','create','settings']);
});

test('all screens keep their controls separate and inside minimum and wider surfaces',()=>{
  for(const [w,h] of [[512,288],[640,360],[1024,576]]) {
    for(const mode of ['title','library','setup','settings']) {
      const {b,app}=render({mode,lastName:'Долина',page:1,error:'Не удалось сохранить мир'},w,h);
      geometry(app,b);
    }
  }
});

test('library uses absolute indices and removes disabled or unavailable actions',()=>{
  assert.deepEqual(render({mode:'library'}).ids,['open:0','open:1','open:2','open:3','next','back','create']);
  assert.deepEqual(render({mode:'library',page:1}).ids,['open:4','open:6','open:7','prev','next','back','create']);
  assert.deepEqual(render({mode:'library',page:2}).ids,['open:8','open:9','prev','back','create']);
  assert.deepEqual(render({mode:'library',worlds:[]}).ids,['back','create']);
  assert.deepEqual(render({mode:'library',page:100}).ids,render({mode:'library',page:2}).ids);
  assert.deepEqual(render({mode:'library',page:-1}).ids,render({mode:'library',page:0}).ids);
});

test('library accepts a sparse list with only the visible page loaded',()=>{
  const sparse = new Array(11);
  sparse[8]={name:'Восьмой',detail:'Лис'};
  sparse[9]={name:'Девятый',detail:'Кот',disabled:true};
  sparse[10]={name:'Десятый',detail:'Волк'};
  assert.deepEqual(render({mode:'library',worlds:sparse,page:2}).ids,['open:8','open:10','prev','back','create']);
});

test('setup exposes each input, hero, mode and the abilities viewer',()=>{
  const expected=['name','seed','random','size:small','size:medium','size:large','difficulty','hero:0','hero:1','hero:2','hero:3','hero:4','abilities','back','training','launch'];
  for(let selectedCharacter=0;selectedCharacter<5;selectedCharacter++) {
    const {app,b,ids}=render({mode:'setup',selectedCharacter,name:'Очень длинное название мира',seedText:'123456789012345678901234567890',field:'name'});
    assert.deepEqual(ids,expected);
    geometry(app,b);
  }
  assert.notDeepEqual(render({mode:'setup',rules:presets[0]}).b.data,render({mode:'setup',rules:presets[3]}).b.data);
});

test('settings expose native controls and renderer replaces stale hit maps',()=>{
  const {app}=render({mode:'settings',hits:[{id:'stale'}],scale:90,weather:true,mute:true});
  assert.deepEqual(app.hits.map(h=>h.id),['scale','weather','mute','combat','fullscreen','back','font']);
  app.mode='title';
  drawTitle(new Screen(),app,0);
  assert.deepEqual(app.hits.map(h=>h.id),['library','create','settings']);
});

test('keyboard focus and pointer hover both visibly highlight title actions',()=>{
  const normal=render();
  const focused=render({focus:'library'});
  assert.notDeepEqual(focused.b.data,normal.b.data);
  const hit=normal.app.hits.find(h=>h.id==='library');
  const hovered=render({px:hit.x+2,py:hit.y+2});
  assert.deepEqual(hovered.b.data,focused.b.data);
  assert.deepEqual(hovered.app.hits,normal.app.hits);
});

test('scenery is deterministic, animated, and does not change hit geometry',()=>{
  const first=render({},512,288,0), again=render({},512,288,0), later=render({},512,288,1);
  assert.deepEqual(first.b.data,again.b.data);
  assert.notDeepEqual(first.b.data,later.b.data);
  assert.deepEqual(first.app.hits,later.app.hits);
  assert.deepEqual(render({},512,288,NaN).b.data,first.b.data);
});

test('#274 · the same backdrop survives animation and menu changes and is rebuilt on resize',()=>{
  const app={mode:'title',px:-1,py:-1,worlds,selectedCharacter:0,worldSize:'small',rules:presets[1]};
  for(const [w,h] of [[512,288],[713,355],[512,288]]){
    const b=new Screen(w,h);
    let polygons=0;
    const poly=b.poly.bind(b);
    b.poly=(...args)=>{polygons++;poly(...args);};
    app.mode='title';
    drawTitle(b,app,0);
    const first=polygons;
    polygons=0;
    drawTitle(b,app,0);
    assert.ok(polygons<first);
    for(const [i,mode] of ['library','setup','settings','title'].entries()){
      app.mode=mode;
      const t=(i+1)*.7;
      drawTitle(b,app,t);
      const fresh=render({mode},w,h,t);
      assert.ok(Buffer.from(b.bytes).equals(Buffer.from(fresh.b.bytes)),mode);
      assert.deepEqual(app.hits,fresh.app.hits);
    }
  }
});

test('#295 · library and settings are static while world creation keeps its blinking field',()=>{
  for(const [w,h] of [[512,288],[713,355],[640,360]]){
    for(const mode of ['library','settings','setup']){
      const {b,app}=render({mode,field:'name',name:'Север',seedText:'42'},w,h);
      const first=b.data.slice();
      drawTitle(b,app,.75);
      if(mode==='setup')assert.notDeepEqual(b.data,first);
      else assert.deepEqual(b.data,first);
    }
  }
});

test('#300 · a directory failure keeps recovery controls separate from first launch',()=>{
  for(const [w,h] of [[512,288],[800,320],[512,560]]) {
    for(const mode of ['title','library']) {
      const {app,b,ids}=render({mode,libraryUnavailable:true,worlds:[],error:'Не удалось открыть список миров'},w,h);
      geometry(app,b);
      assert.deepEqual(ids,mode==='title'?['library','settings']:['retry','back']);
    }
  }
});

test('#416 · each portrait matches the clipped idle hero, even when reusing the surface',()=>{
  const portrait=new Screen(36,61);
  for(const {id} of characters) for(const time of [0,.5,.61,1.2,3.38,4.7,5.25]) {
    const h={species:id,face:1,grounded:true,vx:0,vy:0,stride:0,tool:5,action:null,charge:0,hurt:0,land:0};
    const expected=new Screen(36,61);
    drawHero(expected,h,16,56,time);
    drawPortrait(portrait,h,time);
    assert.deepEqual(portrait.data,expected.data);
  }
});

test('#303 · animated portraits stay inside their own frame and retain movement',()=>{
  const {b,app}=render({mode:'setup',name:'Север',seedText:'45'});
  const portraits=app.hits.filter(hit=>hit.id.startsWith('hero:'));
  assert.equal(portraits.length,5);
  const first=b.data.slice(),moving=new Set();
  for(let i=0;i<90;i++) {
    drawTitle(b,app,i/30);
    for(const {id,x,y,w,h} of portraits) {
      for(let j=y+2;j<y+h-2;j++) {
        for(const u of [x,x+w-1])assert.equal(b.data[j*b.w+u],first[(y+2)*b.w+u],id);
        if(!moving.has(id))for(let u=x+1;u<x+w-1;u++)
          if(b.data[j*b.w+u]!==first[j*b.w+u])moving.add(id);
      }
    }
  }
  assert.equal(moving.size,5);
});

test('#311 · changing settings keeps the left column fixed and only repaints values',()=>{
  for(const [w,h] of [[512,288],[569,320],[640,360]]){
    const base=render({mode:'settings',scale:100,weather:true,mute:false},w,h);
    const changed=render({mode:'settings',scale:80,weather:false,mute:true},w,h);
    assert.deepEqual(changed.app.hits,base.app.hits);
    for(const {x,y,w:width,h:height} of base.app.hits.slice(0,3)){
      let delta=0;
      for(let j=y;j<y+height;j++)for(let i=x;i<x+width;i++){
        if(base.b.data[j*w+i]===changed.b.data[j*w+i])continue;
        assert.ok(i>=x+width-75 && i<x+width-8);
        delta++;
      }
      assert.ok(delta>0);
    }
  }
});

test('#314 · the logo is painted once per backdrop, with the correct text sampling after a scale change',()=>{
  const overlay=interfaceLayer(),app={mode:'title',px:-1,py:-1};
  for(const [w,h,scale] of [[512,288,80],[576,324,90],[640,360,100]]){
    const b=new Screen(w,h);
    app.scale=scale;
    let blocks=0;
    for(const t of [0,1]){
      overlay(b,app,layer=>{
        assert.deepEqual([layer.w,layer.h],[640,360]);
        const rect=layer.r;
        layer.r=function(x,y,w,h,color){
          if(w===4 && h===4 && color==='1b3439')blocks++;
          rect.call(this,x,y,w,h,color);
        };
        try {drawTitle(layer,app,t);} finally {layer.r=rect;}
      },false);
      if(t===0)assert.ok(blocks>0);
      else assert.equal(blocks,0);
      blocks=0;
      const fresh=new Screen(w,h),state={mode:'title',px:-1,py:-1,scale};
      interfaceLayer()(fresh,state,layer=>drawTitle(layer,state,t),false);
      assert.ok(Buffer.from(b.bytes).equals(Buffer.from(fresh.bytes)));
      assert.deepEqual(app.hits,state.hits);
    }
  }
});

test('#338 · page numbers fit between fixed arrow positions throughout a large catalog',()=>{
  const screen=new Screen(),overlay=interfaceLayer();
  for(const pages of [99,999,1111,2500,9999,99999])for(const scale of [80,90,100]){
    const app={mode:'library',worlds:new Array(4*pages),scale};
    let next;
    for(const page of [0,1,Math.floor(pages/2),pages-2,pages-1]){
      app.page=page;
      app.worlds[page*4]=worlds[0];
      overlay(screen,app,b=>{
        drawTitle(b,app);
        const left=Math.floor((b.w-512)/2)+72;
        const arrow=app.hits.find(h=>h.id==='next');
        if(page===0)next=arrow.x;
        if(pages<1000)assert.equal(next,left+60);
        if(arrow)assert.equal(arrow.x,next);
        const y=Math.floor((b.h-288)/2)+211;
        const label=new Screen(b.w,b.h);
        label.textX=b.textX;label.textY=b.textY;
        text(label,`${page+1} / ${pages}`,(left+next)/2,y,'a4beb9',.5);
        for(let i=(y-1)*b.w;i<(y+10)*b.w;i++)if(label.data[i]){
          assert(i%b.w>=left+3 && i%b.w<next-3);
          assert.equal(b.data[i],label.data[i]);
        }
      },false);
      geometry(app,screen);
      assert(app.hits.some(h=>h.id==='open:'+page*4));
      assert.equal(app.hits.some(h=>h.id==='next'),page<pages-1);
      assert.equal(app.hits.some(h=>h.id==='prev'),page>0);
    }
  }
});

test('#370 · all five ability descriptions clear the panel border and dividers',()=>{
  for(const scale of [80,90,100])for(let selectedCharacter=0;selectedCharacter<5;selectedCharacter++){
    const screen=new Screen(513,291);
    const app={mode:'abilities',selectedCharacter,scale,hits:[]};
    interfaceLayer()(screen,app,b=>{
      titlePanel(b,app);
      const left=Math.floor(b.w/2)-256+38,top=Math.floor((b.h-288)/2);
      for(const [row,color] of [[156,'66485c'],[179,'66485c'],[211,'39283b'],[212,'523143'],[213,'231a32']]){
        const start=(top+row)*b.w+left;
        assert.ok(b.data.subarray(start,start+436).every(pixel=>pixel===c(color)),[scale,selectedCharacter,row].join(' '));
      }
      if(selectedCharacter===1 || selectedCharacter===4){
        const start=(top+201)*b.w+left;
        assert.ok(b.data.subarray(start,start+6*b.w).includes(c('fff1c8')));
      }
    },false);
    geometry(app,screen);
  }
});

test('#371 · solid menu panels never shade the whole buffer again',()=>{
  for(const mode of ['abilities','difficulty','combat']){
    const b=new Screen();
    b.shade=()=>assert.fail('unnecessary shade in '+mode);
    titlePanel(b,{mode,selectedCharacter:0,rules:presets[1],combatOptions:combatOptions()});
    const color=mode==='combat'?mix('21182d','150f25',.62):c('21182d');
    assert.equal(b.data[0],color);
    assert.equal(b.data.at(-1),color);
  }
});

test('#396 · conflict overrides preference failures in settings and combat',()=>{
  for(const mode of ['settings','combat'])for(const scale of [100,90,80]){
    function pixels(saveConflict,failed){
      const screen=new Screen();
      const app={mode,scale,saveConflict,combatOptions:combatOptions(),combatSaveError:failed,
        error:failed?'Ошибка записи настроек':'',preferenceWarning:failed?'Сбой записи настроек':''};
      interfaceLayer()(screen,app,b=>mode==='settings'?drawTitle(b,app):titlePanel(b,app),false);
      return Buffer.from(screen.bytes);
    }
    const conflict=pixels(true,false);
    assert.ok(!conflict.equals(pixels(false,false)));
    assert.ok(!conflict.equals(pixels(false,true)));
    assert.ok(conflict.equals(pixels(true,true)));
  }
});

test('#438 · reused creation panel matches a fresh render through edits, animation and warnings',()=>{
  const app={mode:'setup',px:-1,py:-1,name:'Мир 1',seedText:'879',worldSize:'small',
    selectedCharacter:0,rules:presets[1]};
  const layer=interfaceLayer();
  for(const [w,h] of [[512,288],[713,355],[512,288]])for(const scale of [100,90,80]){
    const b=new Screen(w,h);
    app.scale=scale;
    let t=0;
    for(const patch of [
      {},{},{error:'Ошибка записи'},{error:''},{px:280,py:110},{px:281},{px:202},
      {focus:'hero:3'},{selectedCharacter:3},{worldSize:'large'},{rules:presets[3]},
      {field:'name',replace:true},{replace:false},{name:'Лунное озеро'},{},{},{},
      {field:'seed'},{seedText:'812345'},{mode:'title'},{mode:'setup'},{field:''},
    ]){
      Object.assign(app,patch);
      const fresh={...app,backdrop:null,hits:[]}, expected=new Screen(w,h);
      layer(b,app,q=>drawTitle(q,app,t),false);
      interfaceLayer()(expected,fresh,q=>drawTitle(q,fresh,t),false);
      assert.deepEqual(app.hits,fresh.hits);
      assert.ok(Buffer.from(b.bytes).equals(Buffer.from(expected.bytes)),[w,h,scale,t].join('/'));
      t+=.17;
    }
  }
});

test('#468 · title shares a single panel with setup and responds to catalog, focus and errors',()=>{
  for(const scale of [100,90,80]){
    const app={mode:'title',px:-1,py:-1,scale,name:'Мир 1',seedText:'879',worldSize:'small',
      selectedCharacter:0,rules:presets[1]};
    const layer=interfaceLayer(),b=new Screen();
    let t=0,buffer;
    for(const patch of [
      {},{},{lastName:'Тихий берег',lastMark:'00012'},{},{lastMark:'9'.repeat(39)},
      {focus:'continue'},{focus:'',px:365,py:138},{px:366},{px:32},
      {error:'Ошибка чтения'},{error:'',preferenceWarning:'Сбой записи настроек'},
      {preferenceWarning:''},{mode:'setup'},{mode:'title'},{lastName:'Край леса'},
      {libraryUnavailable:true},{},{libraryUnavailable:false,lastMark:null,lastName:''},
    ]){
      Object.assign(app,patch);
      const fresh={...app,backdrop:null,hits:[]},expected=new Screen();
      layer(b,app,q=>drawTitle(q,app,t),false);
      interfaceLayer()(expected,fresh,q=>drawTitle(q,fresh,t),false);
      buffer??=app.backdrop.panel.pixels;
      assert.ok(buffer===app.backdrop.panel.pixels);
      assert.deepEqual(app.hits,fresh.hits);
      assert.ok(Buffer.from(b.bytes).equals(Buffer.from(expected.bytes)),[scale,t].join('/'));
      t+=.23;
    }
  }
});

test('#526 · the title keeps the whole idle fox, including the scarf and tail',()=>{
  const hero={species:'fox',face:1,grounded:true,vx:0,vy:0,stride:0,tool:5,action:null,charge:0,hurt:0,land:0};
  const menu=new Screen(),app={mode:'title',px:-1,py:-1};
  const expected=new Screen(121,109),actual=new Screen(121,109);
  // Capture the moving sprite before the wisps are drawn over it.
  menu.blit=(src,x,y)=>actual.blit(src,x-158+60,y-226+75);
  for(const time of [0,.5,.61,1.2,3.38,4.7,5.25,9.1,13.93]) {
    actual.data.fill(0);
    expected.data.fill(0);
    drawHero(expected,hero,60,75,time);
    drawTitle(menu,app,time);
    assert.deepEqual(actual.data,expected.data);
  }
});

test('#539 · keyboard order matches the visible controls without preparing scenery or portraits',()=>{
  for(const [w,h,scale] of [[512,288,100],[569,320,90],[640,360,80]]){
    for(const state of [
      {mode:'title'},{mode:'title',lastName:'Рассвет',lastMark:'13'},{mode:'title',libraryUnavailable:true},
      {mode:'setup',name:'Дом',seedText:'000123',field:'name',replace:true},
      {mode:'settings',weather:true},{mode:'library',worlds:[]},
      {mode:'library',page:0},{mode:'library',page:1},{mode:'library',page:2},
      {mode:'library',libraryUnavailable:true}
    ]){
      const options={scale,worlds,selectedCharacter:3,worldSize:'medium',rules:presets[2],px:-1,py:-1,...state};
      const layout={...options};
      drawTitle(new Screen(w,h),layout,0,true);
      assert.equal(layout.backdrop,undefined);
      assert.deepEqual(layout.hits,render(options,w,h).app.hits);
    }
  }
});
