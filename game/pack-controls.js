import { guideEvent } from './guide.js';
import { canInstall } from './placement.js';
import { heroNumber } from './combat-numbers.js';
import { seriesOrRegalia } from './series.js';
import { isFang } from './fang.js';
import { ancientItem, isAncient } from './ancient-items.js';
import { editProperties } from './property-panel.js';
import { locateRecipe, markRecipesRead, navigateBook, recipePageEntries, resetBook } from './recipe-book.js';
export { markRecipesRead, recipePage, recipePageEntries } from './recipe-book.js';
import { isStationKit } from './workshop.js';
import { activeEffect, consumable, descriptionOfEffect, startEffect } from './consumables.js';
import { clampVitals, vitalLimit, syncRingBonuses } from './vitals.js';
import { removeStock } from './inventory.js';
import { identifyBow, syncBow, durability } from './bow.js';
import { makeFixture, RECIPES, repairBow, nearWorkbench } from './craft.js';
import { placeChest, placeWorkbench, placeStation } from './chest-placement.js';
import { chestBulk } from './chest-bulk.js';
import { assignPersonal, remoteAction } from './raccoon-talents.js';
import { chestName, nearbyChests, isPersonalChest, personalChest } from './chests.js';
import { cursorClick } from './stack-cursor.js';
import { stash } from './chest-transfer.js';
import { changeGear, gearItems } from './gear.js';
import { expand, sortBackpack } from './backpack.js';
import { activateTool, packSection, itemName, bindQuick, quickItem, resetSelection, toolFor } from './inventory.js';

// Quick slots select existing actions. Costs and timing stay in the simulation.
export function selectSlot(g, app, index) {
  const id = quickItem(g, index);
  if (!id) return false;
  if (id === 'fangBlade') {
    const blade = g.pack.cells[g.pack.quick[index].slot];
    if (!isFang(blade)) return false;
    const hand = g.gear.offHand === id ? 'offHand' : 'mainHand';
    if (g.gear[hand] !== id || g.equippedFangId !== blade.instanceId) {
      g.gear = changeGear(g.gear, hand, id);
      g.equippedFangId = blade.instanceId;
      syncBow(g);
      syncRingBonuses(g);
    }
    activateTool(g, id);
    g.quickSlot = index;
    return true;
  }
  const starter=['sword','pickaxe','axe'].includes(id);
  const ancient = ancientItem(id) && g.pack.cells[g.pack.quick[index].slot];
  if (ancientItem(id) && !isAncient(ancient)) return false;
  const swapAncient = ancient && g.equippedAncientId!==ancient.instanceId;
  const equip = seriesOrRegalia(id)?.tool!=null || ancient || (starter && (seriesOrRegalia(g.gear?.mainHand) || ancientItem(g.gear?.mainHand)));
  if (equip && (g.gear.mainHand!==id || swapAncient)) {
    g.gear=changeGear(g.gear,'mainHand',id);
    if (ancient) g.equippedAncientId=ancient.instanceId;
    syncBow(g);
    syncRingBonuses(g);
  }
  if(id==='sword')activateTool(g,id);
  else {
    delete g.h.offHandTool;
    delete g.h.starterSword;
    g.h.tool = toolFor(id);
  }
  delete g.directPlacement;
  g.quickSlot = index;
  return true;
}

function editGear(g, app, id, secondary) {
  const slot = id.slice(5);
  const old = g.gear[slot];
  const hand = slot === 'mainHand' || slot === 'offHand';
  if (secondary) {
    if (hand && old && toolFor(old)!==null) {
      activateTool(g, old);
      app.packSelection = null;
      app.packHint = 'В руке · ' + itemName(old);
    }
    return false;
  }
  const held = app.packSelection;
  const item = held?.item ?? null;
  if (held && (held.chestId !== undefined || !Object.hasOwn(gearItems, item) ||
      !Number.isInteger(held.slot) || held.slot < 0 || !Object.hasOwn(g.pack.cells, held.slot) ||
      g.pack.cells[held.slot]?.item !== item || !(g.pack.cells[held.slot].count >= 1) ||
      (ancientItem(item) && !isAncient(g.pack.cells[held.slot])))) {
    app.packHint = 'Не подходит для этого слота';
    return false;
  }
  const next = changeGear(g.gear, slot, item);
  const bow=item==='bow'?g.pack.cells[held.slot]:null;
  const fangId=item==='fangBlade'?g.pack.cells[held.slot].instanceId:undefined;
  const swapFang=old==='fangBlade' && item===old && g.equippedFangId!==fangId;
  const ancient=slot==='mainHand' && ancientItem(item) && g.pack.cells[held.slot];
  const swapAncient=ancient && item===old && g.equippedAncientId!==ancient.instanceId;
  if (next === g.gear && !swapFang && !swapAncient && !(bow && old==='bow' && bow.bowId!==g.equippedBowId)) {
    app.packHint = item ? (item === old ? 'Уже надето' : 'Не подходит для этого слота') : 'Слот пуст';
    return false;
  }
  g.gear = next;
  if (ancient) g.equippedAncientId=ancient.instanceId;
  if(item==='fangBlade') g.equippedFangId=fangId;
  if(bow)g.equippedBowId=identifyBow(g,bow);
  syncBow(g);
  syncRingBonuses(g);
  if (hand && item && toolFor(item)!==null) activateTool(g, item);
  else if (hand && g.h.tool === toolFor(old)) resetSelection(g);
  app.packSelection = null;
  app.packHint = item ? itemName(item) + ' · ' + gearItems[item].effect : 'Снято · ' + itemName(old);
  return true;
}

function editChest(g, app, id, secondary, modifiers) {
  if (id === 'chestCraft') {
    markRecipesRead(g, app);
    app.packSelection = null;
    app.chestCraft = !app.chestCraft;
    resetBook(app);
    app.packHint = '';
    return false;
  }
  if (app.chestCraft) {
    if (/^(recipes|recipe|link|station):/.test(id)) {
      navigateBook(g,app,id);
      return false;
    }
    app.recipeTyping = false;
    if (/^batch:[1-5]$/.test(id)) {
      const {current,entries} = recipePageEntries(g,app);
      const count = Number(id.slice(6));
      if (current?.known && entries.includes(current) && count <= current.maxBatch) {
        app.batch = {id:current.recipe.id, count};
        app.packHint = '';
      }
      return false;
    }
    if (/^craftCell:[0-9]+$/.test(id)) {
      return !!app.recipeBag && cursorClick(g,app,null,false,Number(id.slice(10)),secondary,modifiers);
    }
    const legacy = {makeWorkbench:'workbench', makeChest:'chest', placeWorkbench:'workbench', placeChest:'chest'};
    const recipe = /^(make|place):/.test(id) ? RECIPES.find(r => id === 'make:' + r.id || id === 'place:' + r.id) : null;
    const product = legacy[id] ?? recipe?.output.item;
    if (recipe && ['workbench','chest'].includes(product)) return false;
    if (!product || (id.startsWith('place:') && !isStationKit(product))) return false;
    const { current:info, entries } = recipePageEntries(g, app);
    if (!info?.known || !entries.includes(info) || info.recipe.output.item !== product ||
        (recipe && recipe.id !== info.recipe.id)) return false;
    const viewed = app.recipeBag || app.stationMenu ? [info] : entries;
    const bench = product === 'workbench';
    if (app.packSelection) {
      app.packHint = 'На курсоре есть предмет';
      return false;
    }
    if (id.startsWith('make')) {
      if(!info.stationReady)guideEvent(g,'station',info.recipe.id);
      const made = info.ready && makeFixture(g,product,info.batches,info.recipe.id);
      if(made && gearItems[product])guideEvent(g,'equip');
      if(made && product==='copper')guideEvent(g,'smelt');
      if(!made && info.stationReady && !info.missingTool && !info.costs.some(c=>c.missing))guideEvent(g,'full');
      if (made) locateRecipe(g,app,info.recipe.id);
      if (made && app.recipeFilter === 'ready') {
        for (const entry of viewed) if (entry.known) g.newRecipes?.delete(entry.recipe.id);
      }
      const shortage = info.costs.find(cost => cost.missing);
      app.packHint = made ? (product === 'workbench' ? 'Верстак готов' : product === 'chest' ? 'Сундук готов' : itemName(product) + ' · готово' + (info.batches>1 ? ' '+info.recipe.output.count : ''))
        : !info.stationReady ? 'Нужна станция · ' + info.recipe.station
        : info.missingTool ? info.missingTool
        : shortage ? 'Не хватает · ' + itemName(shortage.item) + ' ' + shortage.missing : 'Нет места в рюкзаке';
      return made;
    }
    if (id.startsWith('place')) {
      const placed = id.startsWith('place:') ? placeStation(g, product) : bench ? placeWorkbench(g) : placeChest(g);
      if (placed) locateRecipe(g,app,info.recipe.id);
      if (placed && app.recipeFilter === 'ready') {
        for (const entry of viewed) if (entry.known) g.newRecipes?.delete(entry.recipe.id);
      }
      if (placed && product === 'chest' && !app.chestId) app.chestId = g.chests.at(-1).id;
      const name = itemName(product);
      app.packHint = placed ? name + ' · установлено'
        : info.kits ? 'Нужна свободная площадка перед героем' : 'Сначала создай · ' + name;
      return placed;
    }
    return false;
  }
  const nearby = nearbyChests(g);
  if (id.startsWith('chest:')) {
    const target = nearby.find(c => id === 'chest:' + c.id);
    if (target) { app.packSelection = null; app.chestId = target.id; }
    app.packHint = '';
    return false;
  }
  const chest = nearby.find(c => c.id === app.chestId) ?? nearby[0];
  if (!chest) return false;
  if (app.chestId != null && chest.id !== app.chestId &&
      ['moveChest','renameChest','lootAll','depositAll','restock','sortChest'].includes(id)) return false;
  if (id === 'assignChest') {
    if (g.h.species !== 'raccoon' || chest.id !== app.chestId || isPersonalChest(g,chest) || secondary) return false;
    assignPersonal(g,chest);
    app.packHint = '';
    return true;
  }
  if (id === 'moveChest') {
    if (!chest.slots.some(Boolean)) {
      app.movingChest = chest.id;
      app.packSelection = null;
      app.packHint = '';
    }
    return false;
  }
  if (id === 'renameChest') {
    app.packSelection = null;
    app.chestId = chest.id;
    app.chestNameDraft = chest.name ?? '';
    app.packHint = '';
    return false;
  }
  return editContents(g,app,chest,id,secondary,modifiers);
}

function editContents(g,app,chest,id,secondary,modifiers) {
  if (['lootAll','depositAll','restock','sortChest'].includes(id)) {
    app.packSelection = null;
    const moved = chestBulk(g,chest,id);
    app.packHint = id === 'sortChest' ? 'Порядок обновлён'
      : moved ? 'Перенесено · ' + moved : 'Нет места или подходящих вещей';
    return moved > 0;
  }
  if (id === 'packPage' && g.pack.cells.length>30) {
    app.packPage = app.packPage ? 0 : 1;
    app.packHint = '';
    return false;
  }
  const hit = /^(take|deposit:([^:]*)):([0-9]+)$/.exec(id);
  if (hit) {
    const slot = Number(hit[3]);
    if (hit[1] !== 'take' && (g.pack.cells[slot]?.item ?? '') !== hit[2]) return false;
    return cursorClick(g,app,chest,hit[1] === 'take',slot,secondary,modifiers);
  }
  return false;
}

export function editPack(g, app, id, secondary, modifiers = {}) {
  if (app.packSelection?.replace && id!=='confirmConsume') {
    delete app.packSelection.replace;
    if (id==='cancelConsume') return false;
  }
  if (app.properties || id.startsWith('property:')) return editProperties(g,app,id,secondary);
  if (id === 'pack') {
    markRecipesRead(g, app);
    return false;
  }
  if (app.remoteChest && id !== 'chests') {
    const chest = personalChest(g);
    if (!app.chestOpen || !chest || chest.id !== app.chestId) return false;
    if (id==='matchChest' || id.startsWith('personal:')) return remoteAction(g,app,chest,id,secondary);
    return editContents(g,app,chest,id,secondary,modifiers);
  }
  if (app.chestNameDraft != null) {
    if (id !== 'saveName' && id !== 'cancelName') return false;
    const name = chestName(app.chestNameDraft).trim();
    app.chestNameDraft = null;
    const chest = nearbyChests(g).find(c => c.id === app.chestId);
    if (!chest || id !== 'saveName' || (chest.name ?? '') === name) return false;
    if (name) chest.name = name;
    else delete chest.name;
    return true;
  }
  if (app.stashMenu && id === 'stashCancel') {
    app.stashMenu = false;
    return false;
  }
  if (app.stashMenu || (id === 'stash' && app.chestOpen && !app.chestCraft)) {
    if (app.stashMenu) {
      if (!['stash:all','stash:item','stash:category'].includes(id)) return false;
      app.stashMode = id.slice(6);
      app.stashMenu = false;
    }
    app.packSelection = null;
    const nearby = nearbyChests(g);
    const moved = stash(g, nearby, app.stashMode);
    app.packHint = moved ? 'Перенесено · ' + moved :
      nearby.length ? 'Нет места или подходящих вещей' : 'Сундуков рядом нет';
    return moved > 0;
  }
  if (id === 'stashMenu' && !app.chestCraft) {
    app.stashMenu = true;
    app.packHint = '';
    return false;
  }
  if (id === 'chests' || id === 'craft') {
    markRecipesRead(g, app);
    resetBook(app);
    app.remoteChest = app.directStorage = false;
    app.directCraft = app.chestCraft = id === 'craft';
    app.chestOpen = app.chestCraft || !app.chestOpen;
    app.chestId = nearbyChests(g)[0]?.id;
    app.packSelection = null;
    app.packHint = '';
    return false;
  }
  if (app.chestOpen) return editChest(g, app, id, secondary, modifiers);
  if (id.startsWith('wear:')) return editGear(g, app, id, secondary);
  if (['filter:all','filter:materials','filter:equipment'].includes(id)) {
    app.packFilter = id.slice(7);
    app.packHint = '';
    return false;
  }
  const from = app.packSelection;
  const done = message => {
    app.packSelection = null;
    app.packHint = message;
    return true;
  };
  if (id==='install') {
    if (secondary || !canInstall(from?.item) || from.chestId!==undefined ||
        g.pack.cells[from.slot]?.item!==from.item || g.h.hp<=0 || g.respawn) return false;
    activateTool(g,from.item);
    g.quickSlot=-1;
    g.directPlacement={slot:from.slot,item:from.item};
    return done('');
  }
  if(id==='repairBow'){
    if(secondary || from?.item!=='bow' || from.chestId!==undefined || g.h.hp<=0 || g.respawn)return false;
    const bow=g.pack.cells[from.slot];
    if(bow?.item!=='bow' || durability(bow)===100)return false;
    if(!nearWorkbench(g)){app.packHint='Подойди к верстаку';return false;}
    if(!repairBow(g,from.slot)){app.packHint='Нужно по 1 доске и волокну';return false;}
    return done('Лук отремонтирован · 100/100');
  }
  if (id === 'consume' || id === 'confirmConsume') {
    if (id==='confirmConsume' && !from?.replace) return false;
    if (secondary || !from || from.chestId !== undefined || g.h.hp <= 0 || g.respawn ||
        g.pack.cells[from.slot]?.item !== from.item) return false;
    if (from.item === 'catCharm') {
      if (g.h.species !== 'cat' || g.lives >= 9) {
        app.packHint = g.h.species !== 'cat' ? 'Оберег предназначен Коту' : 'Запас жизней полный';
        return false;
      }
      if (!removeStock(g, from.item, 1, from.slot)) return false;
      g.lives++;
      return done('Кошачий оберег · +1 жизнь · ' + g.lives + '/9');
    }
    const effect = consumable(from.item);
    if (!effect) return false;
    const {pool,group} = effect;
    if (pool) {
      const gain = Math.min(effect.gain, vitalLimit(g.h,pool) - g.h[pool]);
      if (gain<=0) {
        app.packHint = effect.full;
        return false;
      }
      if (!removeStock(g, from.item, 1, from.slot)) return false;
      g.h[pool] += gain;
      if(pool==='hp')heroNumber(g,gain,'heal');
      clampVitals(g.h);
      return done('Зелье · +' + Math.round(gain * 10) / 10 + ' ' + effect.unit);
    }
    const current = activeEffect(g.h,group);
    if (current?.item===from.item) {
      app.packHint = from.item==='soup' ? 'Бонус супа уже действует' : 'Эффект уже действует';
      return false;
    }
    if (id==='confirmConsume') {
      if (current?.item!==from.replace) return false;
    } else if (current) {
      from.replace=current.item;
      return false;
    }
    if (!removeStock(g, from.item, 1, from.slot)) return false;
    startEffect(g.h,from.item);
    clampVitals(g.h);
    return done(descriptionOfEffect(effect));
  }
  if (id === 'sort') {
    g.pack = sortBackpack(g.pack, itemName);
    return done('Избранное в начале рюкзака');
  }
  if (id === 'expand') {
    const next = expand(g.pack);
    if (next === g.pack) return false;
    g.pack = next;
    return done('Рюкзак расширен до 60 мест');
  }
  if (id.startsWith('slot')) {
    const i = Number(id.slice(4));
    if (!secondary && !from) {
      app.packHint = 'Сначала выбери предмет';
      return false;
    }
    if (!bindQuick(g, i, secondary ? null : from)) {
      app.packHint = 'Материал нельзя применить';
      return false;
    }
    if (i === g.quickSlot && !selectSlot(g, app, i)) resetSelection(g);
    return done(secondary ? 'Ячейка очищена' : 'Назначено на ' + (i + 1) % 10);
  }
  if (!/^cell:[0-9]+$/.test(id)) return false;
  const slot = Number(id.slice(5));
  if (slot>=g.pack.cells.length) return false;
  const stack = g.pack.cells[slot];
  if (stack && app.packFilter && app.packFilter !== 'all' && packSection(stack.item)!==app.packFilter) return false;
  return cursorClick(g,app,null,false,slot,secondary,modifiers);
}
