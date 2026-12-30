import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen, c } from '../game/art.js';
import { expand } from '../game/backpack.js';
import { editPack } from '../game/pack-controls.js';
import { text, width } from '../game/type.js';
import { hud, includes } from '../game/ui.js';
import { interfaceLayer } from '../game/ui-scale.js';
import { createGame } from '../game/world.js';

const hitFor = (app, id) => app.hits.find(hit => hit.id === id);
const pixel = (screen, x, y) => screen.data[y * screen.w + x];

function renderPack(g, app, w = 512, h = 288) {
  const screen = new Screen(w, h);
  hud(screen, g, 0, app);
  return screen;
}

test('Backpack lays out 10 columns and 3 or 6 rows inside supported viewports', () => {
  const g = createGame(), app = { mode: 'pack' };
  for (const capacity of [30, 60]) {
    if (capacity === 60) g.pack = expand(g.pack);
    for (const [w, h] of [[512, 288], [640, 360], [1024, 480]]) {
      renderPack(g, app, w, h);
      const cells = app.hits.filter(hit => hit.id.startsWith('cell:'));
      assert.equal(cells.length, capacity);
      assert.equal(new Set(cells.map(hit => hit.x)).size, 10);
      assert.equal(new Set(cells.map(hit => hit.y)).size, capacity / 10);
      for (const [slot, hit] of cells.entries()) {
        assert.equal(hit.id, `cell:${slot}`);
        assert.equal(hit.x, cells[slot % 10].x);
        assert.equal(hit.y, cells[Math.floor(slot / 10) * 10].y);
      }
      assert.equal(app.hits.filter(hit => /^slot\d$/.test(hit.id)).length, 10);
      assert.equal(Boolean(hitFor(app, 'expand')), capacity === 30);
      for (const id of ['sort', 'craft', 'pack', 'chests', 'wear:mainHand', 'wear:offHand', 'filter:all', 'filter:materials', 'filter:equipment']) {
        assert.ok(hitFor(app, id), id);
      }
      for (const [i, a] of app.hits.entries()) {
        assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= w && a.y + a.h <= h, a.id);
        for (const b of app.hits.slice(i + 1)) {
          const overlaps = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
          assert.ok(!overlaps, `${a.id} overlaps ${b.id}`);
        }
      }
    }
  }
});

test('Filters keep slot coordinates, selected items and shortcuts intact', () => {
  const g = createGame(), app = { mode: 'pack' };
  function click(id) {
    assert.ok(hitFor(app, id), id);
    editPack(g, app, id);
    return renderPack(g, app);
  }

  renderPack(g, app);
  const apple = g.pack.cells.findIndex(stack => stack?.item === 'apple');
  const sword = g.pack.cells.findIndex(stack => stack?.item === 'sword');
  const appleHit = hitFor(app, `cell:${apple}`);
  const swordHit = hitFor(app, `cell:${sword}`);
  const emptyHit = hitFor(app, 'cell:29');
  assert.equal(g.pack.cells[29], null);
  const before = structuredClone(g.pack);
  const visible = renderPack(g, app);
  const reserved = click(appleHit.id);
  assert.deepEqual(app.packSelection, { slot: apple, item:'apple', count:before.cells[apple].count });
  const filtered = click('filter:equipment');
  const x = appleHit.x + 3, y = appleHit.y + 18;
  assert.equal(pixel(visible, x, y), c('ffffff'));
  assert.notEqual(pixel(reserved,x,y),pixel(visible,x,y));
  assert.notEqual(pixel(filtered, x, y), pixel(visible, x, y));
  assert.ok(!app.hits.some(hit => includes(hit, x, y)));
  assert.deepEqual(hitFor(app, swordHit.id), swordHit);
  assert.deepEqual(hitFor(app, emptyHit.id), emptyHit);
  assert.deepEqual(app.packSelection, { slot: apple, item:'apple', count:before.cells[apple].count });
  assert.deepEqual(g.pack, before);

  click('filter:materials');
  assert.deepEqual(hitFor(app, appleHit.id), appleHit);
  assert.equal(hitFor(app, swordHit.id), undefined);
  assert.deepEqual(app.packSelection, { slot: apple, item:'apple', count:before.cells[apple].count });
  click('filter:all');
  assert.deepEqual(hitFor(app, swordHit.id), swordHit);
  assert.deepEqual(g.pack, before);

  click('slot9');
  assert.deepEqual(g.pack.quick[9], { slot: apple });
  click(appleHit.id);
  click(emptyHit.id);
  assert.equal(g.pack.cells[apple], null);
  assert.deepEqual(g.pack.cells[29], before.cells[apple]);
  assert.deepEqual(g.pack.quick[9], { slot: 29 });
});

test('The seven rarity markings and the hovered rarity label are rendered', () => {
  const g = createGame(), app = { mode: 'pack' };
  const colors = ['ffffff', '78df89', '70b8ff', 'c788ff', 'ffad59', 'ff6575'];
  const rainbow = ['ff6575', 'ffad59', 'ffdb8d', '78df89', '70b8ff', 'c788ff'];
  for (let rarity = 0; rarity < 7; rarity++) {
    const stack = { item: 'sword', count: 1, instanceId: `sword:${rarity}` };
    if (rarity > 0) stack.rarity = rarity;
    g.pack.cells[10 + rarity] = stack;
  }
  const screen = renderPack(g, app);
  for (const [i, color] of [...colors, null].entries()) {
    const hit = hitFor(app, `cell:${10 + i}`);
    const marker = rainbow.map((_, x) => pixel(screen, hit.x + 3 + x, hit.y + 18));
    assert.deepEqual(marker, (color ? Array(6).fill(color) : rainbow).map(c));
  }

  const ancient = hitFor(app, 'cell:16');
  app.px = ancient.x + 5;
  app.py = ancient.y + 5;
  const hovered = renderPack(g, app);
  const expected = new Screen(hovered.w, hovered.h);
  const y = hitFor(app, 'slot0').y - 22;
  const label = 'Меч · Древняя';
  text(expected, label, 36, y, 'fff1c8');
  for (let dy = 0; dy < 7; dy++) {
    for (let x = 36; x < 36 + width(label) + 1; x++) {
      assert.equal(pixel(hovered, x, y + dy) === c('fff1c8'), pixel(expected, x, y + dy) === c('fff1c8'));
    }
  }
});

function checkDescription(screen, label, y, color = 'fff1c8') {
  const x = 36, descriptionWidth = 265;
  const expected = new Screen(screen.w, screen.h);
  assert.ok(width(label) <= descriptionWidth, label);
  text(expected, label, x, y, color);
  for (let row = y; row < y + 7; row++) {
    for (let px = x; px < x + descriptionWidth; px++) {
      assert.equal(pixel(screen, px, row) === c(color), pixel(expected, px, row) === c(color),
        `${label} at ${px},${row}`);
    }
  }
}

function region(screen, x, y, w, h) {
  const rows = [];
  for (let row = y; row < y + h; row++) {
    rows.push(screen.data.slice(row * screen.w + x, row * screen.w + x + w));
  }
  return rows;
}

test('Ancient weapon descriptions fit the backpack on hover and selection at 512 pixels', () => {
  const g = createGame(), app = { mode: 'pack' };
  const fixtures = [
    ['yesterdayLight','Вчерашний свет','Урон 32 · Третий удар · запись / G · повтор'],
    ['dawnThread','Нить рассвета','Урон 40 · 2 удара · нить / F · мост / G · взрыв'],
    ['hollowStar','Полая звезда','Урон 25 · Заклинание · отпечаток / F · обмен'],
  ];
  const summary = name => name+' · Древняя · +0 · без ограничения';
  fixtures.forEach(([item], i) => {
    g.pack.cells[10 + i] = { item, count: 1, instanceId: `ancient:${i}`, rarity: 6 };
  });
  for (const capacity of [30, 60]) {
    if (capacity === 60) g.pack = expand(g.pack);
    renderPack(g, app);
    const y = hitFor(app, 'slot0').y - 22;
    function hover(slot) {
      const hit = hitFor(app, 'cell:' + slot);
      app.px = hit.x + 5;
      app.py = hit.y + 5;
      return renderPack(g, app);
    }
    fixtures.forEach(([, name, effect], i) => {
      const slot = 10 + i;
      const hovered = hover(slot);
      checkDescription(hovered, summary(name), y);
      checkDescription(hovered, effect, y + 10, 'a4e6cc');
      editPack(g, app, 'cell:' + slot);
      assert.equal(app.packSelection?.slot, slot);
      app.px = app.py = -1;
      const selected = renderPack(g, app);
      checkDescription(selected, summary(name), y);
      checkDescription(selected, effect, y + 10, 'a4e6cc');
      editPack(g, app, 'cell:' + slot);
      assert.equal(app.packSelection, null);
    });

    editPack(g, app, 'cell:11');
    const selected = renderPack(g, app);
    const both = hover(12);
    checkDescription(both, summary('Нить рассвета'), y);
    checkDescription(both, summary('Полая звезда'), y + 10, 'a4e6cc');
    assert.deepEqual(region(both, 28, y - 22, 276, 22), region(selected, 28, y - 22, 276, 22),
      'bottom inventory row is unchanged');
    assert.deepEqual(region(both, 304, y, 178, 20), region(selected, 304, y, 178, 20),
      'equipment meters are unchanged');
    editPack(g, app, 'cell:11');
    g.pack.cells[13] = { item:'gearR104', count:1, instanceId:'armor:13', rarity:6 };
    checkDescription(hover(13),'Нагрудник · глубинный сплав · Защита +11',y);
  }
});

test('Repair, consume and confirmation controls keep both descriptions clear of the meters', () => {
  const g = createGame(), app = { mode: 'pack' };
  g.pack = expand(g.pack);
  g.pack.cells[10] = { item:'bow', count:1, durability:60 };
  g.pack.cells[11] = { item:'berryPie', count:1 };
  g.pack.cells[12] = { item:'dawnThread', count:1, instanceId:'ancient:thread', rarity:6 };
  g.h.soupTime = 60;
  const baseline = renderPack(g, app);
  const y = hitFor(app, 'slot0').y - 22;
  const hover = hitFor(app, 'cell:12');
  const description = 'Нить рассвета · Древняя · +0 · без ограничения';
  function check(slot, id, label) {
    editPack(g, app, 'cell:' + slot);
    app.px = hover.x + 5;
    app.py = hover.y + 5;
    const screen = renderPack(g, app);
    checkDescription(screen, label, y);
    checkDescription(screen, description, y + 10, 'a4e6cc');
    assert.deepEqual(region(screen, 304, y, 178, 20), region(baseline, 304, y, 178, 20));
    const action = hitFor(app, id), quick = hitFor(app, 'slot0');
    assert.ok(action && action.x + action.w <= quick.x && action.y === quick.y);
    const idleButton = region(screen, action.x, action.y, action.w, action.h);
    app.px = action.x + action.w - 3;
    app.py = action.y + 3;
    const active = renderPack(g, app);
    assert.notDeepEqual(region(active, action.x, action.y, action.w, action.h), idleButton);
    assert.deepEqual(region(active, 304, y, 178, 20), region(baseline, 304, y, 178, 20));
  }
  check(10,'repairBow','Лук · прочность 60/100');
  checkDescription(renderPack(g,app),'Верстак · 1 доска + 1 волокно',y + 10,'a4e6cc');
  editPack(g, app, 'cell:10');

  check(11,'consume','Пирог · +2 к максимуму выносливости на 180 с');
  assert.equal(editPack(g,app,'consume'),false);
  const confirmation = renderPack(g,app);
  checkDescription(confirmation,'Заменить? Пропадёт 60 с · Суп +10 HP',y);
  checkDescription(confirmation,'Пирог · +2 к максимуму выносливости на 180 с',y + 10,'a4e6cc');
  const confirm = hitFor(app,'confirmConsume'), cancel = hitFor(app,'cancelConsume');
  assert.ok(confirm && cancel && confirm.x + confirm.w <= cancel.x);
  assert.ok(cancel.x + cancel.w <= hitFor(app,'slot0').x);
  assert.deepEqual(region(confirmation, 304, y, 178, 20), region(baseline, 304, y, 178, 20));
  assert.equal(editPack(g, app, confirm.id), true);
  assert.equal(g.h.meal?.item, 'berryPie');
});

test('Backpack highlights only compatible hands and keeps their actions visible', () => {
  const g = createGame(), app = { mode: 'pack' };
  for (const [item, hand, effect] of [['pickaxe', 'mainHand', 'Добыча камня'], ['axe', 'offHand', 'Рубка деревьев']]) {
    editPack(g, app, 'cell:' + g.pack.cells.findIndex(stack => stack?.item === item));
    const screen = renderPack(g, app);
    const slots = app.hits.filter(hit => hit.id.startsWith('wear:'));
    assert.equal(slots.length, 16);
    assert.deepEqual(slots.filter(hit => pixel(screen, hit.x + 2, hit.y + 3) === c('a4e6cc'))
      .map(hit => hit.id), ['wear:mainHand', 'wear:offHand']);
    editPack(g, app, 'wear:' + hand);
    app.packHint = '';
    const equipped = renderPack(g, app);
    const hit = hitFor(app, 'wear:' + hand);
    const expected = new Screen(hit.w, hit.h);
    text(expected, effect, hit.w / 2, 20, 'a4e6cc', 0.5);
    for (let y = 20; y < 28; y++) for (let x = 0; x < hit.w; x++) {
      assert.equal(pixel(equipped, hit.x + x, hit.y + y) === c('a4e6cc'), pixel(expected, x, y) === c('a4e6cc'));
    }
  }
});

test('#431 · the held stack stays clear of both footer lines over the bottom row',()=>{
  const g=createGame();
  g.pack=expand(g.pack);
  g.pack.cells[10]={item:'bow',count:1,durability:60};
  for(const slot of [12,50])g.pack.cells[slot]={item:'dawnThread',count:1,instanceId:'ancient:'+slot,rarity:6};
  for(const scale of [100,90,80]){
    const app={mode:'pack',scale,px:-1,py:-1},draw=interfaceLayer();
    function paint(){
      const b=new Screen();
      draw(b,app,layer=>hud(layer,g,0,app),true);
      return b;
    }
    paint();
    editPack(g,app,'cell:10');
    const belt=hitFor(app,'slot0');
    const footer=b=>region(b,0,belt.y-Math.ceil(22*scale/100),512,Math.ceil(22*scale/100));
    const top=hitFor(app,'cell:12');
    app.px=top.x+4;app.py=top.y+4;
    const expected=footer(paint());
    const bottom=hitFor(app,'cell:50');
    for(const dy of [1,Math.floor(bottom.h/2),bottom.h-1]){
      app.px=bottom.x+4;app.py=bottom.y+dy;
      const actual=paint();
      assert.ok(footer(actual).every((row,i)=>row.every((v,x)=>v===expected[i][x])),scale+' '+dy);
      const cursor=region(actual,app.px+12,bottom.y,36,bottom.h+4);
      assert.ok(cursor.some(row=>row.includes(c('654039'))),'carried item remains visible at '+scale);
      assert.equal(app.packSelection.slot,10);
    }
  }
});

test('#431 · on a tall viewport the carried item can follow the cursor beside and below the footer',()=>{
  const g=createGame(),app={mode:'pack',px:-1,py:-1};
  renderPack(g,app,1000,880);
  editPack(g,app,'cell:0');
  const belt=hitFor(app,'slot0').y;
  for(const [x,y] of [[110,belt-24],[500,840],[110,840],[500,belt+6]]){
    app.px=x;app.py=y;
    const b=renderPack(g,app,1000,880);
    const top=x===500 && y===belt+6?belt+26:y+10;
    assert.equal(pixel(b,x+22,top),c('ffdb8d'),[x,y].join(','));
    assert.equal(pixel(b,x+22,top+23),c('ffdb8d'));
  }
});

test('#432 · equipped ancient weapons stay inside the main hand and show full details on hover',()=>{
  for(const [item,name,effect] of [
    ['yesterdayLight','Вчерашний свет','Урон 32 · Третий удар · запись / G · повтор'],
    ['dawnThread','Нить рассвета','Урон 40 · 2 удара · нить / F · мост / G · взрыв'],
    ['hollowStar','Полая звезда','Урон 25 · Заклинание · отпечаток / F · обмен'],
  ])for(const scale of [100,90,80]){
    const g=createGame(),app={mode:'pack',scale,px:-1,py:-1};
    g.pack.cells[g.pack.cells.indexOf(null)]={item,count:1,rarity:6,instanceId:'spare:'+item};
    const slot=g.pack.cells.indexOf(null);
    g.pack.cells[slot]={item,count:1,rarity:6,instanceId:'equipped:'+item,enhancements:{upgrade:3}};
    const draw=interfaceLayer();
    function paint(){
      const b=new Screen();
      draw(b,app,layer=>hud(layer,g,0,app),true);
      return b;
    }
    const before=paint();
    editPack(g,app,'cell:'+slot);
    assert.ok(editPack(g,app,'wear:mainHand'));
    const hand=hitFor(app,'wear:mainHand');
    app.packHint='';
    app.px=hand.x+4;app.py=hand.y+4;
    const after=paint();
    for(let j=hand.y;j<hand.y+hand.h;j++)for(let i=hand.x+hand.w;i<after.w;i++)
      assert.equal(pixel(after,i,j),pixel(before,i,j),[item,scale,i,j].join('/'));
    const mask=new Screen();
    interfaceLayer()(mask,{scale,hits:[]},layer=>{
      const x=Math.floor((layer.w-476)/2)+18,top=Math.floor((layer.h-265)/2)+212;
      text(layer,name+' · Древняя · +3 · без ограничения',x,top,'fff1c8');
      text(layer,effect,x,top+10,'a4e6cc');
    },false);
    for(let i=0;i<mask.data.length;i++)if(mask.data[i])assert.equal(after.data[i],mask.data[i],item+' '+scale);
    assert.equal(g.equippedAncientId,'equipped:'+item);
  }
});
