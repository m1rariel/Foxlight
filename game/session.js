import { lootAction } from './loot-window.js';
import { dialogueView, dialogueAction } from './dialogue.js';
import { meet } from './resident-journal.js';
import { browseHunt } from './hunt-book.js';
import { arenaTimeCost } from './boss-time.js';
import { miniTimeCost } from './mini-stage.js';

function combatTimeCost(game) {
  return game.expedition?arenaTimeCost(game.expedition,game.t):miniTimeCost(game.miniBoss);
}
import { activities } from './journey.js';
import { buyTalent, choose } from './talents.js';
import { beaconAction, beaconKey, enterBeacon } from './rare-event-beacon.js';
import { level } from './level.js';
import { presets, rulesFor, changeRule } from './difficulty.js';
import { learnTrial } from './spirit-trials.js';
import { learnIce, learnAdvanced } from './grimoire.js';
import { stationNames } from './workshop.js';
import { stationPixelAt } from './station-art.js';
import { moveChest } from './chest-placement.js';
import { CELL } from './grid.js';
import { chestName, nearbyChests, personalChest, isPersonalChest } from './chests.js';
import { workbenchInRange } from './craft.js';
import { bucketAt, buckets } from './buckets.js';
import { decorAt, signText, colors, textures } from './decor.js';
import { putDisplay, takeDisplay } from './display.js';
import { placement } from './placement.js';
import { blockTarget } from './terrain.js';
import { min, mod } from './art.js';
import { talkingTo, residentService, useFurnishing, createGame, STEP, tick, snapshot, toggleNoclip, tell, promptFor } from './world.js';
import { openBlueprint, clickBlueprint } from './blueprint.js';
import { openVillageTrade, villageTradeAction } from './village-trade.js';
import { canWire, openCircuit, clickCircuit } from './circuit.js';
import { renderer } from './render.js';
import { includes } from './ui.js';
import { characters } from './characters.js';
import { SIZES, GENERATOR_VERSION } from './generator.js';
import { QUICK_SLOTS } from './backpack.js';
import { placementSlot, resetSelection, heldMaterial, bindQuick, stockCount, syncInventory } from './inventory.js';
import { editPack, markRecipesRead, recipePage, selectSlot } from './pack-controls.js';
import { guideAction } from './guide-ui.js';
import { guideEvent } from './guide.js';
import { resetBook, locateRecipe, searchBook } from './recipe-book.js';
import { gearItems } from './gear.js';
import { activeTool, furnitureTarget } from './series-tools.js';
import { miningHold } from './mining-hold.js';
import { cycleFishingMode, hasSelectedRod } from './fishing.js';
import { combatOptions, combatRows } from './combat-options.js';

// These panels only change on input or resize. Pack additionally repeats held clicks.
const idlePanels = new Set([
  'dialogue','resident-book','guide','help','difficulty','abilities','quest','talents','journey','combat','hunt',
  'grimoire','beacon','village-trade','decor','blueprint','circuit',
]);

// Ignore one UTF-8 signature only for parsing. Keep the original revision for saving.
export function parseWorld(raw) {
  try { return JSON.parse(raw?.[0]==='\uFEFF'?raw.slice(1):raw); }
  catch { return null; }
}

// Advance the simulation in fixed steps. Input coordinates are in game pixels.
export function session({ storage, sound, fullscreen, touch = false, draw = renderer(), library, initialGame, initialSnapshot }) {
  const saveKey = 'foxlight.valley.v1';
  const combatKey = 'foxlight.combat.v1';
  const worldKey = 'foxlight.world.v2', activeKey = 'foxlight.active';
  function load(key) {
    const raw = storage.getItem(key);
    if (!raw) return null;
    return restore(key, parseWorld(raw));
  }
  function restore(key, data) {
    if (data?.version !== (key === worldKey ? 2 : 1)) return null;
    const loaded = createGame(data);
    // Keep party progress in the same revision as the terrain and host inventory.
    if (data.coopId) {
      loaded.coopId=data.coopId;
      loaded.coopProfiles=data.coopProfiles;
    }
    return loaded.used ? loaded : null;
  }
  let game;
  const app = {
    mode: 'play',
    managed: !!library,
    get preferenceWarning() { return library?.options.preferenceWarning; },
    get saveConflict() { return library?.options.saveConflict; },
    worldLabel: library?.worldLabel,
    slotMark: library?.slotMark,
    mute: false,
    combatOptions: combatOptions(),
    hits: [],
    cam: 0,
    px: -1,
    py: -1,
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
    if (initialGame?.guest || (initialGame && library && app.hasWorld)) {
      game = initialGame;
      game.used = true;
    } else if (library && initialSnapshot) {
      // The launcher just read the one file exposed by this scoped store.
      game = restore(preferWorld ? worldKey : saveKey, initialSnapshot);
    } else {
      game = preferWorld ? load(worldKey) || load(saveKey) : load(saveKey) || load(worldKey);
    }
  } catch {
    app.persistence = false;
  }
  // The launcher already loaded these preferences. A standalone session
  // reads them independently so neither can block saving a verified world.
  if (!library) {
    try {
      app.mute = storage.getItem(saveKey + '.mute') === '1';
    } catch { /* Keep sound enabled. */ }
    try {
      app.combatOptions = combatOptions(JSON.parse(storage.getItem(combatKey) || 'null'));
    } catch { /* Keep the default combat options. */ }
  }
  if (!game) {
    game = createGame();
    app.mode = 'create';
    app.replacing = app.hasWorld;
  }
  function applySettings() {
    if (!library) return;
    const {scale, fontHeight, weather, mute, combatOptions} = library.options;
    Object.assign(app, {scale, fontHeight, weather, mute, combatOptions});
  }
  applySettings();
  if (game.fallen) app.mode='death';
  const held = new Map();
  const casts = [];
  const blocks = [];
  const mining = miningHold();
  let packRepeat = null;
  let gearDrag = null;
  // Absorb only rounding at a frame boundary. Keep the fractional
  // remainder in carry so the simulation never gains time each frame.
  const frameEpsilon = 1e-10;
  let fresh = {},
    timer = 0,
    last = null,
    carry = 0,
    pointerReady = false,
    started = false;
  let track="music", persistedDefeat=0, deathRetry=0;
  // A failed snapshot can be retried. A failed initial read or slot selection
  // must not authorize writes to an unverified world.
  let retrySave = false;
  const pendingDefeat=()=> (game.defeatRevision??0)!==persistedDefeat;
  // Leaving or losing focus can fail even after the lethal frame was saved.
  const retryDeath=()=>app.mode==='death' && (pendingDefeat() || retrySave);
  function save() {
    if (game.guest) {
      if (pendingDefeat() && game.coopHost.saveGuestDefeat?.() !== false) {
        persistedDefeat=game.defeatRevision??0;
        deathRetry=0;
      }
      return;
    }
    if (!game.used || !pendingDefeat() && ((!app.persistence && !retrySave) || app.mode==='create' || app.mode==='worlds')) return;
    try {
      game.captureProfiles?.();
      const data=snapshot(game);
      if (game.coopId) {
        data.coopId=game.coopId;
        data.coopProfiles=game.coopProfiles;
      }
      if(library?.worldName) data.worldName=library.worldName;
      storage.setItem(game.mapSpec ? worldKey : saveKey, JSON.stringify(data));
      // A pause or inventory write is already a fresh snapshot. A failed
      // write must leave the upcoming autosave available for a retry.
      timer = 0;
      app.persistence = true;
      retrySave = false;
      deathRetry=0;
      persistedDefeat=game.defeatRevision??0;
      if (game.mapSpec) app.hasWorld = true;
      else app.hasValley = true;
    } catch {
      app.persistence = false;
      retrySave = true;
    }
  }
  function stopHold(id) {
    mining.stop(id);
    if (mining.active()) return;
    app.miningTarget = null;
    for (let i=blocks.length-1;i>=0;i--) if (blocks[i].automatic) blocks.splice(i,1);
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
    game.miniUseRefused=false;
    held.clear();
    casts.length = 0;
    blocks.length = 0;
    fresh = {};
    carry = 0;
  }
  function change(mode) {
    if (mode==='help') app.helpTab=0;
    if (mode==='quest') app.skillsOpen=false;
    if (game.fallen && mode==='play') mode='death';
    const previous = app.mode;
    if (mode==='pack' && game.directPlacement) resetSelection(game);
    clear();
    if (previous==='dialogue') delete app.talk;
    if (previous==='village-trade') delete app.villageTrade;
    if (previous === 'pack' && mode !== 'pack') {
      delete app.loot;
      app.remoteChest = false;
      delete app.properties;
      app.packSelection = null;
      if (app.chestCraft) {
        markRecipesRead(game, app);
        save();
      }
    }
    app.talentPick = null;
    app.mode = mode;
    app.hits = [];
    pointerReady = false;
    last = null;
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
      app.persistence = true;
    } catch {
      app.persistence = false;
      app.worldError = 'Не удалось сохранить выбор';
      if (game.fallen || app.mode === 'worlds') return;
    }
    if (next.mapSpec) app.hasWorld = true;
    else app.hasValley = true;
    retrySave = false;
    game = next;
    app.huntBosses=app.huntMajor=false;
    delete app.huntFishing;
    delete app.huntFromRod;
    delete app.treasureId;
    delete app.huntMessage;
    persistedDefeat=0;
    app.slope='slopeLeft';
    app.finish=null;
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
  function openService() {
    if (game.openVillageTrade) {
      const menu=openVillageTrade(game,game.openVillageTrade);
      delete game.openVillageTrade;
      if (menu) {
        app.villageTrade=menu;
        change('village-trade');
        return true;
      }
    }
    if (game.openTailor) {
      delete game.openTailor;
      ui('pack');
      app.properties={mode:'scarf'};
      return true;
    }
  }
  function ui(id, secondary = false, modifiers = {}) {
    if ((app.mode==='help' && /^help:[012]$/.test(id)) || (app.mode==='quest' && id==='skills')) {
      if (id==='skills') app.skillsOpen=!app.skillsOpen;
      else app.helpTab=Number(id.slice(-1));
      app.hits=[];
      pointerReady=false;
      return;
    }
    if (game.guest && ['worlds','new','settings','fullscreen','mute'].includes(id)) return;
    if(id.startsWith('guide:') && ['play','quest','guide'].includes(app.mode)) {
      if(id.startsWith('guide:recipe:')) {
        change('play');
        ui('pack');
        ui('craft');
        locateRecipe(game,app,id.slice(13));
        return;
      }
      const previous=app.mode;
      if(guideAction(game,app,id)) {
        const next=app.mode;
        app.mode=previous;
        if(next!==previous)change(next);
        else {app.hits=[];pointerReady=false;}
        // Paging only changes the current view. Avoid serializing the world on each arrow.
        if ((previous==='guide' || next==='guide') && !/^guide:(nav|page|chapter|tracked)(:|$)/.test(id)) save();
      }
      return;
    }
    if(app.mode==='quest' && id==='resident-book') {
      app.residentIndex=0;
      return change('resident-book');
    }
    if(app.mode==='resident-book') {
      if(id==='talk-close')return change('quest');
      const count=Object.keys(game.residentJournal).length;
      if(count && (id==='talk-prev'||id==='talk-next'))
        app.residentIndex=mod(app.residentIndex+(id==='talk-next'?1:-1),count);
      return;
    }
    if(app.mode==='dialogue') {
      if(secondary)return;
      const {role}=app.talk;
      if(id==='talk-close' || !talkingTo(game,role))return change('play');
      if(id==='talk-service') {
        if(!dialogueView(game,app).service)return;
        residentService(game,role);
        change('play');
        save();
        openService();
        return;
      }
      dialogueAction(game,app,id);
      app.hits=[];
      pointerReady=false;
      save();
      return;
    }
    if (library && (id==='new' || id==='worlds' || id==='settings')) {
      if (app.mode!=='help' && app.mode!=='death') return;
      if (id==='settings') {
        app.hits = [];
        pointerReady = false;
        return library.settings();
      }
      save();
      if (app.persistence && !pendingDefeat()) library.leave();
      return;
    }
    if (app.mode==='death') {
      if (!['worlds','new'].includes(id)) return;
      if (pendingDefeat()) save();
      if (pendingDefeat()) return;
    }
    if(app.mode==='play' && id==='fishing-guide'){
      if(!secondary && !fresh.attack && !game.fishing && hasSelectedRod(game)){
        app.huntFromRod=true;
        browseHunt(app,'hunt-rod',game);
        change('hunt');
      }
      return;
    }
    if (app.mode==='play' && (id==='fishing-prev' || id==='fishing-next')) {
      if (!secondary && !fresh.attack && cycleFishingMode(game,id==='fishing-next'?1:-1) && !app.mute)
        sound.play('click');
      return;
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
    if (app.mode==='beacon') {
      if (secondary) return;
      const result=beaconAction(game,app,id,()=>promptFor(game)?.type==='beaconMenu');
      if(result==='close' || result==='started')change('play');
      if(result==='save' || result==='started')save();
      return;
    }
    if (app.mode==='quest' && id==='journey' && game.journey) return change('journey');
    if (app.mode==='journey') {
      if(id==='quest')return change('quest');
      if(!secondary && id.startsWith('activity:') && activities.includes(id.slice(9))) {
        game.journey.activity=id.slice(9);
        save();
      }
      return;
    }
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
    if (app.mode==='help' && id==='hunt') return change('hunt');
    if (app.mode==='hunt') {
      if (id==='hunt-back') {
        delete app.huntMessage;
        delete app.treasureId;
        delete app.huntFishing;
        const fromRod=app.huntFromRod;
        delete app.huntFromRod;
        return change(fromRod?'play':'help');
      }
      if(!secondary && browseHunt(app,id,game))save();
      return;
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
        app.combatSaveError = !library;
      }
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
    if (id.startsWith('slot')) stopMining();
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
      } else if (id==='decor-prev' || id==='decor-next') {
        app.decorPage+=id==='decor-next'?1:-1;
        app.decorHint='';
        app.hits=[];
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
    if (app.mode === 'worlds') return worldMenu(id);
    if (id === 'pack') {
      if (app.mode === 'play') {
        syncInventory(game);
        guideEvent(game,'pack');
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
        if (id==='install' && game.directPlacement) return change('play');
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
      if(library) library.options.mute=app.mute;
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
    } else if (id==='wallLayer') {
      stopMining();
      app.blockLayer = app.blockLayer === 'front' ? 'back' : 'front';
    } else if (id==='slopeLeft' || id==='slopeRight') {
      app.slope=id;
    } else if (id.startsWith('decor:paint:')) {
      const [,,color,texture]=id.split(':');
      if (colors.includes(color) && textures.includes(texture)) app.finish={color,texture};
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
    if (id==='KeyE' && !held.has(id)) game.miniUseRefused=false;
    held.set(id, { key, aim });
    // Preserve a tap between two slowed simulation steps, just like jump.
    if (['left','right','down','guard','charge'].includes(key)
        && combatTimeCost(game)>1) fresh[key]=true;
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
    if(input.use)input.talk=true;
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
  // AppKit asks about commands while its menus are open. Never send a trial key.
  function commandEnabled(k) {
    if (k==='Backspace') {
      if (app.mode==='decor') return app.decor?.item==='sign' && !!app.signDraft;
      if (app.mode!=='pack' || app.stashMenu || app.movingChest) return false;
      if (app.chestNameDraft!=null) return !!app.chestNameDraft;
      return !!(app.chestCraft && app.recipeTyping && app.recipeQuery);
    }
    if (app.mode==='blueprint') return k==='Minus';
    if (app.mode==='circuit') return k==='Equal';
    if (app.mode==='pack') return k==='KeyB' && app.chestNameDraft==null &&
      !(app.chestCraft && app.recipeTyping) && !app.stashMenu && !app.movingChest;
    if (['help','quest','journey','talents'].includes(app.mode)) return ['KeyH','KeyQ','KeyM'].includes(k);
    if (app.mode!=='play' || game.h.hp<=0 || app.movingChest) return false;
    if (k==='KeyH' || k==='KeyM') return true;
    if (game.expedition) return false;
    if (k==='Minus' || k==='Equal') return !(game.respawn>0);
    return k==='KeyQ' || k==='KeyB' || k==='KeyN';
  }
  function keyDown(k, characters = '') {
    if(app.loot){
      if(['Escape','KeyB','Tab','KeyE'].includes(k))change('play');
      else if(k==='Enter' && lootAction(game,app,'collect'))save();
      return true;
    }
    if(app.mode==='guide') {
      if(['Escape','KeyQ','KeyG'].includes(k))ui('guide:close');
      else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(k)) ui('guide:nav:'+k);
      return true;
    }
    if(app.mode==='help' && (k==='ArrowLeft' || k==='ArrowRight')) {
      ui('help:'+mod((app.helpTab ?? 0)+(k==='ArrowRight'?1:-1),3));
      return true;
    }
    if(app.mode==='quest' && k==='Tab') { ui('skills'); return true; }
    if(app.mode==='quest' && k==='KeyG') { ui('guide:open'); return true; }
    if(app.mode==='quest' && k==='KeyJ') { ui('resident-book'); return true; }
    if(app.mode==='dialogue' || app.mode==='resident-book') {
      if(app.mode==='resident-book' && k==='KeyQ') {change('play');return true;}
      const action=app.mode==='resident-book' ? {ArrowLeft:'prev',ArrowRight:'next'}[k] :
        {Enter:'main',KeyS:'service',Digit1:'answer:0',Digit2:'answer:1',Digit3:'answer:2'}[k];
      if(k==='Escape')ui('talk-close');
      else if(action)ui('talk-'+action);
      return true;
    }
    if (app.mode==='death') {
      if (k==='Enter') ui('worlds');
      return true;
    }
    if (app.mode==='play' && game.h.hp<=0) return true;
    if (app.mode==='hunt') {
      const action={Escape:'back',ArrowLeft:'prev',ArrowRight:'next',ArrowUp:'up',ArrowDown:'down',Tab:'toggle',
        Enter:'claim',KeyT:'treasures',KeyH:'hint',KeyF:'fishing'}[k];
      if (action) ui('hunt-'+action);
      return true;
    }
    if (app.mode==='help' && k==='KeyL') { ui('hunt'); return true; }
    if (app.mode === 'help' && k === 'KeyC') {
      ui('combat');
      return true;
    }
    if (app.mode === 'combat') {
      if (k === 'Escape' || k === 'Enter') ui('combat-back');
      else if (/^Digit[1-8]$/.test(k)) ui('combat-' + combatRows[Number(k.at(-1)) - 1][0]);
      return true;
    }
    if (app.mode==='blueprint' || app.mode==='circuit') {
      if (k==='Escape' || k===(app.mode==='blueprint'?'Minus':'Equal')) closeEditor();
      return true;
    }
    if(app.difficultyOpen){
      if(k==='Escape'||k==='Enter')ui('difficulty-close');
      else if(/^Digit[1-4]$/.test(k))ui('preset-'+(Number(k.at(-1))-1));
      return true;
    }
    if(game.expedition && app.mode==='play' &&
       !['left','right','jump','use','down'].includes(binds[k]) &&
       !(game.expedition.trail && ['attack','slash','guard','charge','special'].includes(binds[k])) &&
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
    if (k==='KeyT' && app.mode==='quest' && game.journey) {
      change('journey');
      return true;
    }
    if (k === 'KeyN' && app.mode === 'play') {
      if (game.guest || game.party) return true;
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
    if (app.mode==='play' && (k==='Minus' || k==='Equal')) {
      if (game.respawn>0 || game.h.hp<=0) return true;
      if (k==='Equal' && !canWire(game)) {
        tell(game,'Установи механизм, сундук или дверь',3);
        return true;
      }
      const mode=k==='Minus'?'blueprint':'circuit';
      app[mode]=mode==='blueprint'?openBlueprint(game):openCircuit(game);
      change(mode);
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
      } else if (!game.chests.some(c => isPersonalChest(game,c))) {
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
    if (k==='Escape' && app.mode==='play' && game.directPlacement) {
      resetSelection(game);
      return true;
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
      if (game.h.hp>0 && !game.noclip && Math.hypot(d.x+8-game.h.x,d.y+8-game.h.y+16)<=3*CELL) {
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
      if (Math.hypot(d.x+8-game.h.x,d.y+8-game.h.y+16)<=3*CELL) {
        app.decorPage=0;
        app.decor=d;
        app.signDraft=d.text ?? '';
        app.decorHint='';
        change('decor');
      }
      return true;
    }
    const contains = o => x >= o.x - CELL/2 && x < o.x + CELL/2 && y >= o.y - CELL && y < o.y;
    const chest = game.chests.find(contains);
    // A neighbouring fixture owns its cell, even under a wider worktop.
    let bench = game.workbenches.find(contains) ?? game.stations.find(contains);
    if (!chest && !bench && !d) {
      // Outside the base cells, pick the topmost pixel in paintDiscoveries.
      const topmost = list => {
        for (let i=list.length-1;i>=0;i--)
          if (stationPixelAt(list[i], x, y)) return list[i];
      };
      bench = topmost(game.workbenches) ?? topmost(game.stations);
    }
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
  function movePointer(x,y) {
    // A held stack follows the cursor, and the next move can clear a hint.
    // Chest and workshop tooltips also follow a slot, not the exact pixel.
    const idlePack = app.mode==='pack' && !app.packSelection && !app.packHint &&
      !app.stashMenu && !app.properties && !packRepeat && !gearDrag;
    // The book may also show condition hints outside its buttons.
    const buttonsOnly = app.mode==='combat' || app.mode==='journey' ||
      idlePack || ((app.mode==='help' || app.mode==='quest') && !game.h.conditions);
    if (!buttonsOnly || !pointerReady || app.movingChest) return {hit:!!point(x,y),redraw:true};
    const previous=app.hits.find(v => includes(v,app.px,app.py));
    const current=point(x,y);
    return {hit:!!current,redraw:previous!==current};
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
    if(app.loot){
      if(hit?.id==='pack')change('play');
      else if(hit){
        if(lootAction(game,app,hit.id,modifiers.shiftKey,secondary))save();
        if(hit.id.startsWith('loot:') && app.packSelection)
          gearDrag={idKey,selection:app.packSelection};
      }else app.packSelection=null;
      return;
    }
    if (app.mode==='blueprint' || app.mode==='circuit') {
      if (x<0 || y<0 || x>=game.viewWidth || y>=game.viewHeight) return;
      const click=app.mode==='blueprint'?clickBlueprint:clickCircuit;
      const before=game.blueprint;
      if (click(game,app,x,y,secondary,hit?.id)) closeEditor();
      else if (before!==game.blueprint) save();
      return;
    }
    if(game.expedition && app.mode==='play') {
      if(secondary || game.expedition.boss || game.expedition.trail) press(idKey,secondary?'use':'attack');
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
          // An idle pack may have skipped frames for minutes. Start the
          // repeat delay at the first new frame, not at the last idle one.
          last = null;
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
      const item=heldMaterial(game);
      const request={x:x+app.cam,y:y-app.viewTop};
      const wall=(game.h.tool===1 && app.blockLayer==='back') || (item && placement(item,app).layer==='back');
      if (secondary && buckets.includes(item) && decorAt(game,request.x,request.y)?.item!=='pump') {
        const index=game.quickSlot;
        const next=bucketAt(game,request.x,request.y,item);
        if (next) {
          bindQuick(game,index,{slot:game.pack.cells.findIndex(c=>c?.item===next)});
          selectSlot(game,app,index);
          game.used=true;
          save();
        }
        return;
      }
      if (!wall && secondary && interactAt(request.x,request.y,modifiers.shiftKey)) return;
      if (item) {
        if (secondary) blocks.push({...request,...placement(item,app),slot:placementSlot(game)});
      } else if (game.h.tool === 1) {
        if (secondary) return;
        request.layer=app.blockLayer;
        const target=blockTarget(game,request);
        if (target?.hint) { guideEvent(game,'pick',target.hint); tell(game,target.hint); return; }
        if (target?.ok) {
          if (!target.decor && !target.finish) request.automatic=true;
          blocks.push(request);
        }
        mining.start(idKey, game.quickSlot, !wall && !isTouch);
      } else {
        press(idKey,secondary?'use':'attack',x+app.cam);
        if (!secondary && hasSelectedRod(game)) fresh.fishingAim={x:x+app.cam,y:y-app.viewTop};
      }
    }
  }
  function wheel(delta) {
    if (app.mode==='hunt' && delta) return ui(delta>0?'hunt-next':'hunt-prev');
    if (app.mode === 'pack' && app.chestCraft && !app.recipeBag && delta) {
      // Scrolling the list behind an editor would turn the next typed
      // letter into a shortcut, even when there is no other page.
      if (app.recipeTyping || app.stationMenu) return null;
      // A refused page turn must not reset the selected crafting batch.
      // During rapid scrolling the previous frame's arrows may be stale.
      const id=delta>0 ? 'recipes:next' : 'recipes:prev';
      if (pointerReady) {
        if (!app.hits.some(hit=>hit.id===id)) return null;
      } else {
        const {page,pages}=recipePage(game,app);
        if (delta>0 ? page+1>=pages : page===0) return null;
      }
      ui(id);
      return;
    }
    // The Mac host treats null as a no-op, leaving any pending frame intact.
    if (app.mode !== 'play' || !delta || game.h.hp<=0 || game.respawn>0 || (game.expedition && !game.expedition.boss)) return null;
    stopMining();
    const direction = Math.sign(delta);
    // With no selection, enter from the first or last shortcut.
    const start = game.quickSlot < 0 && direction < 0 ? 0 : game.quickSlot;
    for (let step=1;step<=QUICK_SLOTS;step++) {
      const i = mod(start + direction * step, QUICK_SLOTS);
      if (selectSlot(game, app, i)) break;
    }
  }
  function blur() {
    app.movingChest = null;
    app.packSelection = null;
    if (app.mode === 'play') change('help');
    else {
      clear();
      save();
    }
    last = null;
  }
  function frame(now, width, height) {
    const delta = last !== null ? min((now - last) / 1000, 0.08) : 0;
    last = now;
    if (packRepeat) {
      const hit = app.hits.find(v => includes(v, app.px, app.py));
      if (app.mode !== 'pack' || !app.packSelection || app.chestId !== packRepeat.chestId ||
          packTarget(hit?.id) !== packTarget(packRepeat.id)) packRepeat = null;
      else {
        packRepeat.wait -= delta;
        if (packRepeat.wait <= 0) {
          const repeat = packRepeat, before = app.packSelection.count;
          ui(hit.id, true, { ...repeat.modifiers, repeat: true });
          repeat.wait += 0.08;
          // A fully reserved source or full destination cannot advance either.
          if (!app.packSelection || app.packSelection.count === before) packRepeat = null;
        }
      }
    }
    game.viewWidth = width;
    game.viewHeight = height;
    if (app.mode === 'play' || (!game.guest && game.guests?.size && !game.fallen)) {
      const arena=game.expedition?.boss,boss=game.miniBoss,trip=game.expedition,claimed=game.greenPortal?.claimed;
      const {treasureRevision,anglerRevision}=game;
      const priorLevel = level(game), priorCooldown=game.ultimateCooldown;
      const priorDefeat=game.defeatRevision;
      const alreadyLearned = game.knowsSpark;
      const alreadyReadClue=game.keeperNoteRead, finaleCompleted=game.finale?.completed;
      carry += delta;
      timer += delta;
      while (carry >= STEP - frameEpsilon && !game.fallen) {
        const cost=STEP*combatTimeCost(game);
        if(carry<cost-frameEpsilon)break;
        carry -= cost;
        const previous = game.quickSlot;
        tick(game, STEP, app.mode==='play'?controls():{});
        if(game.openLoot){
          const loot=game.openLoot;
          delete game.openLoot;
          if(!game.fallen && game.h.hp>0){
            ui('pack');
            app.loot={...loot,page:0};
            break;
          }
        }
        if(game.openDialogue) {
          const role=game.openDialogue;
          delete game.openDialogue;
          if(talkingTo(game,role)) {
            app.talk={role,greetings:meet(game,role)};
            game.used=true;
            change('dialogue');
            break;
          }
        }
        if(openService())break;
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
      // A new rescue deserves its own write even if an earlier snapshot failed.
      const newDefeat=priorDefeat!==game.defeatRevision;
      if (newDefeat) deathRetry=0;
      if (game.fallen) change('death');
      else if (anglerRevision!==game.anglerRevision || treasureRevision!==game.treasureRevision || (pendingDefeat() && (newDefeat || app.persistence)) || timer >= 2 - frameEpsilon || game.ultimateCooldown>priorCooldown || level(game)!==priorLevel || arena!==game.expedition?.boss || game.miniBoss!==boss || trip!==game.expedition || claimed!==game.greenPortal?.claimed || (!alreadyLearned && game.knowsSpark) || (!alreadyReadClue && game.keeperNoteRead) || (!finaleCompleted && game.finale?.completed)) {
        timer = 0;
        save();
      }
    }
    if ((app.mode==='play' && pendingDefeat()) || retryDeath()) {
      deathRetry+=delta;
      if (deathRetry>=1-frameEpsilon) {deathRetry=0;save();}
    }
    if(!app.mute && started && app.mode==='play'){
      const fight=game.expedition?.boss;
      const next=fight?'boss_'+game.expedition.portal.biome+'_'+fight.phase:'music';
      if(next!==track){sound.play(next);track=next;}
    }
    if (!app.mute && started) for (const fx of game.sounds) sound.play(fx);
    game.sounds.length = 0;
    app.miningTarget = game.h.action?.mining ? game.h.action.block : null;
    if (app.mode==='beacon' && app.beaconTab==='rewards') {
      app.inspectionTime=app.combatOptions.particles==='off'?0:Math.min(2.4,(app.inspectionTime??0)+delta);
    }
    const frame = draw(game, app, width, height);
    pointerReady = true;
    return frame.bytes;
  }
  return { world: game, clear, frame, save, blur, keyDown, commandEnabled, point, movePointer, pointerDown, wheel, applySettings,
    release: (id, x = app.px, y = app.py) => {
      if (id==='KeyE') game.miniUseRefused=false;
      stopHold(id);
      if (gearDrag?.idKey === id) {
        const {selection} = gearDrag;
        gearDrag = null;
        if (app.mode === 'pack' && !app.chestOpen && !app.stashMenu && app.packSelection === selection) {
          const target = point(x, y);
          if(app.loot){
            if(target?.id.startsWith('bag:')){
              if(lootAction(game,app,target.id))save();
            }else if(target?.id!=='loot:'+selection.slot)app.packSelection=null;
          }else if (['wear:mainHand','wear:offHand','wear:ring1','wear:ring2','wear:accessory1','wear:accessory2','wear:accessory3'].includes(target?.id)) ui(target.id);
        }
      }
      if (packRepeat?.idKey === id) packRepeat = null;
      return held.delete(id);
    },
    needsTimedFrame: () => app.mode === 'pack' ? !!packRepeat :
      app.mode === 'death' ? retryDeath() :
      app.mode==='beacon' ? app.beaconTab==='rewards' && app.combatOptions.particles!=='off' && app.inspectionTime<2.4 :
      !idlePanels.has(app.mode),
    status: () => ({ mode: app.mode, species: game.used ? game.h.species : null,
      noclip: !!game.noclip, mute: app.mute,
      combatOptions: { ...app.combatOptions },
      lit: game.lit, persistence: app.persistence, saveConflict: app.saveConflict }),
  };
}
