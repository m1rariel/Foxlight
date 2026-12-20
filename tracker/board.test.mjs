import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

// Every invocation runs a copy of the tool against synthetic issues in its own root.
function fixture(t, tickets = [{}]) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'foxlight-board-test-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const tracker = join(root, 'tracker');
  const issues = join(root, '.scratch', 'foxlight', 'issues');
  mkdirSync(tracker, { recursive: true });
  mkdirSync(issues, { recursive: true });
  const script = join(tracker, 'board.mjs');
  copyFileSync(new URL('./board.mjs', import.meta.url), script);
  writeFileSync(join(tracker, 'template.html'), '/*DATA*/null');
  const files = tickets.map((ticket, i) => {
    const id = ticket.id ?? String(i + 1).padStart(2, '0');
    const file = join(issues, `${id}-fixture.md`);
    writeFileSync(file, issue({ ...ticket, id }));
    return file;
  });
  return {
    root, issues, files,
    lock: join(issues, '.board-lock'),
    output: join(root, 'outputs', 'Foxlight-Tracker.html'),
    run(...args) {
      const result = spawnSync(process.execPath, [script, ...args], { cwd: root, encoding: 'utf8' });
      assert.ifError(result.error);
      assert.equal(result.signal, null, result.stderr);
      return result;
    },
    async collect() {
      const module = await import(pathToFileURL(script).href);
      return module.collect();
    },
    data() { return JSON.parse(readFileSync(this.output, 'utf8')); },
  };
}

function issue({ id = '01', title = 'Проверяемая задача', body = 'Игрок получает наблюдаемый результат.',
  stage = 1, label = 'ready-for-agent', flow = 'todo', deps = [], question = '', answer = '',
  owner = '', proof = '', reviewer = '', checks = ['Первый результат виден', 'Повторное действие безопасно'],
  checked = false } = {}) {
  return `# ${id}: ${title}\n\n` + [
    ['What to build', body], ['Stage', stage], ['Status', label], ['Progress', flow],
    ['Blocked by', deps.length ? deps.join(', ') : 'None (can start immediately)'],
    ['Question', question], ['Decision', answer], ['Spec', 'M01'], ['Owner', owner],
    ['Verification', proof], ['Reviewer', reviewer],
  ].map(([key, value]) => `**${key}:** ${value}`).join('\n') +
    '\n\n## Критерии приёмки\n\n' + checks.map(text => `- [${checked ? 'x' : ' '}] ${text}`).join('\n') +
    '\n\n## Comments\n';
}

function ok(result) {
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  assert.equal(result.stderr, '');
}
function fails(result, pattern) {
  assert.equal(result.status, 1, result.stdout);
  assert.match(result.stderr, pattern);
}
function unchanged(f, action, pattern) {
  const before = f.files.map(file => readFileSync(file, 'utf8'));
  fails(action(), pattern);
  assert.deepEqual(f.files.map(file => readFileSync(file, 'utf8')), before);
  assert.equal(existsSync(f.lock), false);
}

test('check and refresh validate isolated issues and compute availability', async t => {
  const f = fixture(t, [
    {}, { deps: ['01'] }, { label: 'ready-for-human' },
    { label: 'needs-info', question: 'Какой вариант выбрать?' },
    { label: 'needs-triage' }, { label: 'wontfix' },
  ]);
  const checked = f.run('check');
  ok(checked);
  assert.match(checked.stdout, /OK · 6 задач, 1 связей/);
  assert.equal(existsSync(f.output), false);
  ok(f.run('refresh'));
  assert.deepEqual((await f.collect()).map(x => x.state), ['ready', 'blocked', 'human', 'info', 'triage', 'skip']);
  assert.deepEqual(f.data().tickets.map(x => x.state), ['ready', 'blocked', 'human', 'info', 'triage', 'skip']);
  assert.equal(existsSync(f.lock), false);
});

test('existing lock prevents edits and is never removed by the rejected process', t => {
  const f = fixture(t);
  const original = readFileSync(f.files[0], 'utf8');
  writeFileSync(f.lock, 'another writer');
  fails(f.run('start', '1', 'Агент', 'Начинаю'), /EEXIST/);
  assert.equal(readFileSync(f.lock, 'utf8'), 'another writer');
  assert.equal(readFileSync(f.files[0], 'utf8'), original);
  assert.equal(existsSync(f.output), false);
  rmSync(f.lock);
  ok(f.run('start', '1', 'Агент', 'Начинаю'));
  assert.equal(existsSync(f.lock), false);
});

test('review workflow enforces roles and releases dependents only after acceptance', async t => {
  const f = fixture(t, [{}, { deps: ['01'] }, { deps: ['02'] }]);
  unchanged(f, () => f.run('start', '2', 'Агент', 'Начинаю'), /недопустимый переход из blocked/);
  unchanged(f, () => f.run('submit', '1', 'Автор', 'Готово'), /недопустимый переход из ready/);
  ok(f.run('start', '1', 'Автор', 'Первый проход'));
  assert.equal(f.data().tickets[0].owner, 'Автор');
  unchanged(f, () => f.run('submit', '1', 'Другой', 'Готово'), /Действие доступно исполнителю/);
  ok(f.run('submit', '1', 'Автор', 'Сценарий пройден'));
  assert.equal(f.data().tickets[0].state, 'review');
  assert.equal(f.data().tickets[1].state, 'blocked');
  unchanged(f, () => f.run('accept', '1', 'Автор', 'Сам проверил'), /Проверяет другой участник/);
  unchanged(f, () => f.run('return', '1', 'Автор', 'Сам вернул'), /Проверяет другой участник/);
  ok(f.run('return', '1', 'Проверяющий', 'Нужна доработка'));
  assert.equal(f.data().tickets[0].state, 'rework');
  unchanged(f, () => f.run('resume', '1', 'Другой', 'Исправляю'), /Действие доступно исполнителю/);
  ok(f.run('resume', '1', 'Автор', 'Исправляю'));
  assert.equal(f.data().tickets[0].state, 'active');
  unchanged(f, () => f.run('accept', '1', 'Проверяющий', 'Готово'), /недопустимый переход из active/);
  ok(f.run('submit', '1', 'Автор', 'Исправлено'));
  ok(f.run('accept', '1', 'Проверяющий', 'Оба критерия подтверждены'));
  const [accepted, next, later] = f.data().tickets;
  assert.equal(accepted.state, 'done');
  assert.equal(accepted.reviewer, 'Проверяющий');
  assert.equal(accepted.proof, 'Оба критерия подтверждены');
  assert.equal(accepted.owner, 'Автор');
  assert.ok(accepted.checks.every(check => check.ok));
  assert.deepEqual(accepted.history.map(line => line.split(' · ')[1]), [
    'Взято в работу', 'Передано на проверку', 'Возвращено', 'Возобновлено', 'Передано на проверку', 'Принято',
  ]);
  assert.equal(next.state, 'ready');
  assert.deepEqual(next.wait, []);
  assert.equal(later.state, 'blocked');
  assert.deepEqual(later.wait, ['02']);
  unchanged(f, () => f.run('resume', '1', 'Автор', 'Ещё раз'), /недопустимый переход из done/);
  ok(f.run('start', '2', 'Второй', 'Продолжаю'));
  ok(f.run('submit', '2', 'Второй', 'Готово'));
  ok(f.run('accept', '2', 'Проверяющий', 'Подтверждено'));
  assert.equal(f.data().tickets[2].state, 'ready');
  assert.equal((await f.collect())[0].flow, 'done');
});

test('answer records the decision but does not bypass dependencies', t => {
  const f = fixture(t, [
    {}, { label: 'needs-info', question: 'Выбрать A или B?', deps: ['01'] },
    { label: 'needs-info', question: 'Какой вариант?' },
  ]);
  ok(f.run('answer', '2', 'Заказчик', 'Выбран вариант A'));
  const answered = f.data().tickets[1];
  assert.equal(answered.answer, 'Выбран вариант A');
  assert.equal(answered.question, 'Выбрать A или B?');
  assert.equal(answered.label, 'ready-for-agent');
  assert.equal(answered.flow, 'todo');
  assert.equal(answered.state, 'blocked');
  assert.deepEqual(answered.wait, ['01']);
  assert.match(answered.history[0], / · Решение · Заказчик · Выбран вариант A$/);
  unchanged(f, () => f.run('answer', '2', 'Заказчик', 'Вариант B'), /недопустимый переход из blocked/);
  ok(f.run('answer', '3', 'Заказчик', 'Решение принято'));
  assert.equal(f.data().tickets[2].state, 'ready');
});

test('invalid command arguments leave issues unchanged and release the lock', t => {
  const f = fixture(t);
  for (const [args, pattern] of [
    [['start', '99', 'Автор', 'Начинаю'], /Нет задачи с таким номером/],
    [['start', '1', '', 'Начинаю'], /Укажите имя и однострочное подтверждение/],
    [['start', '1', 'Автор', '   '], /Укажите имя и однострочное подтверждение/],
    [['start', '1', 'Автор\nДругой', 'Начинаю'], /Укажите имя и однострочное подтверждение/],
    [['start', '1', 'Автор', 'Начинаю\r\n**Progress:** done'], /Укажите имя и однострочное подтверждение/],
    [['unknown', '1', 'Автор', 'Начинаю'], /недопустимый переход/],
  ]) unchanged(f, () => f.run(...args), pattern);
  ok(f.run('start', '1', 'Автор', 'Начинаю'));
});

const invalidCases = [
  ['empty body', [{ body: '' }], /проверьте поля и критерии/],
  ['unknown label', [{ label: 'ready' }], /проверьте поля и критерии/],
  ['unknown progress', [{ flow: 'finished' }], /проверьте поля и критерии/],
  ['unknown stage', [{ stage: 11 }], /проверьте поля и критерии/],
  ['only one check', [{ checks: ['Один критерий'] }], /проверьте поля и критерии/],
  ['unanswered question', [{ question: 'Как поступить?' }], /нет решения/],
  ['missing earlier dependency', [{}, { deps: ['99'] }], /отсутствующая или более поздняя зависимость/],
  ['forward dependency', [{ deps: ['02'] }, {}], /отсутствующая или более поздняя зависимость/],
  ['self dependency', [{ deps: ['01'] }], /отсутствующая или более поздняя зависимость/],
  ['duplicate dependency', [{}, { deps: ['01', '01'] }], /повтор зависимости/],
  ['gap in numbering', [{ id: '02' }], /пропуск либо повтор номера/],
  ['work before dependency accepted', [{}, { deps: ['01'], flow: 'active', owner: 'Автор' }], /работа начата до закрытия зависимостей/],
  ['done without proof', [{ flow: 'done', owner: 'Автор', reviewer: 'Другой', checked: true }], /не хватает приёмки/],
  ['done with same reviewer', [{ flow: 'done', owner: 'Автор', reviewer: 'Автор', proof: 'Проверено', checked: true }], /не хватает приёмки/],
  ['done with unchecked criteria', [{ flow: 'done', owner: 'Автор', reviewer: 'Другой', proof: 'Проверено' }], /не хватает приёмки/],
];
for (const [name, tickets, pattern] of invalidCases) {
  test(`validation rejects ${name} without publishing`, async t => {
    const f = fixture(t, tickets);
    const before = f.files.map(file => readFileSync(file, 'utf8'));
    await assert.rejects(() => f.collect(), pattern);
    fails(f.run('check'), pattern);
    assert.deepEqual(f.files.map(file => readFileSync(file, 'utf8')), before);
    assert.equal(existsSync(f.output), false);
    assert.equal(existsSync(f.lock), false);
  });
}

test('validation rejects missing spec, inconsistent title and duplicate numbers', async t => {
  for (const mode of ['spec', 'title', 'duplicate']) {
    const f = fixture(t);
    if (mode === 'spec') writeFileSync(f.files[0], readFileSync(f.files[0], 'utf8').replace('**Spec:** M01', '**Spec:** '));
    if (mode === 'title') writeFileSync(f.files[0], readFileSync(f.files[0], 'utf8').replace('# 01:', '# 02:'));
    if (mode === 'duplicate') copyFileSync(f.files[0], join(f.issues, '01-second.md'));
    await assert.rejects(() => f.collect(), /проверьте поля и критерии|заголовок и номер расходятся|пропуск либо повтор номера/);
    fails(f.run('check'), /проверьте поля и критерии|заголовок и номер расходятся|пропуск либо повтор номера/);
    assert.equal(existsSync(f.lock), false);
  }
});

test('empty issue folder fails without creating a board or leaving a lock', async t => {
  const f = fixture(t, []);
  await assert.rejects(() => f.collect(), /Нет задач/);
  fails(f.run('refresh'), /Нет задач/);
  assert.equal(existsSync(f.output), false);
  assert.equal(existsSync(f.lock), false);
});

test('special characters are preserved in edits and safely serialized for HTML', t => {
  const special = '</script><img src=x onerror="alert(1)"> & \' " \\ $& $$ $` $\' Привет';
  const f = fixture(t, [{ title: special, body: special, question: special, label: 'needs-info', checks: [special, 'Повторная проверка'] }]);
  const actor = 'Заказчик $& $$ $` $\' " \\';
  ok(f.run('answer', '1', actor, special));
  const output = readFileSync(f.output, 'utf8');
  assert.equal(output.includes('<'), false, 'HTML payload must not contain a literal tag opener');
  assert.equal(output.includes('</script>'), false);
  const ticket = f.data().tickets[0];
  assert.equal(ticket.title, special);
  assert.equal(ticket.body, special);
  assert.equal(ticket.question, special);
  assert.equal(ticket.answer, special);
  assert.equal(ticket.checks[0].text, special);
  assert.ok(ticket.history[0].endsWith(` · Решение · ${actor} · ${special}`));
  ok(f.run('start', '1', actor, 'Начато $& $$'));
  assert.equal(f.data().tickets[0].owner, actor);
});

test('draft approval and exclusion are different from ordinary clarification and acceptance', t => {
  const f=fixture(t,[{label:'needs-info',question:'Идея A?'},{label:'needs-info',question:'Идея B?'},{deps:['01','02']}]);
  f.files.forEach((p,i)=>writeFileSync(p,readFileSync(p,'utf8').replace('**Stage:**','**Choice:** '+(i<2?'sketch':'release')+'\n**Stage:**')));
  fails(f.run('answer','1','U','нет'),/approve/);
  ok(f.run('decline','1','U','отклонён'));
  ok(f.run('approve','2','U','согласовано'));
  assert.equal(f.data().tickets[0].state,'skip');
  assert.equal(f.data().tickets[2].state,'blocked');
  for(const cmd of ['start','submit','accept'])ok(f.run(cmd,'2',cmd==='accept'?'R':'A','Проверка'));
  assert.equal(f.data().tickets[2].state,'ready');
});
test('route clarification must connect a valid encounter and preserve its blockers', t=>{
  const f=fixture(t,[{}, {deps:['01']},{label:'needs-info',question:'Кто обязателен?',deps:['01']}]);
  f.files.forEach((p,i)=>writeFileSync(p,readFileSync(p,'utf8').replace('**Stage:**','**Plan:** '+['10','81a','83b'][i]+'\n**Choice:** '+(i===2?'route':'normal')+'\n**Stage:**')));
  for(const s of ['Просто да','#91','#01'])fails(f.run('answer',3,'U',s),/номера/);
  ok(f.run('answer',3,'U','Требуется #02'));
  assert.deepEqual(f.data().tickets[2].wait,['02']);
});

test('manual prototype acceptance is explicit, persistent, unlocks only direct tests and rejects stale clicks', async t=>{
  const f=fixture(t,[{}, {deps:['01']}, {}, {label:'needs-info',question:'Выбрать вариант?'}]);
  for(const i of [0,1,3]){
    const p=f.files[i];
    writeFileSync(p,readFileSync(p,'utf8').replace('**Stage:**','**Manual:** prototype\n**Build by:** Codex\n**Stage:**'));
  }
  const first=await f.collect();
  assert.deepEqual(first.map(x=>x.canConfirm),[true,false,false,false]);
  for(const i of [1,2,3])fails(f.run('confirm',first[i].id,first[i].revision),/недоступна/);
  fails(f.run('confirm','01','stale'),/изменилась/);
  ok(f.run('confirm','01',first[0].revision));
  const [accepted,next]=f.data().tickets;
  assert.equal(accepted.flow,'done');
  assert.equal(accepted.owner,'Codex');
  assert.equal(accepted.reviewer,'Пользователь');
  assert.ok(accepted.checks.every(c=>c.ok));
  assert.match(accepted.proof,/Ручная проверка/);
  assert.match(accepted.history[0],/Подтверждено вручную/);
  assert.equal(next.canConfirm,true);
  fails(f.run('confirm','01',first[0].revision),/недоступна/);
  assert.deepEqual(await f.collect(),f.data().tickets);
});
test('review-only manual tests preserve the assigned owner and reject a self-check', async t=>{
  const f=fixture(t,[{},{}]);
  for(const p of f.files)writeFileSync(p,readFileSync(p,'utf8').replace('**Stage:**','**Manual:** review\n**Stage:**'));
  assert.ok((await f.collect()).every(t=>!t.canConfirm));
  for(const [id,who] of [['1','Пользователь'],['2','Агент']]){
    ok(f.run('start',id,who,'начато'));
    assert.equal(f.data().tickets[Number(id)-1].canConfirm,false);
    ok(f.run('submit',id,who,'результат'));
  }
  const [self,peer]=await f.collect();
  fails(f.run('confirm',self.id,self.revision),/недоступна/);
  ok(f.run('confirm',peer.id,peer.revision));
  assert.equal(f.data().tickets[1].owner,'Агент');
  assert.equal(f.data().tickets[1].state,'done');
});

test('a follow-up check preserves technical review and dependencies and cannot be repeated', async t => {
  const done={flow:'done',owner:'Автор',reviewer:'Ревьюер',proof:'Тесты прошли',checked:true};
  const f=fixture(t,[done,{...done,deps:['01']},{...done,reviewer:'Пользователь'},{}]);
  const request=id=>f.run('request-check',id,'Оркестратор','Проверить на Mac');
  fails(request('03'),/уже назначена/);
  fails(request('04'),/недопустимый переход/);
  ok(request('01'));
  const [pending,dep]=await f.collect();
  assert.equal(pending.canConfirm,true);
  assert.equal(pending.state,'done');
  assert.equal(dep.state,'done');
  assert.deepEqual(dep.wait,[]);
  fails(request('01'),/уже назначена/);
  fails(f.run('confirm','01','stale'),/изменилась/);
  ok(f.run('confirm','01',pending.revision));
  const [accepted]=await f.collect();
  assert.equal(accepted.reviewer,done.reviewer);
  assert.equal(accepted.proof,done.proof);
  assert.match(accepted.manualProof,/Подтверждён сценарий ручной проверки/);
  assert.equal(accepted.canConfirm,false);
  fails(f.run('confirm','01',accepted.revision),/недоступна/);
  fails(request('01'),/уже назначена/);
  ok(request('02'));
  ok(f.run('return','02','Ревьюер','Нужна доработка'));
  const [,returned]=await f.collect();
  assert.equal(returned.manual,'');
  assert.equal(returned.request,'');
  assert.equal(returned.canConfirm,false);
});

test('return after acceptance keeps history and blocks dependants again', async t => {
  const f = fixture(t, [{}, { deps: ['01'] }]);
  ok(f.run('start','1','Автор','Работа'));
  ok(f.run('submit','1','Автор','Проверено'));
  ok(f.run('accept','1','Ревью','Доказательство'));
  unchanged(f, () => f.run('return','1','Автор','Ошибка'), /другой участник/);
  ok(f.run('return','1','Ревью','Ошибка'));
  const [a,b] = await f.collect();
  assert.deepEqual([a.state,a.owner,a.reviewer,a.proof,b.state],['rework','Автор','','','blocked']);
  assert.ok(a.checks.every(c=>!c.ok));
  assert.match(a.history.join(' '),/Доказательство.*Возвращено/);
  ok(f.run('resume','1','Автор','Исправляю'));
  ok(f.run('submit','1','Автор','Проверено снова'));
  ok(f.run('accept','1','Ревью','Исправлено'));
  ok(f.run('start','2','Автор','Работа'));
  unchanged(f, () => f.run('return','1','Ревью','Ошибка'), /начата зависимая/);
});
