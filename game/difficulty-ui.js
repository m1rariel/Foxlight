import { presets, labels, deathMaterialPercent } from './difficulty.js';
import { text } from './type.js';
import { panelBackdrop } from './art.js';

const cream='fff1c8', amber='ffcb62', tan='c99b73';
const itemLabels=['Нет',deathMaterialPercent+'% материалов','Всё'];
const rescue='Огоньки Лиса и жизни Кота спасают от потерь';
export const ruleLabels={hp:'Здоровье врагов',damage:'Урон врагов',wear:'Износ',coins:'Потеря монет',items:'Потеря предметов',permanent:'Исход смерти',special:'Особая добыча'};
const rulesFor=app=>app.rules??presets[1];
export const customRules=rules=>Object.keys(ruleLabels).some(key=>rules[key]!==presets[rules.mode][key]);
export function ruleValue(rules,key) {
  if(key==='items')return itemLabels[rules.items];
  if(key==='permanent')return rules.permanent?'Навсегда':'Возрождение';
  if(key==='special')return rules.special?'Да':'Нет';
  return rules[key]+'%';
}
const chestAndKeyLoss=rules=>rules.permanent?'Сундуки пустеют, ключ исчезает':'Сундуки и ключ сохраняются';
const deathOutcome=rules=>ruleValue(rules,'permanent')+(rules.items===2?' · '+chestAndKeyLoss(rules):'');

export const worldDifficulty=rules=>labels[rules.mode]+(customRules(rules)?' · своё':'');
export const respawnLabel=rules=>rules.permanent?'Без возрождения':'Возрождение';

export function deathPreview(rules) {
  const items=rules.items===2?'Всё переносимое':rules.items===1?itemLabels[1]:'Вещи остаются';
  return [
    'Потери при смерти · Монеты '+rules.coins+'% · '+items+' · '+respawnLabel(rules),
    (rules.items===2?chestAndKeyLoss(rules)+' · ':'')+rescue,
  ];
}

export function difficultySummary(rules=presets[1]) {
  const items=rules.items===2?'Всё переносимое':'Предметы '+itemLabels[rules.items];
  return [
    labels[rules.mode]+(customRules(rules)?' · Свои настройки':''),
    'Монеты '+rules.coins+'% · '+items,
    'Смерть · '+deathOutcome(rules),
    rescue,
  ];
}
export function drawDifficultySummary(b,app,x,y,compact=false) {
  const rules=rulesFor(app),lines=difficultySummary(rules);
  if(compact) {
    text(b,lines[0]+' · '+(app.replacing?'Прежнее сохранение будет удалено':'Героя после старта не сменить'),x,y,amber,.5);
    text(b,lines[1]+' · '+deathOutcome(rules),x,y+10,cream,.5);
    text(b,lines[3],x,y+20,tan,.5);
  } else for(const [i,line] of lines.entries())text(b,line,x,y+i*10,i?cream:amber);
}

export function drawDifficulty(b,app,button,panel,base) {
  const x=Math.floor(b.w/2)-240,y=Math.floor((b.h-288)/2)+10,rules=rulesFor(app);
  panelBackdrop(b,'21182d',.78,base);
  panel(b,x,y,480,268);
  text(b,'Сложность мира',x+240,y+11,amber,.5,2);
  for(const [i,label] of labels.entries()) {
    const left=x+13+i*116;
    const color=button(b,app,'preset-'+i,left,y+34,108,22);
    text(b,label,left+54,y+42,rules.mode===i?amber:color,.5);
  }
  text(b,difficultySummary(rules)[0],x+240,y+64,amber,.5);
  for(const [i,[key,label]] of Object.entries(ruleLabels).entries()) {
    const left=x+15+(i%2)*234,top=y+80+Math.floor(i/2)*31;
    text(b,label,left,top,cream);
    const color=button(b,app,'rule-'+key,left,top+10,216,17,'thin');
    const changed=rules[key]!==presets[rules.mode][key];
    text(b,ruleValue(rules,key)+(changed?' · своё':''),left+108,top+15,changed?amber:color,.5);
  }
  text(b,'Особая добыча · Только настройка, предметы не добавлены',x+240,y+208,tan,.5);
  text(b,rescue,x+240,y+218,tan,.5);
  if(rules.items===2)text(b,'Всё переносимое · '+chestAndKeyLoss(rules),x+240,y+228,tan,.5);
  const color=button(b,app,'difficulty-close',x+150,y+238,180,20);
  text(b,'Готово · ESC',x+240,y+245,color,.5);
}
