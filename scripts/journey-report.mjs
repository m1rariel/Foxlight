// Read-only report from a saved world, or from the JSON lines of story-timing.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame } from '../game/world.js';
import { names } from '../game/biomes.js';
import { title } from '../game/gates.js';
import { activities, duration, fullJourney, loadJourney, portals, regions, rooms, total } from '../game/journey.js';

const file=process.argv[2];
if(!file)throw new Error('Укажите путь к world-v2.json или журналу story-timing.mjs');
const source=readFileSync(file,'utf8').trim();
let g,run;
if(source.startsWith('{"event":')) {
  const lines=source.split(/\r?\n/).map(line=>JSON.parse(line));
  const first=lines[0],last=lines.at(-1);
  if(first.event!=='Старт' || last.event!=='Итог замера' || total(last.journey)!==last.steps)
    throw new Error('Неполный протокол');
  g=createGame(undefined,'fox',{generatorVersion:9,seed:first.seed,size:first.size},{mode:1});
  delete g.journey;
  loadJourney(g,last);
  assert.deepEqual(g.journey,last.journey,'Некорректные данные журнала');
  assert.equal(first.steps,0);
  const seen=new Set();
  for(const [i,row] of lines.entries()) {
    assert.ok(Number.isSafeInteger(row.steps) && row.steps >= (lines[i-1]?.steps ?? 0) &&
      row.seconds===row.steps/120,'Нарушена последовательность времени');
    if(row.event==='Остановка')assert.equal(i,lines.length-2);
    const kind={'Мини-босс побеждён':'mini','Руна получена':'boss','Усиленная победа':'again'}[row.event];
    const key=kind ? kind+':'+row.stage.split(' ').at(-1)
      : row.event==='Цветной портал пройден' ? 'portal:'+row.color
      : row.event==='Подземелье пройдено' ? 'room:'+row.room
      : row.event==='Затмение снято, сохранение загружено' ? 'finale' : null;
    if(!key)continue;
    const mark=g.journey.marks[key];
    assert.ok(mark && !seen.has(key) && total(mark)===row.steps,'Расхождение на этапе '+key);
    if(key==='finale')assert.deepEqual(row.mark,mark);
    seen.add(key);
  }
  for(const key of Object.keys(g.journey.marks))
    assert.ok(key.startsWith('visit:') || seen.has(key),'Нет события для '+key);
  assert.deepEqual(fullJourney(g.journey)??null,last.full);
  run=lines;
} else {
  g=createGame(JSON.parse(source));
}
const j=g.journey;
if(!j)throw new Error('Нужен новый мир v9 на обычной сложности с журналом от старта');
const ordered=Object.entries(j.marks).sort((a,b)=>total(a[1])-total(b[1]));
let previous={adventure:0,peace:0,unknown:0};
for(const [key,mark] of ordered) {
  assert.ok(total(mark)>0 && activities.every(k=>mark[k]>=previous[k]),'Ошибка времени '+key);
  previous=mark;
}
const labels={visit:'Посещение',mini:'Мини-босс',boss:'Босс',again:'Усиленная победа'};
const goals=new Map([['finale','Снятие затмения']]);
for(const id of regions)for(const [kind,label] of Object.entries(labels))
  goals.set(kind+':'+id,label+' · '+names[id]);
for(const room of rooms)goals.set('room:'+room,title({room}));
for(const color of portals)goals.set('portal:'+color,title({color}));
const seconds=n=>(n/120).toFixed(3);
const time=m=>duration(total(m))+' ('+seconds(total(m))+' с)';
function result(label,m,low,high) {
  console.log('\n## '+label+'\n');
  if(!m)return console.log('Финиш не зафиксирован.');
  const n=total(m),share=t=>n?(100*t/n).toFixed(1)+'%':'—';
  console.log(time(m)+' · ориентир '+low+'–'+high+' ч');
  for(const [key,name] of [['adventure','Приключения'],['peace','Ферма и поселение'],['unknown','Без отметки']])
    console.log('- '+name+' · '+seconds(m[key])+' с · '+share(m[key]));
  if(n<low*432000)console.log('\nДо нижней границы '+seconds(low*432000-n)+' с.');
  if(n>high*432000)console.log('\nВыше верхней границы на '+seconds(n-high*432000)+' с.');
}
console.log('# Журнал маршрута\n');
console.log([run?'Автоматическое прохождение':'Сохранение игрока','v9',g.mapSpec.size,'зерно '+g.mapSpec.seed,g.h.species,'обычная сложность'].join(' · '));
console.log('\nОт первого шага до последней записи · '+time(j)+'. Паузы и меню исключены.');
if(j.assisted)console.log('\nСвободный полёт или нестандартный шаг. Замер не подходит для приёмки.');
if(run)console.log('\nАвтомат выбирает ввод по координатам и состоянию противников. Результат не измеряет время поиска пути игроком.');
const stop=run?.find(row=>row.event==='Остановка');
if(stop)console.log('\nПрерванный протокол непригоден для приёмки. Остановка · '+stop.stage+' · '+stop.reason);
result('Сюжет до снятия затмения',j.marks.finale,2,3);
result('Полное исследование',fullJourney(j),10,15);
console.log('\n## Первое достижение каждой цели\n\n| Цель | Секунды от старта |\n|---|---:|');
for(const [k,v] of ordered)
  console.log('| '+goals.get(k)+' | '+seconds(total(v))+' |');
console.log('\n## Осталось для полного маршрута\n');
const missing=[...goals].filter(([k])=>!j.marks[k]);
if(run)assert.deepEqual(run.at(-1).missing,missing.map(([key])=>key));
console.log(missing.length?missing.map(([,v])=>'- '+v).join('\n'):'Все цели отмечены.');
