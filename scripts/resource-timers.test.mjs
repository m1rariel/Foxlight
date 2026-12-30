import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick } from '../game/world.js';
import { stockCount } from '../game/inventory.js';
import { useWorkshopSite } from '../game/workshop-sites.js';

const advance = (g, n) => { for (let i=0; i<n; i++) tick(g, STEP); };
const reload = g => createGame(JSON.parse(JSON.stringify(snapshot(g))));

for (const item of ['fiber','mushroom']) {
  test('#444 · ' + item + ' returns exactly after 52 seconds across a reload', () => {
    const spec = item === 'mushroom' ? {seed:42,size:'small',generatorVersion:9} : undefined;
    let g = createGame(undefined,'fox',spec);
    let site = g.workshopSites.find(s => s.item === item);
    const before = stockCount(g,item);
    assert.ok(useWorkshopSite(g,site));
    const key = site.key;
    advance(g, 2400);
    g = reload(g);
    assert.ok(g.used);
    site = g.workshopSites.find(s => s.key === key);
    advance(g, 52*120-2401);
    assert.equal(useWorkshopSite(g,site),'');
    assert.equal(stockCount(g,item),before+1);
    tick(g, STEP);
    assert.equal(site.cooldown,0);
    assert.ok(useWorkshopSite(g,site));
    assert.equal(useWorkshopSite(g,site),'');
    assert.equal(stockCount(g,item),before+2);
  });
}

test('#444 · valley enemies and harvest nodes resume on the exact step without negative leftovers', () => {
  const save = snapshot(createGame());
  save.slimes[0] = 24;
  save.timers.fill(52);
  let g = createGame(save);
  advance(g, 1200);
  g = reload(g);
  assert.ok(g.used);
  advance(g, 24*120-1201);
  assert.ok(g.slimes[0].respawn>0);
  tick(g, STEP);
  assert.equal(g.slimes[0].respawn,0);
  advance(g, (52-24)*120-1);
  const nodes = g.nodes.filter(n => !n.style);
  assert.ok(nodes.length && nodes.every(n => n.respawn>0));
  tick(g, STEP);
  assert.ok(nodes.every(n => n.respawn===0 && n.hp>0));
  assert.ok(snapshot(g).timers.every(t => t===0));
});
