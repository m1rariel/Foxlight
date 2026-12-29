import { beaconAction, beaconKey, enterBeacon } from './rare-event-beacon.js';
import { buyTalent, choose } from './talents.js';
import { level } from './level.js';
import { presets, rulesFor, changeRule } from './difficulty.js';
import { learnTrial } from './spirit-trials.js';
import { learnIce, learnAdvanced } from './grimoire.js';
import { openVillageTrade, villageTradeAction } from './village-trade.js';
import { openBlueprint, clickBlueprint } from './blueprint.js';
import { canWire, openCircuit, clickCircuit } from './circuit.js';
import { stationNames } from './workshop.js';
import { moveChest } from './chest-placement.js';
import { CELL } from './grid.js';
import { chestName, nearbyChests, personalChest } from './chests.js';
import { workbenchInRange } from './craft.js';
import { bucketAt, buckets } from './buckets.js';
import { decorAt, furnishings, plumbingParts, signText, colors, textures } from './decor.js';
import { putDisplay, takeDisplay } from './display.js';
import { buildingMaterials } from './materials.js';
import { houseParts } from './house.js';
import { blockTarget } from './terrain.js';
import { min, mod } from './art.js';
import { promptFor, furnishingInRange, useFurnishing, createGame, STEP, tick, snapshot, toggleNoclip, tell } from './world.js';
import { renderer } from './render.js';
import { includes } from './ui.js';
import { characters } from './characters.js';
import { SIZES, GENERATOR_VERSION } from './generator.js';
import { QUICK_SLOTS } from './backpack.js';
import { quickItem, stockCount, syncInventory } from './inventory.js';
import { editPack, markRecipesRead, selectSlot } from './pack-controls.js';
import { resetBook, searchBook } from './recipe-book.js';
import { gearItems } from './gear.js';
import { activeTool, furnitureTarget } from './series-tools.js';
import { miningHold } from './mining-hold.js';
import { combatOptions, combatRows } from './combat-options.js';
import { cycleFishingMode, hasSelectedRod } from './fishing.js';

// Advance the simulation in fixed steps. Input coordinates are in game pixels.
export function session({ storage, sound, fullscreen, touch = false }) {
  const draw = renderer();
  const saveKey = 'foxlight.valley.v1';
  const combatKey = 'foxlight.combat.v1';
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
    mute: false,
    combatOptions: combatOptions(),
    hits: [],
    cam: 0,
    px: -1,
    py: -1,
    blockMaterial: 'dirt',
    blockLayer: 'front',
    packSelection: null,
    packHint: '',
    touch,
    selectedCharacter: 0, rules:rulesFor(), difficultyOpen:false,
    replacing: false,
    persistence: true,
  };
  try {
    storage.probe();
    app.hasValley = !!storage.getItem(saveKey);
    app.hasWorld = !!storage.getItem(worldKey);
    const preferWorld = storage.getItem(activeKey) === worldKey || !app.hasValley;
    game = preferWorld ? load(worldKey) || load(saveKey) : load(saveKey) || load(worldKey);
    app.mute = storage.getItem(saveKey + '.mute') === '1';
  } catch {
    app.persistence = false;
  }
  try {
    app.combatOptions = combatOptions(JSON.parse(storage.getItem(combatKey) || 'null'));
  } catch {
    // A damaged preference must not disable saving the world.
  }
  if (!game) {
    game = createGame();
    app.mode = 'create';
    app.replacing = app.hasWorld;
  }
  if (game.fallen) app.mode='death';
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
  let track="music", persistedDefeat=0, deathRetry=0;
  const pendingDefeat=()=> (game.defeatRevision??0)!==persistedDefeat;
  function save() {
    if (!game.used || !pendingDefeat() && (!app.persistence || app.mode==='create' || app.mode==='worlds')) return;
    try {
      storage.setItem(game.mapSpec ? worldKey : saveKey, JSON.stringify(snapshot(game)));
      if (pendingDefeat()) app.persistence=true;
      deathRetry=0;
      persistedDefeat=game.defeatRevision??0;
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
    delete fresh.shovel;
    app.miningTarget = null;
    if (game.h.action?.block && !game.h.action.block.place) game.h.action = null;
    if (game.h.waiting?.shovel || (game.h.waiting?.block && !game.h.waiting.block.place)) {
      game.h.queue = 0;
      game.h.waiting = null;
    }
    for (let i = blocks.length - 1; i >= 0; i--) if (!blocks[i].place) blocks.splice(i, 1);
  }
  function clear() {
    game.fishing=null;
    game.h.guarding=game.h.guardHeld=false;game.h.parryTime=0;
    game.h.charge=0;game.h.chargeBlocked=false;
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
    if (game.fallen && mode==='play') mode='death';
    const previous = app.mode;
    if (previous==='village-trade') delete app.villageTrade;
    clear();
    if (previous === 'pack' && mode !== 'pack') {
      delete app.properties;
      app.packSelection = null;
      app.remoteChest = false;
      if (app.chestCraft) {
        markRecipesRead(game, app);
        save();
      }
    }
    app.talentPick = null;
    app.mode = mode;
    app.hits = [];
    pointerReady = false;
    last = 0;
    if (mode !== 'play' && previous === 'play') save();
    sound.enable(started && !app.mute && mode === 'play');
  }
  function start() {
    if (!started) {
      started = true;
      sound.enable(!app.mute && app.mode === 'play');
    }
  }
  function switchWorld(next, create) {
    if (pendingDefeat()) save();
    if (pendingDefeat()) {
      app.worldError='Не удалось записать последствия смерти';
      return;
    }
    if (!next) {
      app.worldError = 'Не удалось прочитать карту';
      return;
    }
    if (next.fallen) {
      app.worldError='Герой этого мира погиб навсегда';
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
      if (game.fallen || app.mode === 'worlds') return;
    }
    if (next.mapSpec) app.hasWorld = true;
    else app.hasValley = true;
    game = next;
    persistedDefeat=0;
    app.decorList=false;
    app.plumbingList=false;
    app.blockMaterial = 'dirt';
    app.blockLayer = 'front';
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
    if (id === 'world-create') {
      const species = app.worldsFrom === 'create' ? characters[app.selectedCharacter].id : game.h.species;
      if (!app.seedText) worldMenu('seed-random');
      if (app.hasWorld && !app.confirmWorld) {
        app.confirmWorld = true;
        pointerReady = false;
        return;
      }
      switchWorld(createGame(undefined, species, {
        seed: Number(app.seedText), size: app.worldSize, generatorVersion: GENERATOR_VERSION,
      },app.rules), true);
    }
  }
  function ui(id, secondary = false, modifiers = {}) {
    if (app.mode==='quest' && id==='talents') return change('talents');
    if (app.mode==='talents') {
      if (secondary) return;
      if (id==='quest') return change('quest');
      if (id==='learn-confirm' && app.talentPick) {
        const [kind,key,side]=app.talentPick.split(':');
        const ok=kind==='learn' ? buyTalent(game,key) : choose(game,Number(key),side);
        app.talentPick=null;
        if (ok) save();
      } else if (id.startsWith('learn:') || id.startsWith('path:')) app.talentPick=id;
      return;
    }
    if (app.mode==='beacon') {
      if (secondary) return;
      const result=beaconAction(game,app,id,()=>promptFor(game)?.type==='beaconMenu');
      if(result==='close' || result==='started')change('play');
      if(result==='started' || result==='save')save();
      return;
    }
    if (app.mode==='play' && (id==='fishing-prev' || id==='fishing-next')) {
      if (!secondary && !fresh.attack && cycleFishingMode(game,id==='fishing-next'?1:-1) && !app.mute)
        sound.play('click');
      return;
    }
    if(app.mode==='create' || app.mode==='worlds'){
      if(id==='difficulty' || app.difficultyOpen){
        if(id==='difficulty')app.difficultyOpen=true;
        else if(id==='difficulty-close')app.difficultyOpen=false;
        else if(/^preset-[0-3]$/.test(id))app.rules=rulesFor(presets[Number(id.at(-1))]);
        else if(id.startsWith('rule-'))app.rules=changeRule(app.rules,id.slice(5));
        app.confirmWorld=false;
        pointerReady=false;
        app.hits=[];
        return;
      }
    }
    if (app.mode==='death') {
      if (!['worlds','new'].includes(id)) return;
      if (pendingDefeat()) save();
      if (pendingDefeat()) return;
    }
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
    if(app.mode==='grimoire') {
      if(id==='book-close') return change('play');
      if(id==='trial-page'){app.trialPage=!app.trialPage;return;}
      if(id.startsWith('master-') ? learnTrial(game,id.slice(7)) : id==='learn-ice' ? learnIce(game) : id.startsWith('learn-') && learnAdvanced(game,id.slice(6))) {
        game.used=true;
        save();
        if(!app.mute) sound.play('loot');
      }
      return;
    }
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
    if (app.mode === 'help' && id === 'combat') return change('combat');
    if (app.mode === 'combat') {
      if (id === 'combat-back') return change('help');
      const row = combatRows.find(([key]) => id === 'combat-' + key);
      if (!row) return;
      const [key, , values] = row;
      const options = app.combatOptions;
      options[key] = values[(values.indexOf(options[key]) + 1) % values.length];
      try {
        storage.setItem(combatKey, JSON.stringify(options));
        app.combatSaveError = false;
      } catch {
        app.combatSaveError = true;
      }
      return;
    }
    if (app.mode === 'worlds') return worldMenu(id);
    if (id === 'pack') {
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
    if (id === 'worlds') {
      if(app.mode!=='create')app.rules=rulesFor();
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
    } else if (id === 'pause' || id === 'help') change('help');
    else if (id === 'resume') change('play');
    else if (id === 'quest') change('quest');
    else if (id === 'new') {
      app.selectedCharacter = 0;
      app.rules=rulesFor();
      app.replacing = app.hasWorld;
      change('create');
    } else if (id === 'create-cancel' && game.used) change(game.fallen?'death':'help');
    else if (id === 'create-confirm') {
      if (app.hasWorld && !game.mapSpec) return ui('worlds');
      switchWorld(createGame(undefined, characters[app.selectedCharacter].id, {
        seed: game.mapSpec?.seed ?? Math.floor(Math.random()*1000000),
        size: game.mapSpec?.size ?? 'small', generatorVersion: game.mapSpec?.generatorVersion ?? GENERATOR_VERSION,
      },app.rules), true);
    } else if (id.startsWith('character-')) {
      app.selectedCharacter = characters.findIndex(({ id: species }) => id === 'character-' + species);
    } else if (id==='plumbing-list') {
      stopMining();
      app.plumbingList=!app.plumbingList;
      app.decorList=false;
    } else if (id.startsWith('plumbing:')) {
      const item=id.slice(9);
      if ((!buckets.includes(item) && !plumbingParts.includes(item)) || !stockCount(game,item)) return;
      stopMining();
      app.blockLayer='front';
      app.blockMaterial=item;
      app.plumbingList=false;
    } else if (id.startsWith('decor:')) {
      const [,item,color,texture]=id.split(':');
      if (!stockCount(game,item)) return;
      if (item==='paint' && colors.includes(color) && textures.includes(texture)) app.finish={color,texture};
      else if (furnishings.includes(item)) app.blockLayer='front';
      else return;
      stopMining();
      app.blockMaterial=item;
      app.decorList=false;
    } else if (id==='decor-list') {
      stopMining();
      app.plumbingList=false;
      app.decorList=!app.decorList;
    } else if (id === 'wallLayer') {
      stopMining();
      if (app.blockMaterial==='wall' || Object.hasOwn(houseParts,app.blockMaterial) || buildingMaterials.includes(app.blockMaterial) || plumbingParts.includes(app.blockMaterial) || buckets.includes(app.blockMaterial) || furnishings.includes(app.blockMaterial)) app.blockMaterial = 'dirt';
      app.blockLayer = app.blockLayer === 'front' ? 'back' : 'front';
    } else if (id === 'block-dirt' || id === 'block-stone' || id === 'block-wall' || buildingMaterials.includes(id.slice(6)) ||
               (id.startsWith('block-') && Object.hasOwn(houseParts,id.slice(6)))) {
      stopMining();
      if (id==='block-wall') app.blockLayer='back';
      else if (Object.hasOwn(houseParts,id.slice(6)) || buildingMaterials.includes(id.slice(6))) app.blockLayer = 'front';
      app.blockMaterial = id.slice(6);
      const current = quickItem(game, game.quickSlot);
      if (current !== 'pickaxe' && current !== app.blockMaterial)
        game.quickSlot = game.pack.quick.findIndex((_, i) => quickItem(game, i) === 'pickaxe');
    } else if (id.startsWith('slot')) selectSlot(game, app, Number(id.slice(4)));
    if (!app.mute && app.mode === 'play') sound.play('click');
  }
  function press(id, key, aim) {
    if (app.mode !== 'play') return;
    if ((key === 'jump' && !game.noclip) || key === 'dash' || key==='special' || key==='bite') {
      fresh[key] = true;
      if (id === 'KeyW' || id === 'ArrowUp') held.set(id, { key:'up' });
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
    if (input.shovel && input.shovel===activeTool(game)) input.press=input.attack=true;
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
    if((input.attack && input.press || game.h.charge && !input.charge) && pointerReady && app.px>=0 && app.py>=0)
      input.bowAim={x:app.px+app.cam,y:app.py-app.viewTop};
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
    Comma: 'bite',
    KeyF: 'special',
    AltLeft:'sneak', AltRight:'sneak',
    KeyG: 'charge',
    KeyE: 'use',
    KeyC: 'dash',
    ShiftLeft:'guard', ShiftRight:'guard',
  };
  function closeEditor() {
    delete app[app.mode];
    change('play');
    save();
  }
  function keyDown(k, characters = '') {
    if (app.mode==='death') {
      if (k==='Enter') ui('worlds');
      return true;
    }
    if (app.mode==='play' && game.h.hp<=0) return true;
    if (app.mode === 'help' && k === 'KeyC') {
      ui('combat');
      return true;
    }
    if (app.mode === 'combat') {
      if (k === 'Escape' || k === 'Enter') ui('combat-back');
      else if (/^Digit[1-8]$/.test(k)) ui('combat-' + combatRows[Number(k.at(-1)) - 1][0]);
      return true;
    }
    if(app.difficultyOpen){
      if(k==='Escape'||k==='Enter')ui('difficulty-close');
      else if(/^Digit[1-4]$/.test(k))ui('preset-'+(Number(k.at(-1))-1));
      return true;
    }
    if(game.expedition && app.mode==='play' &&
       !['left','right','jump','use','down'].includes(binds[k]) &&
       !(game.expedition.boss && (['attack','slash','charge','dash','guard','bite','special'].includes(binds[k]) || k==='KeyZ' || k==='KeyV' || k==='KeyR' && game.h.species!=='rabbit')) &&
       !(game.expedition.boss && game.expedition.portal.biome==='crystal' && ['KeyI','KeyU'].includes(k)) &&
       !['Escape','KeyP','KeyM','KeyH','Slash'].includes(k)) return true;
    if (app.mode==='village-trade') {
      if (k==='Escape') ui('trade-close');
      if (k==='Enter' && app.villageTrade.quote) ui('trade-confirm:'+app.villageTrade.quote.id);
      return true;
    }
    if(app.mode==='beacon') {
      const id=beaconKey(game,app,k);
      if(id)ui(id);
      return true;
    }
    if (app.mode==='blueprint') {
      if (k==='Escape' || k==='Minus') closeEditor();
      return true;
    }
    if (app.mode==='circuit') {
      if (k==='Escape' || k==='Equal') closeEditor();
      return true;
    }
    if (app.mode==='play' && k==='Minus' && !app.movingChest && !app.stashMenu) {
      if (game.respawn>0 || game.h.hp<=0) return true;
      app.blueprint=openBlueprint(game);
      change('blueprint');
      return true;
    }
    if (app.mode==='play' && k==='Equal' && !app.movingChest && !app.stashMenu) {
      if (game.respawn>0 || game.h.hp<=0) return true;
      if (!canWire(game)) {
        tell(game,'Установи механизм, сундук или дверь',3);
        return true;
      }
      app.circuit=openCircuit(game);
      change('circuit');
      return true;
    }
    if(app.mode==='grimoire') {
      if(k==='Escape' || k==='KeyL') change('play');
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
      if (!app.movingChest) {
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
      if (app.properties && k==='Escape') ui('property:cancel');
      else if (app.chestCraft && app.stationMenu && k === 'Escape') ui('recipes:stations');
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
    if (app.mode === 'play' && packKey) {
      start();
      ui('pack');
      return true;
    }
    if (k==='Enter' && app.mode==='play' && game.h.choices[30]) {
      start();
      fresh.ultimate=true;
      return true;
    }
    if (k === 'KeyR' && app.mode === 'play' && game.h.species === 'raccoon') {
      start();
      const chest = personalChest(game);
      if (chest) {
        ui('pack');
        app.remoteChest = app.directStorage = app.chestOpen = true;
        app.chestId = chest.id;
      } else if (!game.chests.some(c => c.personal)) {
        tell(game,'Открой сундук рядом и выбери Назначить R',3);
      }
      return true;
    }
    if (k === 'KeyR') {
      if (app.mode !== 'play' || !['cat','rabbit','wolf'].includes(game.h.species)) return;
      start();
      fresh.ability = true;
      return true;
    }
    if(app.mode==='play' && k==='KeyL' && game.grimoire) {
      start();
      app.trialPage=false;
      change('grimoire');
      return true;
    }
    const kind={BracketLeft:'wind',BracketRight:'earth',KeyZ:'arrow',KeyV:'poisonArrow',KeyI:'ice',KeyT:'target',KeyY:'summon',KeyU:'barrier',KeyO:'heal'}[k];
    if(kind && app.mode==='play') {
      if((kind==='arrow' || kind==='poisonArrow') && !stockCount(game,'bow')) return;
      if(!['summon','barrier','heal'].includes(kind) && (!pointerReady || app.px<0 || app.py<0)) return;
      start();
      casts.push({kind,x:app.px+app.cam,y:app.py-app.viewTop});
      return true;
    }
    if (k === 'KeyK') {
      if (app.mode==='play' && game.knowsSpark && (held.has('ShiftLeft') || held.has('ShiftRight'))) {
        start();
        fresh.parrySpark=true;
        return true;
      }
      if (app.mode !== 'play' || !game.knowsSpark || !pointerReady || app.px < 0 || app.py < 0) return;
      start();
      casts.push({ x: app.px + app.cam, y: app.py - app.viewTop });
      return true;
    }
    if (
      !binds[k] &&
      !['Escape', 'KeyP', 'KeyQ', 'KeyM', 'KeyH', 'Enter', 'Slash'].includes(k) &&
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
    if (app.mode === 'create') {
      if (k === 'Enter') ui('create-confirm');
      else if (k === 'Escape') ui('create-cancel');
      else if (/^Digit/.test(k)) app.selectedCharacter = Number(k.at(-1)) - 1;
      else if (k === 'ArrowLeft' || k === 'ArrowRight')
        app.selectedCharacter = mod(app.selectedCharacter + (k === 'ArrowRight' ? 1 : -1), characters.length);
      return;
    }
    if (k === 'Escape' || k === 'KeyP') {
      change(app.mode === 'play' ? 'help' : 'play');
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
    if (app.mode !== 'play') {
      if (k === 'Enter') change('play');
      return;
    }
    if (/^Digit/.test(k)) {
      ui('slot' + mod(Number(k.at(-1)) - 1, QUICK_SLOTS));
      return;
    }
    if (binds[k]) press(k, binds[k]);
  }
  function interactAt(x, y, reverse) {
    const d=decorAt(game,x,y);
    if (d?.item==='pump') {
      if (furnishingInRange(game,d)) {
        if (reverse) d.reverse=!d.reverse;
        else if (game.circuit.nodes.some(n=>n.kind==='pump' && n.x===d.x && n.y===d.y)) {
          tell(game,'Насос управляется сигналом',2);
          return true;
        } else d.enabled=!d.enabled;
        d.elapsed=0;
        game.used=true;
        save();
      }
      return true;
    }
    if (d && ['sign','rack','mannequin','bed','teleporter'].includes(d.item)) {
      if (furnishingInRange(game,d)) {
        app.travelPage=0;
        app.decor=d;
        app.signDraft=d.text ?? '';
        app.decorHint='';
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
    if (!pointerReady || app.mode==='play' && game.h.hp<=0) return;
    if(game.expedition && app.mode==='play') {
      if(secondary || game.expedition.boss) press(idKey,secondary?'use':'attack');
      return;
    }
    if (app.mode==='blueprint') {
      if (x<0 || y<0 || x>=game.viewWidth || y>=game.viewHeight) return;
      const before=game.blueprint;
      if (clickBlueprint(game,app,x,y,secondary,hit?.id)) closeEditor();
      else if (before!==game.blueprint) save();
      return;
    }
    if (app.mode==='circuit') {
      if (x<0 || y<0 || x>=game.viewWidth || y>=game.viewHeight) return;
      if (clickCircuit(game,app,x,y,secondary,hit?.id)) closeEditor();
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
      const kind=activeTool(game)?.kind;
      if (kind==='hammer' || kind==='shovel') {
        const request={x:x+app.cam,y:y-app.viewTop};
        if (secondary) interactAt(request.x,request.y,modifiers.shiftKey);
        else if (kind==='shovel') fresh.shovel=game.h.seriesTool;
        else if (furnitureTarget(blockTarget(game,request))) blocks.push(request);
        return;
      }
      const wall = game.h.tool === 1 && app.blockLayer === 'back';
      if (!wall && secondary && game.h.tool===1 && buckets.includes(app.blockMaterial) &&
          decorAt(game,x+app.cam,y-app.viewTop)?.item!=='pump') {
        const next=bucketAt(game,x+app.cam,y-app.viewTop,app.blockMaterial);
        if (next) {
          app.blockMaterial=next;
          game.used=true;
          save();
        }
        return;
      }
      if (!wall && secondary && interactAt(x + app.cam, y - app.viewTop,modifiers.shiftKey)) return;
      if (game.h.tool === 1) {
        const request = { x: x + app.cam, y: y - app.viewTop, place: !!secondary, layer: app.blockLayer, material: app.blockMaterial, finish: app.finish };
        if (secondary || blockTarget(game, request)?.ok) blocks.push(request);
        if (!wall && !secondary && !isTouch) mining.start(idKey, game.quickSlot);
      } else {
        press(idKey,secondary?'use':'attack',x+app.cam);
        if (!secondary && hasSelectedRod(game)) fresh.fishingAim={x:x+app.cam,y:y-app.viewTop};
      }
    }
  }
  function wheel(delta) {
    if (app.mode === 'pack' && app.chestCraft && !app.recipeBag && delta) {
      ui(delta > 0 ? 'recipes:next' : 'recipes:prev');
      return;
    }
    if (app.mode !== 'play' || !delta) return;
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
    game.viewWidth = width;
    game.viewHeight = height;
    if (app.mode === 'play') {
      const arena=game.expedition?.boss,boss=game.miniBoss,trip=game.expedition,claimed=game.greenPortal?.claimed;
      const priorLevel = level(game), priorCooldown=game.ultimateCooldown;
      const alreadyLearned = game.knowsSpark;
      carry += delta;
      timer += delta;
      while (carry >= STEP && !game.fallen) {
        carry -= STEP;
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
        if (game.openTailor) {
          delete game.openTailor;
          ui('pack');
          app.properties={mode:'scarf'};
          break;
        }
        if (game.openBeaconMenu) {
          delete game.openBeaconMenu;
          if (promptFor(game)?.type==='beaconMenu') {
            enterBeacon(app);
            change('beacon');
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
      if (game.fallen) change('death');
      else if ((pendingDefeat() && app.persistence) || timer >= 2 || game.ultimateCooldown>priorCooldown || level(game)!==priorLevel || arena!==game.expedition?.boss || game.miniBoss!==boss || trip!==game.expedition || claimed!==game.greenPortal?.claimed || (!alreadyLearned && game.knowsSpark)) {
        timer = 0;
        save();
      }
    }
    if (pendingDefeat() && (app.mode==='play' || app.mode==='death')) {
      deathRetry+=delta;
      if (deathRetry>=1) {deathRetry=0;save();}
    }
    if(!app.mute && started && app.mode==='play'){
      const fight=game.expedition?.boss;
      const next=fight?'boss_'+game.expedition.portal.biome+'_'+fight.phase:'music';
      if(next!==track){sound.play(next);track=next;}
    }
    if (!app.mute && started) for (const fx of game.sounds) sound.play(fx);
    game.sounds.length = 0;
    app.miningTarget = mining.active() && !game.h.action?.block?.place ? game.h.action?.block : null;
    const frame = draw(game, app, width, height);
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
          if (['wear:mainHand','wear:offHand','wear:ring1','wear:ring2','wear:accessory1','wear:accessory2','wear:accessory3'].includes(target?.id)) ui(target.id);
        }
      }
      if (packRepeat?.idKey === id) packRepeat = null;
      return held.delete(id);
    },
    status: () => ({ mode: app.mode, species: game.used ? game.h.species : null,
      combatOptions: { ...app.combatOptions },
      noclip: !!game.noclip, mute: app.mute,
      lit: game.lit, persistence: app.persistence }),
  };
}
