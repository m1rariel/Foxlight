import test from 'node:test';
import assert from 'node:assert/strict';
import { applyCraft, canCraft, RECIPES, STATIONS } from '../game/craft.js';
import { ITEMS, itemCount } from '../game/catalog.js';

// тестовые фикстуры, не игровой контент
const benchRecipe = {
  id: 'test-bench',
  station: 'верстак',
  inputs: [
    { item: 'crop', count: 2 },
    { item: 'stone', count: 1 },
  ],
  output: { item: 'wood', count: 1 },
};
const portableRecipe = {
  id: 'test-portable',
  inputs: [{ item: 'spark', count: 1 }],
  output: { item: 'wood', count: 2 },
};

const copy = (sources) => JSON.parse(JSON.stringify(sources));
const bag = (crop = 0, stone = 0, wood = 0, spark = 0) => [crop, stone, wood, spark];

test('Одно изготовление списывает каждый материал ровно один раз и добавляет результат', () => {
  const sources = [bag(3, 2, 0, 0)];
  assert.equal(applyCraft(sources, benchRecipe), true);
  assert.deepEqual(sources, [bag(1, 1, 1, 0)]);
  assert.equal(itemCount(sources[0], 'crop'), 1);
  assert.equal(itemCount(sources[0], 'stone'), 1);
  assert.equal(itemCount(sources[0], 'wood'), 1);
  assert.equal(itemCount(sources[0], 'spark'), 0);
});

test('При нехватке одного ингредиента остальные запасы и источники целы', () => {
  const sources = [bag(1, 2, 3, 0), bag(0, 0, 4, 0)];
  const before = copy(sources);
  assert.equal(canCraft(sources, benchRecipe), false);
  assert.equal(applyCraft(sources, benchRecipe), false);
  assert.deepEqual(sources, before);
  assert.deepEqual(sources, [bag(1, 2, 3, 0), bag(0, 0, 4, 0)]);
});

test('Крафт из рюкзака и сундука не дублирует содержимое', () => {
  const sources = [bag(1, 0, 0, 0), bag(1, 2, 5, 0)];
  assert.equal(canCraft(sources, benchRecipe), true);
  assert.equal(applyCraft(sources, benchRecipe), true);
  assert.deepEqual(sources, [bag(0, 0, 1, 0), bag(0, 1, 5, 0)]);
  assert.equal(itemCount(sources[0], 'wood'), 1);
  assert.equal(itemCount(sources[1], 'wood'), 5);
});

test('Проверка ресурсов не меняет источники, а рецепт без станции допустим', () => {
  const sources = [bag(0, 0, 0, 2)];
  const before = copy(sources);
  assert.equal(canCraft(sources, portableRecipe), true);
  assert.deepEqual(sources, before);
  assert.equal(applyCraft(sources, portableRecipe), true);
  assert.deepEqual(sources, [bag(0, 0, 2, 1)]);
});

test('Начальные рецепты известны, неизвестные предметы или станции отклоняются без списания', () => {
  const sources = [bag(3, 3, 3, 3)];
  const before = copy(sources);
  assert.deepEqual(RECIPES.slice(0,2), [
    {id:'R001',inputs:[{item:'wood',count:4}],output:{item:'workbench',count:1}},
    {id:'R002',station:'верстак',inputs:[{item:'wood',count:6}],output:{item:'chest',count:1}},
  ]);
  assert.ok(STATIONS.includes('верстак'));
  const unknownItem = { ...benchRecipe, id: 'test-unknown', inputs: [{ item: 'gold', count: 1 }] };
  const unknownStation = { ...benchRecipe, id: 'test-station', station: 'верстак на воде' };
  for (const recipe of [unknownItem, unknownStation])
    assert.equal(applyCraft(sources, recipe), false);
  assert.deepEqual(sources, before);
  assert.deepEqual(Object.keys(ITEMS), ['crop', 'stone', 'wood', 'spark']);
});

test('Повторные строки одного ингредиента списываются по общему плану', () => {
  const recipe = { ...benchRecipe, inputs: [{ item: 'wood', count: 1 }, { item: 'wood', count: 1 }], output: { item: 'crop', count: 1 } };
  const sources = [bag(0, 0, 1), bag(0, 0, 1)];
  assert.equal(applyCraft(sources, recipe), true);
  assert.deepEqual(sources, [bag(1), bag()]);
  const short = [bag(0, 0, 1)];
  const before = copy(short);
  assert.equal(applyCraft(short, recipe), false);
  assert.deepEqual(short, before);
});

test('Дубли ссылок на сундук не удваивают запас и не списываются дважды', () => {
  const source = bag(1, 1);
  const before = [...source];
  assert.equal(canCraft([source, source], benchRecipe), false);
  assert.equal(applyCraft([source, source], benchRecipe), false);
  assert.deepEqual(source, before);
  source[0] = 2;
  assert.equal(applyCraft([source, source], benchRecipe), true);
  assert.deepEqual(source, bag(0, 0, 1));
});

test('Лимит результата 999 проверяется до списания всех ингредиентов', () => {
  const sources = [bag(3, 2, 999), bag(3, 3)];
  const before = copy(sources);
  assert.equal(canCraft(sources, benchRecipe), false);
  assert.equal(applyCraft(sources, benchRecipe), false);
  assert.deepEqual(sources, before);
  sources[0][2] = 998;
  assert.equal(applyCraft(sources, benchRecipe), true);
  assert.equal(sources[0][2], 999);
});

test('Лимит учитывает расход ингредиента, совпавшего с результатом', () => {
  const recipe = { ...benchRecipe, inputs: [{ item: 'wood', count: 2 }], output: { item: 'wood', count: 2 } };
  const sources = [bag(0, 0, 999)];
  assert.equal(canCraft(sources, recipe), true);
  assert.equal(applyCraft(sources, recipe), true);
  assert.equal(sources[0][2], 999);
});

test('Некорректные количества в источниках и рецептах отклоняются атомарно', () => {
  for (const count of [NaN, Infinity, -1, 0.5, 1000]) {
    const source = bag(3, 2, count);
    const before = [...source];
    assert.equal(applyCraft([source], benchRecipe), false);
    assert.deepEqual(source, before);
  }
  for (const count of [NaN, Infinity, -1, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
    const sources = [bag(3, 2)];
    assert.equal(applyCraft(sources, { ...benchRecipe, output: { item: 'wood', count } }), false);
    assert.deepEqual(sources, [bag(3, 2)]);
  }
});
