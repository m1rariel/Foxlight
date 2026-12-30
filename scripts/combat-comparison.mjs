// node scripts/combat-balance.mjs day reference | node scripts/combat-comparison.mjs
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const data=JSON.parse(readFileSync(0,'utf8'));
assert.equal(data.variant,'day');
assert.equal(data.runs.length,90);
// #208, ordinary difficulty. Frozen classification from the base poise survey
// prevents future HP changes silently moving a species to another target.
const classes={
  weak:'slime hedgehog wasp magpie frog leech heron dragonfly amanita jelly mole puffball cobra vulture owl bat',
  ordinary:'stump doll mantis scorpion hound leopard centipede',
  heavy:'boar crab snail scarab ibex golem',
  special:'mimic',
};
const tiers=Object.fromEntries(Object.entries(classes).flatMap(([tier,list])=>list.split(' ').map(id=>[id,tier])));
const goals={
  valley:[[2,3],[3,5],[6,8],[8,10]],
  jungle:[[3,4],[4,6],[7,9],[7,9]],
  mushroom:[[3,5],[5,7],[8,11],[6,8]],
  desert:[[4,5],[5,8],[9,12],[5,7]],
  frost:[[4,6],[6,9],[10,13],[5,6]],
};
const bands=[
  [.25,.4,.4,.7],[.4,.65,.6,1],[.7,1.1,1,1.5],[1,1.6,1.2,2],
];
const range=xs=>xs.length?[...new Set([Math.min(...xs),Math.max(...xs)])].join('–'):'—';
const within=(n,min,max,tolerance=0)=>min-tolerance<=n && n<=max+tolerance;
const outcome={timeout:'время',loss:'гибель',despawn:'уход',mutual:'оба погибли'};
function hits(r) {
  if(r.enemyHealing.length)return 'лечение';
  if(r.outcome!=='win')return outcome[r.outcome];
  return r.swordHits.filter(([,damage])=>damage>0).length;
}
const active=data.runs.filter(r=>r.policy==='active');
assert.equal(new Set(active.map(r=>r.id)).size,30);
assert.equal(active.find(r=>r.id==='mimic').maxHp,3*active.find(r=>r.id==='scarab').maxHp);
console.log('| Вид | Класс | Цель | Стоя | Манёвр | До гибели от базовой атаки вида | Интервалы атак, с |');
console.log('|---|---|---:|---:|---:|---:|---:|');
for(const r of active) {
  assert.equal(r.tier,tiers[r.id],r.id+' needs a fresh poise review');
  const sample=data.runs.filter(x=>x.id===r.id);
  const goal=r.tier==='special'?null:goals[r.zone][['weak','ordinary','heavy'].indexOf(r.tier)];
  const tier={weak:'слабый',ordinary:'обычный',heavy:'тяжёлый',special:'особый'}[r.tier];
  const count=hits(r);
  const marker=goal && typeof count==='number' && !within(count,...goal)?(count<goal[0]?' ↓':' ↑'):'';
  console.log('| '+[r.id,tier,goal?.join('–')??'—',hits(sample.find(x=>x.policy==='hold')),count+marker,
    r.direct.speciesHits,range(sample.flatMap(x=>x.attackIntervals))].join(' | ')+' |');
}
console.log('\n| Биом | Обычный удар, HP | До гибели | Цель |');
console.log('|---|---:|---:|---:|');
for(const [zone,targets] of Object.entries(goals)){
  const {ordinaryLoss,ordinaryHits}=active.find(r=>r.zone===zone).direct;
  console.log('| '+[zone,ordinaryLoss,ordinaryHits,targets[3].join('–')].join(' | ')+' |');
}

// Compare only contiguous warning → attack → recovery cycles. Series links,
// interrupted attacks and standalone openings remain in the raw observation.
const moves=new Map();
const deviations=[];
const labels={
  chain:'продолжение атаки без паузы',comboPending:'ожидание повторной атаки',
  offBalance:'потеря равновесия после промаха',tongueMiss:'промах языком',
  ceilingReturn:'возврат под свод после базовой паузы',
  light:'свет перед уходом в раковину',shadow:'заряд в тени',sun:'солнце в Пустыне',
};
for(const r of data.runs)for(const [i,w] of r.windows.entries()){
  if(w.status!=='complete' || !['warning','recover','opening'].includes(w.phase))continue;
  const key=r.id+' / '+(w.move??'?')+(w.venomHeavy?' (тяж.)':'');
  if(!moves.has(key))moves.set(key,{warning:[],recover:[],opening:[],paired:0,out:0});
  const stats=moves.get(key);
  stats[w.phase].push(w.seconds);
  if(w.phase!=='recover')continue;
  const attack=r.windows[i-1],prep=r.windows[i-2];
  if(attack?.phase!=='attack' || prep?.phase!=='warning' || prep.to!=='attack' ||
    attack.to!=='recover' || ![attack,prep].every(x=>x.move===w.move && x.status==='complete') ||
    Math.abs(w.start-prep.start-prep.seconds-attack.seconds)>.002)continue;
  stats.paired++;
  const eps=data.step+.001;
  if(!bands.some(([a,b,c,d])=>within(prep.seconds,a,b,eps) && within(w.seconds,c,d,eps))){
    stats.out++;
    const tags=new Set([...(prep.context??[]),...(w.context??[])]);
    // The previous phase is also present in reports made before context was recorded.
    if(prep.from==='attack')tags.add('chain');
    const notes=[...tags].filter(tag=>Object.hasOwn(labels,tag)).map(tag=>labels[tag]);
    deviations.push([key,r.policy,prep.start,prep.seconds,w.seconds,notes.join(', ')||'нет данных']);
  }
}
console.log('\n| Вид / приём | Подготовка, с | Восстановление, с | Открытие, с | Полных пар | Вне диапазонов |');
console.log('|---|---:|---:|---:|---:|---:|');
for(const [key,m] of moves)
  console.log('| '+[key,range(m.warning),range(m.recover),range(m.opening),m.paired,m.out].join(' | ')+' |');
if(deviations.length){
  console.log('\n| Вид / приём | Управление | Начало, с | Подготовка, с | Восстановление, с | Условия отклонения |');
  console.log('|---|---|---:|---:|---:|---|');
  for(const row of deviations)console.log('| '+row.join(' | ')+' |');
}
