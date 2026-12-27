import { openVillageTrade, villageTradeAction } from './village-trade.js';
import { openBlueprint, clickBlueprint } from './blueprint.js';
import { miningHold } from './mining-hold.js';
import { stationNames } from './workshop.js';
import { moveChest } from './chest-placement.js';
import { CELL } from './grid.js';
import { chestName, nearbyChests } from './chests.js';
import { workbenchInRange } from './craft.js';
import { decorAt, furnishings, plumbingParts, colors, textures, signText } from './decor.js';
import { bucketAt, buckets } from './buckets.js';
import { buildingMaterials } from './materials.js';
import { putDisplay, takeDisplay } from './display.js';
import { houseParts } from './house.js';
import { blockTarget } from './terrain.js';
import { min, mod } from './art.js';
import { createGame, STEP, tick, snapshot, toggleNoclip, furnishingInRange, useFurnishing } from './world.js';
import { newDemo, stepDemo } from './demo.js';
import { renderer } from './render.js';
import { includes } from './ui.js';
import { characters } from './characters.js';
import { SIZES, GENERATOR_VERSION } from './generator.js';
import { QUICK_SLOTS } from './backpack.js';
import { quickItem, stockCount, syncInventory } from './inventory.js';
import { editPack, markRecipesRead, selectSlot } from './pack-controls.js';
import { resetBook, searchBook } from './recipe-book.js';
import { gearItems } from './gear.js';

// Advance the simulation in fixed steps. Input coordinates are in game pixels.
export function session({ storage, sound, fullscreen, touch = false }) {
  const draw = renderer();
  const saveKey = 'foxlight.valley.v1';
  const worldKey = 'foxlight.world.v2', activeKey = 'foxlight.active';
  function load(key) {
    const raw = storage.getItem(key);
    if (!raw) return null;
    let data;
    try { data = JSON.parse(raw); } catch { return null; }
    if (data?.version !== (key === worldKey ? 2 : 1)) return null;
    const loaded = createGame(data);
    return loaded.used ? loaded : null;
  }
  let game;
  const app = {
    mode: 'play',
    demo: null,
    demoTitle: '',
    mute: false,
    hits: [],
    cam: 0,
    px: -1,
    py: -1,
    blockMaterial: 'dirt',
    blockLayer: 'front',
    packSelection: null,
    packHint: '',
    touch,
    selectedCharacter: 0,
    replacing: false,
    persistence: true,
  };
  try {
    storage.probe();
    app.hasValley = !!storage.getItem(saveKey);
    app.hasWorld = !!storage.getItem(worldKey);
    const preferWorld = storage.getItem(activeKey) === worldKey || !app.hasValley;
    game = preferWorld ? load(worldKey) || load(saveKey) : load(saveKey);
    app.mute = storage.getItem(saveKey + '.mute') === '1';
  } catch {
    app.persistence = false;
  }
  if (!game) {
    game = createGame();
    app.mode = 'create';
    app.replacing = app.hasValley;
  }
  const held = new Map();
  const casts = [];
  const blocks = [];
  const mining = miningHold();
  let packRepeat = null;
  let gearDrag = null;
  let fresh = {},
    timer = 0,
    last = 0,
    carry = 0,
    pointerReady = false,
    started = false;
  function save() {
    if (app.mode === 'create' || app.mode === 'worlds' || !app.persistence || !game.used) return;
    try {
      storage.setItem(game.mapSpec ? worldKey : saveKey, JSON.stringify(snapshot(game)));
      if (game.mapSpec) app.hasWorld = true;
      else app.hasValley = true;
    } catch {
      app.persistence = false;
    }
  }
  function stopHold(id) {
    mining.stop(id);
    if (mining.active()) return;
    app.miningTarget = null;
    // Exact clicks must still land after a quick release.
    if (game.h.action?.block?.automatic) game.h.action = null;
    if (game.h.waiting?.block?.automatic) {
      game.h.queue = 0;
      game.h.waiting = null;
    }
  }
  function stopMining() {
    mining.stop();
    app.miningTarget = null;
    if (game.h.action?.block && !game.h.action.block.place) game.h.action = null;
    if (game.h.waiting?.block && !game.h.waiting.block.place) {
      game.h.queue = 0;
      game.h.waiting = null;
    }
    for (let i = blocks.length - 1; i >= 0; i--) if (!blocks[i].place) blocks.splice(i, 1);
  }
  function clear() {
    stopMining();
    packRepeat = null;
    gearDrag = null;
    held.clear();
    casts.length = 0;
    blocks.length = 0;
    fresh = {};
    carry = 0;
  }
  function change(mode) {
    const previous = app.mode;
    if (previous==='village-trade') delete app.villageTrade;
    clear();
    if (previous === 'pack' && mode !== 'pack') {
      app.packSelection = null;
      if (app.chestCraft) {
        markRecipesRead(game, app);
        save();
      }
    }
    app.mode = mode;
    app.hits = [];
    pointerReady = false;
    last = 0;
    if (mode !== 'play' && previous === 'play') save();
    sound.enable(started && !app.mute && mode === 'play');
  }
  function demo() {
    if (app.demo) {
      app.demo = null;
      app.demoTitle = '';
    } else {
      save();
      app.demo = newDemo();
      app.demoTitle = app.demo.title;
    }
    change('play');
  }
  function start() {
    if (!started) {
      started = true;
      sound.enable(!app.mute && app.mode === 'play');
    }
  }
  function switchWorld(next, create) {
    if (!next) {
      app.worldError = 'Не удалось прочитать карту';
      return;
    }
    const key = next.mapSpec ? worldKey : saveKey;
    // Commit the new slot before selecting it for the next launch.
    try {
      if (create) storage.setItem(key, JSON.stringify(snapshot(next)));
      if (next.mapSpec || app.hasWorld) storage.setItem(activeKey, key);
    } catch {
      app.persistence = false;
      app.worldError = 'Не удалось сохранить выбор';
      if (app.mode === 'worlds') return;
    }
    if (next.mapSpec) app.hasWorld = true;
    else app.hasValley = true;
    game = next;
    app.finish = null;
    app.blockMaterial = 'dirt';
    app.blockLayer = 'front';
    app.decorList = false;
    app.plumbingList = false;
    game.used = true;
    timer = 0;
    change('play');
  }
  function worldMenu(id) {
    app.worldError = '';
    if (id === 'world-cancel') change(app.worldsFrom);
    if (id.startsWith('size-') && Object.hasOwn(SIZES, id.slice(5))) {
      app.worldSize = id.slice(5);
      app.confirmWorld = false;
    }
    if (id === 'seed-random') {
      app.seedText = String(Math.floor(Math.random() * 1000000));
      app.confirmWorld = false;
      app.editSeed = true;
    }
    if (id === 'world-resume' || id === 'valley-resume') {
      try { switchWorld(load(id === 'world-resume' ? worldKey : saveKey), false); }
      catch { app.worldError = 'Ошибка чтения карты'; }
    }
    if (id === 'world-create' || id === 'valley-new' && !app.hasValley) {
      const species = app.worldsFrom === 'create' ? characters[app.selectedCharacter].id : game.h.species;
      if (id === 'valley-new') return switchWorld(createGame(undefined, species), true);
      if (!app.seedText) worldMenu('seed-random');
      if (app.hasWorld && !app.confirmWorld) {
        app.confirmWorld = true;
        pointerReady = false;
        return;
      }
      switchWorld(createGame(undefined, species, {
        seed: Number(app.seedText), size: app.worldSize, generatorVersion: GENERATOR_VERSION,
      }), true);
    }
  }
  function ui(id, secondary = false, modifiers = {}) {
    if (app.mode==='village-trade') {
      if (secondary) return;
      if (id==='trade-close') return change('play');
      const editor=villageTradeAction(game,app.villageTrade,id);
      if (editor) {
        app.blueprint=editor;
        change('blueprint');
        save();
      }
      return;
    }
    if (id.startsWith('slot') || id.startsWith('block-')) stopMining();
    if (app.mode === 'worlds') return worldMenu(id);
    if (app.mode === 'decor') {
      const d=app.decor;
      if (id==='decor-cancel') return change('play');
      if (id==='decor-bed' || /^travel:[0-9]+$/.test(id)) {
        if (!useFurnishing(game,d,game.decor[Number(id.slice(7))])) {
          app.decorHint='Нет свободной опоры';
          return;
        }
      } else if (id==='travel-prev' || id==='travel-next') {
        app.travelPage+=id==='travel-next'?1:-1;
        return;
      } else if (id==='decor-save' && d.item==='sign') d.text=signText(app.signDraft).trim();
      else if (id==='decor-take') {
        if (!takeDisplay(game,d)) { app.decorHint='Нет места в рюкзаке'; return; }
      } else if (/^display:[0-9]+$/.test(id)) {
        if (!putDisplay(game,d,Number(id.slice(8)))) { app.decorHint='Сначала сними предмет'; return; }
      } else return;
      save();
      return change('play');
    }
    if (id === 'pack' && !app.demo) {
      if (app.mode === 'play') {
        syncInventory(game);
        app.directStorage = app.directCraft = app.chestCraft = false;
        app.chestOpen = false;
        app.packPage = 0;
        app.packFilter = 'all';
        resetBook(app);
        app.packSelection = null;
        app.packHint = '';
        change('pack');
      } else if (app.mode === 'pack') change('play');
      return;
    }
    if (app.mode === 'pack') {
      pointerReady = false;
      const unread = game.newRecipes.size;
      if (editPack(game, app, id, secondary, modifiers) || game.newRecipes.size !== unread) {
        game.used = true;
        save();
      }
      return;
    }
    if (id === 'worlds' && !app.demo) {
      app.worldsFrom = app.mode;
      app.confirmWorld = false;
      app.editSeed = true;
      app.worldError = '';
      let parameters = game.mapSpec;
      if (!parameters && app.hasWorld) {
        try { parameters = load(worldKey)?.mapSpec; } catch {}
      }
      app.seedText = String(parameters?.seed ?? Math.floor(Math.random() * 1000000));
      app.worldSize = parameters?.size ?? 'small';
      change('worlds');
      return;
    }
    if (id === 'mute') {
      app.mute = !app.mute;
      sound.enable(!app.mute && app.mode === 'play');
      try {
        storage.setItem(saveKey + '.mute', app.mute ? '1' : '0');
      } catch {}
    } else if (id === 'demo') demo();
    else if (id === 'pause' || id === 'help') change('help');
    else if (id === 'resume') change('play');
    else if (id === 'quest') change('quest');
    else if (id === 'new') {
      app.selectedCharacter = 0;
      app.replacing = true;
      change('create');
    } else if (id === 'create-cancel' && game.used) change('help');
    else if (id === 'create-confirm') {
      switchWorld(createGame(undefined, characters[app.selectedCharacter].id, game.mapSpec), true);
    } else if (id.startsWith('character-')) {
      app.selectedCharacter = characters.findIndex(({ id: species }) => id === 'character-' + species);
    } else if (id==='plumbing-list' && !app.demo) {
      stopMining();
      app.plumbingList = !app.plumbingList;
      app.decorList = false;
    } else if (id.startsWith('plumbing:') && !app.demo) {
      const item = id.slice(9);
      if ((!buckets.includes(item) && !plumbingParts.includes(item)) || !stockCount(game,item)) return;
      stopMining();
      app.blockLayer = 'front';
      app.blockMaterial = item;
      app.plumbingList = false;
    } else if (id==='decor-list' && !app.demo) {
      stopMining();
      app.decorList = !app.decorList;
      app.plumbingList = false;
    } else if (id.startsWith('decor:') && !app.demo) {
      const [,item,color,texture]=id.split(':');
      if (!stockCount(game,item)) return;
      if (item==='paint' && colors.includes(color) && textures.includes(texture)) app.finish={color,texture};
      else if (furnishings.includes(item)) app.blockLayer='front';
      else return;
      stopMining();
      app.blockMaterial=item;
      app.decorList=false;
    } else if (id === 'wallLayer' && !app.demo) {
      stopMining();
      if (Object.hasOwn(houseParts,app.blockMaterial) || [...buildingMaterials,...furnishings,...plumbingParts,...buckets].includes(app.blockMaterial)) app.blockMaterial = 'dirt';
      app.blockLayer = app.blockLayer === 'front' ? 'back' : 'front';
    } else if (id.startsWith('block-') && !app.demo &&
               (id === 'block-dirt' || id === 'block-stone' || Object.hasOwn(houseParts,id.slice(6)) || buildingMaterials.includes(id.slice(6)))) {
      const item = id.slice(6);
      if (Object.hasOwn(houseParts,item) || buildingMaterials.includes(item)) app.blockLayer = 'front';
      app.blockMaterial = item;
      const current = quickItem(game, game.quickSlot);
      if (current !== 'pickaxe' && current !== app.blockMaterial)
        game.quickSlot = game.pack.quick.findIndex((_, i) => quickItem(game, i) === 'pickaxe');
    } else if (id.startsWith('slot') && !app.demo) selectSlot(game, app, Number(id.slice(4)));
    if (!app.mute && app.mode === 'play') sound.play('click');
  }
  function press(id, key, aim) {
    if (app.mode !== 'play') return;
    if (app.demo) demo();
    if ((key === 'jump' && !game.noclip) || key === 'dash') {
      fresh[key] = true;
      if (id==='KeyW' || id==='ArrowUp') held.set(id,{key:'up'});
      return;
    }
    held.set(id, { key, aim });
    if (['use', 'slash', 'attack'].includes(key)) {
      fresh.press = true;
      fresh[key] = true;
      fresh.aim = aim;
    }
  }
  function controls() {
    let input = fresh;
    fresh = {};
    if (casts.length) input.cast = casts.shift();
    if (blocks.length) input.block = blocks.shift();
    if (!input.block && !app.movingChest && !app.stashMenu && app.px >= 0 && app.py >= 0) {
      input.block = mining.next(game, { x: app.px + app.cam, y: app.py - app.viewTop }, STEP);
      if (input.block) input.block.automatic = true;
    }
    for (let { key, aim } of held.values()) {
      input[key] = true;
      if (aim != null) input.aim = aim;
    }
    return input;
  }
  const binds = {
    KeyA: 'left',
    KeyD: 'right',
    ArrowLeft: 'left',
    ArrowRight: 'right',
    KeyW: 'jump',
    ArrowUp: 'jump',
    Space: 'jump',
    KeyS: 'down',
    ArrowDown: 'down',
    KeyJ: 'attack',
    KeyX: 'slash',
    KeyE: 'use',
    KeyC: 'dash',
  };
  function closeEditor() {
    delete app.blueprint;
    change('play');
    save();
  }
  function keyDown(k, characters = '') {
    if (app.mode==='village-trade') {
      if (k==='Escape') ui('trade-close');
      if (k==='Enter' && app.villageTrade.quote) ui('trade-confirm:'+app.villageTrade.quote.id);
      return true;
    }
    if (app.mode==='blueprint') {
      if (k==='Escape' || k==='Minus') closeEditor();
      return true;
    }
    if (app.mode==='play' && k==='Minus' && !app.demo && !app.movingChest && !app.stashMenu) {
      if (game.respawn>0 || game.h.hp<=0) return true;
      app.blueprint=openBlueprint(game);
      change('blueprint');
      return true;
    }
    if (app.mode==='decor') {
      if (k==='Escape') ui('decor-cancel');
      else if (app.decor.item==='sign') {
        if (k==='Enter') ui('decor-save');
        else if (k==='Backspace') app.signDraft=app.signDraft.slice(0,-1);
        else app.signDraft=signText(app.signDraft+characters);
      }
      return true;
    }
    if (k === 'KeyN' && app.mode === 'play') {
      if (!app.demo && !app.movingChest) {
        clear();
        toggleNoclip(game);
      }
      return true;
    }
    if (app.movingChest) {
      if (k === 'Escape' || k === 'Tab' || k === 'KeyB') app.movingChest = null;
      return true;
    }
    if (app.stashMenu) {
      if (k === 'Escape' || k === 'Tab' || k === 'KeyB') ui('stashCancel');
      return true;
    }
    if (app.mode === 'pack' && app.chestNameDraft != null) {
      if (k === 'Escape') ui('cancelName');
      else if (k === 'Enter') ui('saveName');
      else if (k === 'Backspace') app.chestNameDraft = app.chestNameDraft.slice(0,-1);
      else app.chestNameDraft = chestName(app.chestNameDraft + characters);
      return true;
    }
    if (app.mode === 'pack' && app.chestCraft && app.recipeTyping) {
      if (k === 'Escape' || k === 'Enter' || k === 'Tab') app.recipeTyping = false;
      else {
        const unread = game.newRecipes.size;
        searchBook(game,app,k === 'Backspace' ? app.recipeQuery.slice(0,-1) : app.recipeQuery + characters);
        if (unread !== game.newRecipes.size) save();
      }
      pointerReady = false;
      return true;
    }
    const packKey = k === 'KeyB' || k === 'Tab';
    if (app.mode === 'worlds') {
      if (k === 'Escape') worldMenu('world-cancel');
      else if (k === 'Enter' && (!app.confirmWorld || pointerReady)) worldMenu('world-create');
      else if (/^Digit[0-9]$/.test(k) || k === 'Backspace') {
        app.confirmWorld = false;
        app.worldError = '';
        if (k === 'Backspace') app.seedText = app.seedText.slice(0, -1);
        else app.seedText = ((app.editSeed ? '' : app.seedText) + k.at(-1)).slice(0, 6);
        app.editSeed = false;
      } else return;
      return true;
    }
    if (app.mode === 'pack') {
      if (app.chestCraft && app.stationMenu && k === 'Escape') ui('recipes:stations');
      else if (app.chestCraft && app.recipeTrail?.length && k === 'Escape') ui('recipes:back');
      else if (app.chestCraft && !app.directCraft && k === 'Escape') ui('chestCraft');
      else if (app.directStorage && k === 'Escape') ui('pack');
      else if (app.directCraft && k === 'Escape') ui('chests');
      else if (app.chestOpen && k === 'Escape') ui('chests');
      else if (packKey || ['Escape', 'Enter', 'KeyP'].includes(k)) ui('pack');
      else if (/^Digit[0-9]$/.test(k)) ui('slot' + mod(Number(k.at(-1)) - 1, QUICK_SLOTS));
      else return;
      return true;
    }
    if (app.mode === 'play' && !app.demo && packKey) {
      start();
      ui('pack');
      return true;
    }
    if (k === 'KeyR') {
      if (app.mode !== 'play' || app.demo || !['cat','rabbit'].includes(game.h.species)) return;
      start();
      fresh.ability = true;
      return true;
    }
    if (k === 'KeyK') {
      if (app.mode !== 'play' || app.demo || !game.knowsSpark || !pointerReady || app.px < 0 || app.py < 0) return;
      start();
      casts.push({ x: app.px + app.cam, y: app.py - app.viewTop });
      return true;
    }
    if (
      !binds[k] &&
      !['Escape', 'KeyP', 'KeyQ', 'KeyM', 'KeyV', 'KeyH', 'KeyF', 'Enter', 'Slash'].includes(k) &&
      !(app.mode === 'play' ? /^Digit[0-9]$/ : /^Digit[1-5]$/).test(k)
    )
      return;
    respond(k);
    return true;
  }
  function respond(k) {
    start();
    app.touch = false;
    if (k === 'KeyM') {
      ui('mute');
      return;
    }
    if (k === 'KeyF') {
      fullscreen();
      return;
    }
    if (app.mode === 'create') {
      if (k === 'Enter') ui('create-confirm');
      else if (k === 'Escape') ui('create-cancel');
      else if (/^Digit/.test(k)) app.selectedCharacter = Number(k.at(-1)) - 1;
      else if (k === 'ArrowLeft' || k === 'ArrowRight')
        app.selectedCharacter = mod(app.selectedCharacter + (k === 'ArrowRight' ? 1 : -1), characters.length);
      return;
    }
    if (k === 'Escape' || k === 'KeyP') {
      if (app.demo && app.mode === 'play') demo();
      else change(app.mode === 'play' ? 'help' : 'play');
      return;
    }
    if (k === 'KeyQ') {
      change(app.mode === 'quest' ? 'play' : 'quest');
      return;
    }
    if (k === 'KeyH' || k === 'Slash') {
      change(app.mode === 'help' ? 'play' : 'help');
      return;
    }
    if (k === 'KeyV') {
      demo();
      return;
    }
    if (app.mode !== 'play') {
      if (k === 'Enter') change('play');
      return;
    }
    if (/^Digit/.test(k)) {
      if (app.demo) demo();
      ui('slot' + mod(Number(k.at(-1)) - 1, QUICK_SLOTS));
      return;
    }
    if (binds[k]) press(k, binds[k]);
  }
  function interactAt(x, y, reverse) {
    const furnishing = decorAt(game,x,y);
    if (furnishing?.item==='pump') {
      if (furnishingInRange(game,furnishing)) {
        if (reverse) furnishing.reverse = !furnishing.reverse;
        else furnishing.enabled = !furnishing.enabled;
        furnishing.elapsed = 0;
        game.used = true;
        save();
      }
      return true;
    }
    if (furnishing && ['sign','rack','mannequin','bed','teleporter'].includes(furnishing.item)) {
      if (furnishingInRange(game,furnishing)) {
        app.signDraft=furnishing.text ?? '';
        app.decor = furnishing;
        app.decorHint = '';
        app.travelPage = 0;
        change('decor');
      }
      return true;
    }
    const contains = o => x >= o.x - CELL/2 && x < o.x + CELL/2 && y >= o.y - CELL && y < o.y;
    const chest = game.chests.find(contains);
    const bench = game.workbenches.find(contains) ?? game.stations.find(contains);
    if (!chest && !bench) return false;
    // A distant fixture still consumes the click, even with a block selected.
    if (chest ? nearbyChests(game).includes(chest) : workbenchInRange(game, bench)) {
      ui('pack');
      app.directStorage = app.chestOpen = true;
      app.directCraft = app.chestCraft = !!bench;
      if (bench) app.selectedStation = stationNames[bench.item ?? 'workbench'];
      app.chestId = chest?.id;
    }
    return true;
  }
  function point(x, y) {
    if (app.mode === 'pack' && (app.px !== x || app.py !== y)) app.packHint = '';
    app.px = x;
    app.py = y;
    if (x < 0 || y < 0) stopHold();
    const hit = app.hits.find(v => includes(v, x, y));
    if (packRepeat && packTarget(hit?.id) !== packTarget(packRepeat.id)) packRepeat = null;
    return hit;
  }
  function packTarget(id) {
    if (/^craftCell:\d+$/.test(id) || /^cell:\d+$/.test(id) || /^take:\d+$/.test(id)) return id;
    const deposit = /^deposit:[^:]*:(\d+)$/.exec(id);
    return deposit ? 'deposit:' + deposit[1] : null;
  }
  function pointerDown(idKey, x, y, secondary, isTouch, modifiers = {}) {
    start();
    packRepeat = null;
    gearDrag = null;
    stopHold();
    secondary = !!(secondary || modifiers.ctrlKey);
    const hit = point(x, y);
    if (isTouch) app.touch = true;
    if (!pointerReady) return;
    if (app.mode==='blueprint') {
      if (x<0 || y<0 || x>=game.viewWidth || y>=game.viewHeight) return;
      const before=game.blueprint;
      if (clickBlueprint(game,app,x,y,secondary,hit?.id)) closeEditor();
      else if (before!==game.blueprint) save();
      return;
    }
    if (app.movingChest) {
      if (secondary) app.movingChest = null;
      else if (x >= 0 && y >= 0 && moveChest(game,app.movingChest,x+app.cam,y-app.viewTop)) {
        game.used = true;
        save();
        app.movingChest = null;
        change('play');
      }
      return;
    }
    if (hit) {
      const id = hit.id;
      if (['left', 'right', 'jump', 'attack', 'use', 'down', 'dash'].includes(id)) press(idKey, id);
      else {
        const pickingTool = app.mode === 'pack' && !app.chestOpen && !app.packSelection &&
          !secondary && !modifiers.altKey && !modifiers.shiftKey && id.startsWith('cell:');
        ui(id, secondary, modifiers);
        if (pickingTool && gearItems[app.packSelection?.item]) {
          gearDrag = { idKey, selection:app.packSelection };
        }
        if (app.mode === 'pack' && secondary && packTarget(id) && app.packSelection) {
          packRepeat = { idKey, id, chestId: app.chestId,
            modifiers: { shiftKey: !!modifiers.shiftKey, altKey: !!modifiers.altKey }, wait: 0.35 };
        }
      }
    } else if (app.mode === 'play') {
      if (app.demo) {
        demo();
        return;
      }
      const wall = game.h.tool === 1 && app.blockLayer === 'back';
      if (!wall && secondary && game.h.tool===1 && buckets.includes(app.blockMaterial) &&
          decorAt(game,x+app.cam,y-app.viewTop)?.item!=='pump') {
        const next = bucketAt(game,x+app.cam,y-app.viewTop,app.blockMaterial);
        if (next) {
          app.blockMaterial = next;
          game.used = true;
          save();
        }
        return;
      }
      if (!wall && secondary && interactAt(x + app.cam, y - app.viewTop,modifiers.shiftKey)) return;
      if (game.h.tool === 1) {
        const request = { x: x + app.cam, y: y - app.viewTop, place: !!secondary, layer: app.blockLayer, material: app.blockMaterial, finish:app.finish };
        if (secondary || blockTarget(game, request)?.ok) blocks.push(request);
        if (!wall && !secondary && !isTouch) mining.start(idKey, game.quickSlot);
      } else press(idKey, secondary ? 'use' : 'attack', x + app.cam);
    }
  }
  function wheel(delta) {
    if (app.mode === 'pack' && app.chestCraft && !app.recipeBag && delta) {
      ui(delta > 0 ? 'recipes:next' : 'recipes:prev');
      return;
    }
    if (app.mode !== 'play' || app.demo || !delta) return;
    stopMining();
    for (let step=1;step<=QUICK_SLOTS;step++) {
      const i = mod(game.quickSlot + Math.sign(delta) * step, QUICK_SLOTS);
      if (selectSlot(game, app, i)) break;
    }
  }
  function blur() {
    app.movingChest = null;
    clear();
    app.packSelection = null;
    save();
    if (started && app.mode === 'play') change('help');
    last = 0;
  }
  function frame(now, width, height) {
    const delta = last ? min((now - last) / 1000, 0.08) : 0;
    last = now;
    if (packRepeat) {
      const hit = app.hits.find(v => includes(v, app.px, app.py));
      if (app.mode !== 'pack' || !app.packSelection || app.chestId !== packRepeat.chestId ||
          packTarget(hit?.id) !== packTarget(packRepeat.id)) packRepeat = null;
      else {
        packRepeat.wait -= delta;
        if (packRepeat.wait <= 0) {
          const repeat = packRepeat;
          ui(hit.id, true, { ...repeat.modifiers, repeat: true });
          repeat.wait += 0.08;
          if (!app.packSelection) packRepeat = null;
        }
      }
    }
    if (app.mode === 'play') {
      game.viewWidth = width;
      game.viewHeight = height;
      const alreadyLearned = game.knowsSpark;
      carry += delta;
      timer += delta;
      while (carry >= STEP) {
        carry -= STEP;
        if (app.demo) {
          stepDemo(app.demo);
          app.demoTitle = app.demo.title;
          if (app.demo.done) {
            demo();
            break;
          }
        } else {
          const previous = game.quickSlot;
          tick(game, STEP, controls());
          if (game.openVillageTrade) {
            const menu=openVillageTrade(game,game.openVillageTrade);
            delete game.openVillageTrade;
            if (menu) {
              app.villageTrade=menu;
              change('village-trade');
              break;
            }
          }
          // A depleted shortcut can switch back to the sword. A held click
          // from the previous tool must not turn into a new attack.
          if (previous !== game.quickSlot) {
            stopHold();
            for (const [id, input] of held) if (input.key === 'attack') held.delete(id);
          }
        }
      }
      if (timer >= 2 || (!alreadyLearned && game.knowsSpark)) {
        timer = 0;
        if (!app.demo) save();
      }
    }
    const world = app.demo?.world || game;
    if (!app.mute && started) for (const fx of world.sounds) sound.play(fx);
    world.sounds.length = 0;
    app.miningTarget = mining.active() && !game.h.action?.block?.place ? game.h.action?.block : null;
    const frame = draw(world, app, width, height);
    pointerReady = true;
    return frame.bytes;
  }
  return { frame, save, blur, keyDown, point, pointerDown, wheel,
    release: (id, x = app.px, y = app.py) => {
      stopHold(id);
      if (gearDrag?.idKey === id) {
        const {selection} = gearDrag;
        gearDrag = null;
        if (app.mode === 'pack' && !app.chestOpen && !app.stashMenu && app.packSelection === selection) {
          const target = point(x, y);
          if (target?.id === 'wear:mainHand' || target?.id === 'wear:offHand') ui(target.id);
        }
      }
      if (packRepeat?.idKey === id) packRepeat = null;
      return held.delete(id);
    },
    status: () => ({ mode: app.mode, species: game.used ? game.h.species : null,
      demo: !!app.demo, noclip: !!game.noclip && !app.demo, mute: app.mute,
      lit: (app.demo?.world || game).lit, persistence: app.persistence }),
  };
}
