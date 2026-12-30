import { createGuide } from './guide.js';
import { cooperative } from './coop.js';
import { Screen } from './art.js';
import { characterFor, characters } from './characters.js';
import { combatOptions, combatRows } from './combat-options.js';
import { rulesFor, presets, changeRule } from './difficulty.js';
import { worldDifficulty, respawnLabel } from './difficulty-ui.js';
import { GENERATOR_VERSION, supportedMap } from './generator.js';
import { renderer } from './render.js';
import { parseWorld, session } from './session.js';
import { drawTitle, drawMenuFocus, drawMenuWarning } from './title-screen.js';
import { titlePanel, includes } from './ui.js';
import { interfaceLayer } from './ui-scale.js';
import { createGame, snapshot, supportsGrid, readableProgress } from './world.js';

const valley='foxlight.valley.v1', world='foxlight.world.v2', last='foxlight.last.v1';
const settings='foxlight.settings.v1', mute=valley+'.mute', combat='foxlight.combat.v1';
const sizes={small:'Малый',medium:'Средний',large:'Большой'};
const slotPattern=/^foxlight\.slot\.[a-f0-9]{32}$/;
// Old saves predate hero selection. A library slot always has an assigned hero.
const validHero=(key,data)=>!slotPattern.test(key)||characters.some(c=>c.id===data?.species);
const scales=[80,85,90,95,100];
const idleMenus=new Set(['library','settings','difficulty','abilities','combat','privacy','privacy-confirm']);
const directoryWarning='Не удалось открыть список миров';
const lastWarning='Мир сохранён. Не удалось запомнить последний выбор';
const seed=()=>String(Math.floor(Math.random()*1000000));
const clean=s=>(typeof s==='string'?s:'').replace(/[^а-яёa-z0-9 .-]/gi,'').slice(0,18);
function worldLabel(key,data) {
  if(key===valley)return 'Лисья долина';
  if(key===world)return 'Прежний мир';
  return clean(data?.worldName).trim()||'Без имени';
}
// Keep only the fixed choices shown at selection time, never a second save.
function worldIdentity(k,data,rules=rulesFor(data.rules)) {
  const map=k===valley?null:data.mapSpec;
  return JSON.stringify([worldLabel(k,data),characterFor(data.species).id,map?.size,map?.seed,map?.generatorVersion,rules]);
}
function slotKey() {
  return 'foxlight.slot.'+Array.from({length:32},()=>Math.floor(Math.random()*16).toString(16)).join('');
}

// Use only the directory listing. Extend ambiguous endings across the
// whole catalog so paging and moving the last played world cannot change them.
function slotMarks(keys) {
  const longer=new Set();
  for(let n=4;n<32;n*=2) {
    const seen=new Map(),duplicates=[];
    for(const key of keys) {
      const mark=key.slice(-n);
      if(seen.has(mark)) {
        if(!longer.has(mark))duplicates.push(seen.get(mark));
        longer.add(mark);
        duplicates.push(key);
      } else seen.set(mark,key);
    }
    if(!duplicates.length)break;
    keys=duplicates;
  }
  return longer;
}

export function launcher({storage,sound,fullscreen,net=globalThis.foxNet,diagnostics}) {
  const scaleLayer=interfaceLayer();
  let active,scene,screen,keys=[],recent,menu=true,origin,pendingCreation;
  let pendingLast, longerMarks, difficultyFrom;
  // Only live game controls apply changes before the preference write succeeds.
  const pendingPreferences=new Map();
  function writePreference(k,value) {
    storage.setItem(k,value);
    pendingPreferences.delete(k);
  }
  function retryPreferences() {
    for(const [k,value] of pendingPreferences) {
      try { writePreference(k,value); } catch { /* Still pending. */ }
    }
  }
  function read(k) { try { return storage.getItem(k); } catch { return null; } }
  function json(k,raw=read(k)) { try { return JSON.parse(raw); } catch { return null; } }
  const prefs=json(settings);
  const app={mode:'title',px:-1,py:-1,hits:[],page:0,worlds:[],error:'',
    hasDiagnostics:!!diagnostics,
    get preferenceWarning(){return pendingPreferences.size?'Сбой записи настроек':'';},
    fontHeight:[7,8,9].includes(prefs?.fontHeight)?prefs.fontHeight:7,
    scale:scales.includes(prefs?.scale)?prefs.scale:100,weather:prefs?.weather!==false,
    mute:read(mute)==='1',combatOptions:combatOptions(json(combat))};
  function persist(k,value) {
    try { writePreference(k,value); return true; }
    catch { app.error='Ошибка записи настроек'; return false; }
  }
  function remember(key) {
    // A preference failure must not mark the world snapshot as unwritten.
    try {
      storage.setItem(last,key);
      pendingLast=null;
      if(app.error===lastWarning)app.error='';
    }
    catch { pendingLast=key; }
  }
  function change(mode) {
    if(mode==='difficulty')difficultyFrom=app.mode;
    app.mode=mode;
    app.focus=app.field='';
    app.error=mode==='title' && app.libraryUnavailable?directoryWarning:'';
    app.combatSaveError=false;
    app.hits=[];
    app.px=app.py=-1;
  }
  function describe(k,raw=read(k)) {
    return describeData(k,parseWorld(raw));
  }
  function describeData(k,data) {
    const name=worldLabel(k,data);
    const compatible=k===valley
      ? data?.version===1 && (data.grid===undefined || supportsGrid(data))
      : data?.version===2 && supportedMap(data.mapSpec) && supportsGrid(data);
    let playable=false;
    // A malformed nested item can throw during validation. Isolate that file
    // just as session loading does, without hiding other cards on the page.
    try { playable=compatible && validHero(k,data) && readableProgress(data); }
    catch { /* Leave this card disabled. */ }
    if(!playable)
      return {name,detail:'Ошибка чтения',disabled:true};
    const hero=characterFor(data.species).name;
    const map=k===valley?null:data.mapSpec;
    const info=map ? (sizes[map.size]??'Мир')+' · '+String(map.seed).slice(0,6) : 'Долина';
    const rules=rulesFor(data.rules);
    const difficulty=worldDifficulty(rules)+' · '+respawnLabel(rules);
    return {name,identity:worldIdentity(k,data,rules),detail:hero+' · '+info+' · '+(data.fallen?'Герой погиб':difficulty),disabled:!!data.fallen};
  }
  function refresh() {
    // Reuse the two legacy existence checks only during this synchronous refresh.
    app.libraryUnavailable=false;
    const legacy=new Map();
    app.worlds=[];
    longerMarks=null;
    try {
      keys=Array.from(storage.slots()).filter(k=>slotPattern.test(k));
      if(app.mode==='library')longerMarks=slotMarks(keys);
      for(const k of [world,valley]) {
        const raw=read(k);
        if(raw) {keys.push(k);legacy.set(k,raw);}
      }
      const preferred=pendingLast||read(last)||read('foxlight.active');
      const position=keys.indexOf(preferred);
      if(position>0) keys.unshift(...keys.splice(position,1));
      recent=null;
      app.lastName='';
      if(app.mode==='library') {
        app.worlds.length=keys.length;
        // The legacy files may be on later pages. Keep only the cards.
        for(const [k,raw] of legacy) app.worlds[keys.indexOf(k)]=describe(k,raw);
      }
      for(const [i,k] of keys.entries()) {
        const card=app.worlds[i]??describe(k,legacy.get(k));
        if(app.mode==='library')app.worlds[i]=card;
        if(!card.disabled) {recent={key:k,card};app.lastName=card.name;break;}
      }
    } catch { keys=[]; app.worlds=[]; recent=null; app.lastName=''; app.libraryUnavailable=true; app.error=directoryWarning; }
    // Resolve the visible suffix once per scan, never on animated title frames.
    app.lastMark=recent ? slotMark(recent.key) : null;
  }
  refresh();
  function slotMark(key) {
    if(!slotPattern.test(key))return null;
    // Direct launches only need one suffix, without indexing the full list.
    let n=4;
    while(n<32) {
      const suffix=key.slice(-n);
      const duplicate=longerMarks ? longerMarks.has(suffix) :
        keys.some(other=>other!==key && other.endsWith(suffix));
      if(!duplicate)break;
      n*=2;
    }
    // Decimal digits keep 8/B and 0/D distinct on the small font.
    // Fixed widths also disambiguate leading zeroes across groups.
    return BigInt('0x'+key.slice(-n)).toString().padStart(Math.ceil(n*Math.log10(16)),'0');
  }
  function showLibrary(page=0,retry=false) {
    const entering=retry || app.mode!=='library';
    if(entering) {
      change('library');
      refresh();
    }
    const next=Math.min(Math.max(0,page),Math.max(0,Math.ceil(keys.length/4)-1));
    if(!entering && next===app.page)return;
    if(!entering)change('library');
    populatePage(next);
  }
  function populatePage(next) {
    app.page=next;
    app.libraryDefault=app.libraryUnavailable?'retry':'create';
    for(let i=next*4;i<Math.min(keys.length,next*4+4);i++) {
      const card=app.worlds[i]??=describe(keys[i]);
      card.mark??=slotMark(keys[i]);
      if(app.libraryDefault==='create' && !card.disabled)app.libraryDefault='open:'+i;
    }
  }
  function leave() {
    sound.enable(false);
    sound.play('music');
    active=null;
    menu=true;
    change('title');
    refresh();
    if(pendingLast && !app.error)app.error=lastWarning;
  }
  function hideMenu() {
    pendingCreation=null;
    menu=false;
    // Leaving the world refreshes the directory before any menu action.
    keys=[];
    recent=null;
    longerMarks=null;
    app.worlds=[];
    screen=null;
    app.backdrop=null;
    app.hits=[];
  }
  function draw(game, state, width, height) {
    return scene(game, state, width, height);
  }
  function open(index,created,preview) {
    // Continue already walks the catalog. Resolve only the requested position.
    const k=keys[index];
    if(!k) return;
    let raw=read(k);
    // Only reuse the generated world after verifying the exact initial write.
    if(created && raw!==created.raw) {
      app.error='Не удалось проверить сохранение мира';
      return;
    }
    const data=parseWorld(raw);
    const target=k===valley?valley:world;
    if(data?.version!==(target===valley?1:2) || !validHero(k,data) || data.fallen) {
      app.error=data?.fallen?'Герой погиб навсегда':'Ошибка чтения мира';
      return;
    }
    // Continue may need to scan slots beyond the last visible card. Reject
    // unreadable candidates before building their terrain and probing storage.
    if(!created && !preview && describeData(k,data).disabled)return;
    if(preview && preview.identity!==worldIdentity(k,data)) {
      // Keep Continue's fallback for unreadable files. A valid replacement
      // needs a new choice, even when there are more playable slots.
      const card=describeData(k,data);
      if(card.disabled) {app.error='Ошибка чтения мира';return;}
      change('library');
      longerMarks??=slotMarks(keys);
      app.worlds.length=keys.length;
      app.worlds[index]=card;
      if(recent?.key===k) {recent.card=card;app.lastName=card.name;}
      populatePage(Math.floor(index/4));
      // Pointer movement clears keyboard focus, but the pending choice
      // stays on this card until another selection or a page change.
      app.libraryDefault='open:'+index;
      app.focus=app.libraryDefault;
      app.error='Мир изменён. Выберите его снова';
      return 'changed';
    }
    // Only the selected file is visible to the simulation. Preferences stay global.
    let folderUnavailable=false;
    const scoped={
      probe() {
        try { storage.probe(); }
        catch(error) { folderUnavailable=true; throw error; }
      },
      getItem(id) {
        if(id===target) return raw ?? storage.getItem(k);
        if(id===world || id===valley || id==='foxlight.active')return null;
        return storage.getItem(id);
      },
      setItem(id,value) {
        if(id===target) {
          // A world file and a preferences file may recover independently.
          try {
            // Native storage compares and publishes under one directory lock.
            // Only a successful write advances this session's expected version.
            if(storage.replaceWorld) {
              const result=storage.replaceWorld(k,raw,value);
              app.saveConflict=result==='changed';
              if(result!=='saved')throw Error('World write refused');
            } else {
              const current=storage.getItem(k);
              app.saveConflict=current!=null && current!==raw;
              if(current!==raw)throw Error('World changed or unavailable');
              storage.setItem(k,value);
            }
            raw=value;
          }
          finally { retryPreferences(); }
          if(pendingLast===k)remember(k);
        } else if(id===mute || id===combat) {
          try { writePreference(id,value); }
          catch(error) { pendingPreferences.set(id,value); throw error; }
        } else throw Error('Wrong world slot');
      },
    };
    const next=session({storage:scoped,sound,fullscreen,draw,initialGame:created?.game,initialSnapshot:data,library:{
      options:app,leave,slotMark:k===recent?.key ? app.lastMark : slotMark(k),
      worldLabel:worldLabel(k,data),worldName:slotPattern.test(k)?data.worldName:null,
      settings(){menu=true; change('settings');}}});
    // The folder is shared by all slots. Retrying it on a different file
    // could start that world instead if write access returned mid-click.
    if(folderUnavailable) {
      app.error='Папка миров недоступна для записи';
      return 'offline';
    }
    if(next.status().mode!=='play' || !next.status().persistence) {
      app.error='Не удалось открыть мир';
      return;
    }
    app.saveConflict=false;
    // A failed probe needs no scenery. Prepare it before timing the first
    // playable frame and reuse it across subsequent world switches.
    // The menu and world never draw simultaneously. Reuse this window’s scale buffer.
    scene??=renderer(scaleLayer);
    active=next;
    hideMenu();
    remember(k);
  }
  function launch() {
    const name=app.name.trim();
    if(!name) {app.error='Введите название мира';return;}
    if(!app.seedText) app.seedText=seed();
    const spec={size:app.worldSize,seed:Number(app.seedText),generatorVersion:GENERATOR_VERSION};
    // The slot may already exist even if its first read or probe failed.
    // Retry that exact file, without retaining its generated map in the menu.
    const request=JSON.stringify([name,spec,app.selectedCharacter,app.rules,app.guideMode]);
    if(pendingCreation?.request===request)return open(keys.indexOf(pendingCreation.key),pendingCreation);
    const game=createGame(undefined,characters[app.selectedCharacter].id,spec,app.rules);
    game.guide=createGuide(null,app.guideMode);
    const k=slotKey();
    let raw;
    try {
      raw=JSON.stringify({...snapshot(game),worldName:name});
      if(!storage.createSlot(k,raw))throw Error();
    } catch { app.error='Мир не сохранён. Повторите попытку';return; }
    keys.unshift(k);
    longerMarks=null;
    pendingCreation={request,key:k,raw};
    open(0,{raw,game});
  }
  function back() {
    if(app.mode==='setup' && pendingCreation) {
      pendingCreation=null;
      if(origin!=='library') {
        change('title');
        refresh();
        return;
      }
    }
    if(app.mode==='settings' && active) {
      active.applySettings();
      hideMenu();
    } else if(app.mode==='setup' && origin==='library') showLibrary(app.page);
    else if(app.mode==='difficulty') change(difficultyFrom);
    else if(app.mode==='abilities') change('setup');
    else if(app.mode==='privacy-confirm')change('privacy');
    else if(app.mode==='combat'||app.mode==='privacy')change('settings');
    else change('title');
  }
  function action(id,step=0) {
    app.error='';
    if(id==='back'||id==='difficulty-close'||id==='combat-back'||id==='create-confirm'||id==='worlds')return back();
    if(id==='continue') {
      // Only Continue can fall back. An explicit selection must never open a
      // different world when its inventory or other nested data is unreadable.
      for(let i=keys.indexOf(recent?.key);i>=0 && i<keys.length;i++) {
        const preview=keys[i]===recent.key?recent.card:undefined;
        const result=open(i,undefined,preview);
        if(result==='changed' || result==='offline' || !menu)return;
      }
      app.error='Нет доступных миров';
      return;
    }
    if(id==='library')return showLibrary();
    if(id==='retry')return showLibrary(0,true);
    if(id==='next'||id==='prev')return showLibrary(app.page+(id==='next'?1:-1));
    if(id.startsWith('open:')) {
      const index=Number(id.slice(5));
      return open(index,undefined,app.worlds[index]);
    }
    if(id==='create') {
      origin=app.mode;
      change('setup');
      Object.assign(app,{name:'Мир '+(keys.length+1),seedText:seed(),selectedCharacter:0,
        rules:rulesFor(),worldSize:'small',guideMode:'novice'});
      return;
    }
    if(id==='name'||id==='seed') {
      app.replace=app.field!==id;
      app.field=id;
      return;
    }
    app.field='';
    if(id==='difficulty'||id==='abilities'||id==='settings'||id==='combat'||id==='privacy')return change(id);
    if(id==='statistics'||id==='crashes') {
      if(!diagnostics.status()[id]) {
        change('privacy-confirm');
        app.purpose=id;
        app.focus='back';
        return;
      }
      // A pending revoke is already off in memory. Its own warning clears
      // when the background retry succeeds, even without another click.
      if(!diagnostics.setConsent(id,false) && diagnostics.status()[id])app.error='Не удалось сохранить выбор';
      app.hits=[];
      app.focus='';
      return;
    }
    if(id==='allow') {
      // Keyboard navigation works before a frame, but consent requires a visible disclosure.
      if(!app.hits.length)return;
      const saved=diagnostics.setConsent(app.purpose,true);
      change('privacy');
      if(!saved)app.error='Не удалось сохранить выбор';
      return;
    }
    if(id==='random')app.seedText=seed();
    if(id.startsWith('hero:'))app.selectedCharacter=Number(id.slice(5));
    if(id.startsWith('character-'))app.selectedCharacter=characters.findIndex(c=>c.id===id.slice(10));
    if(id==='training')app.guideMode=({novice:'standard',standard:'off',off:'novice'})[app.guideMode];
    if(id.startsWith('size:'))app.worldSize=id.slice(5);
    if(id.startsWith('preset-'))app.rules=rulesFor(presets[Number(id.at(-1))]);
    if(id.startsWith('rule-'))app.rules=changeRule(app.rules,id.slice(5));
    if(id==='launch')return launch();
    if(id==='fullscreen')return fullscreen();
    if(id==='mute') {
      if(persist(mute,app.mute?'0':'1'))app.mute=!app.mute;
    }
    if(id==='scale'||id==='weather'||id==='font') {
      const next={scale:app.scale,weather:app.weather,fontHeight:app.fontHeight};
      if(id==='scale') {
        // Click cycles through the original presets. Scrolling fine-tunes them.
        next.scale=step ? Math.min(100,Math.max(80,app.scale+step*5))
          : app.scale>90 ? 90 : app.scale>80 ? 80 : 100;
      }
      else if(id==='font')next.fontHeight=app.fontHeight===9?7:app.fontHeight+1;
      else next.weather=!app.weather;
      if(persist(settings,JSON.stringify(next))) {
        // Only a resize makes the currently displayed buttons unsafe to use.
        if(next.scale!==app.scale)app.hits=[];
        Object.assign(app,next);
      }
    }
    if(id.startsWith('combat-')) {
      const [key,,values]=combatRows.find(([key])=>id==='combat-'+key);
      const options={...app.combatOptions,[key]:values[(values.indexOf(app.combatOptions[key])+1)%values.length]};
      app.combatSaveError=!persist(combat,JSON.stringify(options));
      if(!app.combatSaveError)app.combatOptions=options;
    }
  }
  function paintMenu(b,state,time,layoutOnly=false) {
    if(state.mode==='privacy'||state.mode==='privacy-confirm')state.privacy=diagnostics.status();
    if(['difficulty','combat','abilities'].includes(state.mode)) {
      titlePanel(b,state);
      // Combat has its own status line inside the panel.
      if(state.mode!=='combat')drawMenuWarning(b,state);
    } else drawTitle(b,state,time,layoutOnly);
  }
  // Each panel, page or scale change installs a new empty hit list. Keep
  // its provisional keyboard order separate from the visible mouse targets.
  const pendingTargets=new WeakMap();
  function keyboardTargets() {
    if(app.hits.length)return app.hits;
    const pending=pendingTargets.get(app.hits);
    if(pending)return pending;
    // A key can arrive before AppKit draws the new panel. Use its normal
    // control order without making invisible targets clickable.
    const layout={...app,hits:[]};
    paintMenu(new Screen(),layout,0,true);
    pendingTargets.set(app.hits,layout.hits);
    return layout.hits;
  }
  // Keep Enter on the numbered choice when Tab already focused its row.
  // Leave unrelated controls (including Launch) and the default action alone.
  function chooseNumbered(prefix,value) {
    const id=prefix+value;
    if(app.focus?.startsWith(prefix))app.focus=id;
    return action(id);
  }
  function keyDown(k,chars='',shift=false) {
    if(!menu)return active.keyDown(k,chars);
    if(app.field && k!=='Tab') {
      if(k==='Escape'||k==='Enter'){app.field='';return;}
      if(k==='ArrowRight'){app.replace=false;return;}
      const field=app.field==='seed'?'seedText':'name';
      const input=field==='seedText'?chars.replace(/\D/g,''):clean(chars);
      if(k==='Backspace')app[field]=app.replace?'':app[field].slice(0,-1);
      else if(input)app[field]=((app.replace?'':app[field])+input).slice(0,field==='name'?18:6);
      else return;
      app.replace=false;
      app.error='';
      return;
    }
    if(k==='Escape')return back();
    if(k==='Enter') {
      const defaults={title:app.libraryUnavailable?'library':app.lastName?'continue':'create',setup:'launch',difficulty:'back',abilities:'back',
        library:app.libraryDefault,settings:'back',combat:'back',privacy:'back','privacy-confirm':'back'};
      return action(app.focus||defaults[app.mode]);
    }
    if(/^Digit[1-5]$/.test(k)) {
      const index=Number(k.at(-1))-1;
      if(app.mode==='setup')return chooseNumbered('hero:',index);
      if(app.mode==='abilities')return chooseNumbered('character-',characters[index].id);
    }
    if(app.mode==='combat' && /^Digit[1-8]$/.test(k))return action('combat-'+combatRows[Number(k.at(-1))-1][0]);
    if(app.mode==='difficulty' && /^Digit[1-4]$/.test(k))return chooseNumbered('preset-',Number(k.at(-1))-1);
    if(k==='Tab'||k.startsWith('Arrow')) {
      const targets=keyboardTargets();
      if(!targets.length)return;
      const current=app.field||app.focus;
      app.field='';
      const i=targets.findIndex(h=>h.id===current);
      const step=k==='ArrowUp'||k==='ArrowLeft'||(k==='Tab'&&shift)?-1:1;
      const hit=targets[((i<0 && step<0?0:i)+step+targets.length)%targets.length];
      app.focus=hit.id;
      app.px=app.py=-1;
      return;
    }
    return null;
  }
  function point(x,y,layoutOnly=false) {
    if(!menu)return active.point(x,y);
    if(layoutOnly && app.focus)return;
    app.px=x;app.py=y;app.focus='';
    return app.hits.find(hit=>includes(hit,x,y));
  }
  const base={
    frame(now,w=512,h=288) {
      if(!menu)return active.frame(now,w,h);
      if(screen?.w!==w||screen.h!==h)screen=new Screen(w,h);
      scaleLayer(screen,app,b=>paintMenu(b,app,now/1000),false);
      drawMenuFocus(screen,app);
      return screen.bytes;
    },
    needsTimedFrame:()=>menu ? !idleMenus.has(app.mode)
      : active.needsTimedFrame(),
    status:()=>menu?{mode:app.mode,scale:app.scale,fontHeight:app.fontHeight,weather:app.weather,mute:app.mute,
      ...(active && {persistence:active.status().persistence}),
      combatOptions:app.combatOptions,error:app.error,saveConflict:app.saveConflict}:active.status(),
    point,keyDown,
    movePointer(x,y) {
      // Static menus highlight targets. In-game panels can also follow the cursor.
      if(!menu)return active.movePointer(x,y);
      if(!idleMenus.has(app.mode))return {hit:!!point(x,y),redraw:true};
      const focused=!!app.focus;
      const previous=app.hits.find(hit=>includes(hit,app.px,app.py));
      const current=point(x,y);
      return {hit:!!current,redraw:focused || previous!==current};
    },
    commandEnabled(k) {
      if(!menu)return active.commandEnabled(k);
      // A repeat from a previous field must not clear the new selection.
      return k==='Backspace' && !app.replace &&
        (app.field==='name' && !!app.name || app.field==='seed' && !!app.seedText);
    },
    pointerDown(...args) {
      if(!menu)return active.pointerDown(...args);
      const hit=point(args[1],args[2]);
      if(hit&&!args[3])action(hit.id);
    },
    // Only null tells the Mac host that an event had no effect. In-game
    // release can finish a drag even when it returns false.
    release(...args) {return menu ? null : active.release(...args);},
    wheel(d) {
      if(!menu)return active.wheel(d);
      if(app.mode==='settings' && d && app.hits.some(h=>h.id==='scale' && includes(h,app.px,app.py))) {
        return action('scale',-Math.sign(d));
      }
      if(app.mode!=='library' || !d)return null;
      const previous=app.page;
      showLibrary(previous+Math.sign(d));
      if(app.page===previous)return null;
    },
    blur(){
      // Keep the draft's text target across app switches. The next digit
      // still belongs to the field, not to the hero shortcuts.
      if(!active) {
        if(pendingLast)remember(pendingLast);
        retryPreferences();
        return true;
      }
      active.blur();
      return active.status().persistence;
    },
    save(){
      if(active)active.save();
      else {
        if(pendingLast)remember(pendingLast);
        retryPreferences();
      }
    },
  };
  const result=net ? cooperative(base,()=>active,net,sound,storage) : base;
  return diagnostics ? diagnostics.wrap(result,()=>menu?null:active?.world) : result;
}
