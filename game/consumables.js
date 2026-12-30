import { remainingSeconds } from './countdown.js';
import { anglerRows } from './angler-table.js';
// R124–133. Instant potions never occupy the timed potion slot.
export const soupDuration = 180;
const meal = (label, bonus) => ({group:'meal', duration:soupDuration, label, ...bonus});
const capacity = (name,stat,value,unit,short) => ({
  ...meal(name+' +'+value+' '+short, {[stat]:value}),
  description:name+' · +'+value+' к максимуму '+unit,
});
const potion = (label, bonus) => ({group:'potion', duration:60, label, ...bonus});
const effects = {
  healingPotion: {pool:'hp', gain:20, unit:'здоровья', full:'Здоровье полное'},
  clarityPotion: {pool:'mana', gain:3, unit:'маны', full:'Запас маны полный'},
  staminaPotion: {pool:'stamina', gain:3, unit:'выносливости', full:'Запас выносливости полный'},
  defensePotion: potion('Защита +2', {defense:2}),
  windPotion: potion('Ветер +10% ходьбы', {walk:10}),
  soup: capacity('Суп','hp',10,'здоровья','HP'),
  bakedApple: capacity('Яблоко','mana',2,'маны','маны'),
  stew: meal('Рагу +1 защиты', {defense:1}),
  berryPie: capacity('Пирог','stamina',2,'выносливости','выносл.'),
  mintSalad: meal('Салат +5% ходьбы', {walk:5}),
};
for(const {dish,food} of anglerRows)effects[dish]=meal(food.label,food.bonuses);
export const consumable = item => Object.hasOwn(effects,item) ? effects[item] : null;

export function descriptionOfEffect(effect) {
  if (effect.pool) return 'Зелье · +'+effect.gain+' '+effect.unit;
  return (effect.description ?? effect.label)+' на '+effect.duration+' с';
}

// Keep the original soup field in both directions for existing worlds.
export function activeEffect(h, group) {
  if (group==='meal' && Number.isFinite(h.soupTime) && h.soupTime>0) return {item:'soup',time:h.soupTime};
  return h[group];
}
export function effectLabels(h) {
  return [activeEffect(h,'meal'),h.potion].filter(Boolean)
    .map(({item,time}) => effects[item].label+' · '+remainingSeconds(time)+' с');
}
export function clearEffects(h) {
  delete h.soupTime;
  delete h.meal;
  delete h.potion;
}
export function saveEffects(h) {
  const result = {};
  for (const group of ['meal','potion']) {
    const active = activeEffect(h,group);
    if (!active) continue;
    const {item,time} = active;
    const effect = typeof item==='string' && consumable(item);
    if (effect?.group!==group || !Number.isFinite(time) || time<=0 || time>effect.duration) continue;
    if (item==='soup') {
      if (time===h.soupTime) result.soupTime=time;
    } else result[group]={item,time};
  }
  return result;
}
export function startEffect(h,item) {
  const {group,duration} = effects[item];
  if (group==='meal') delete h.soupTime;
  if (item==='soup') {
    delete h.meal;
    h.soupTime=duration;
  } else h[group]={item,time:duration};
}

export function tickEffects(h,dt) {
  let mealExpired=false;
  if (h.soupTime>0 && (h.soupTime-=dt)<1e-8) {
    delete h.soupTime;
    mealExpired=true;
  }
  if (h.meal && (h.meal.time-=dt)<1e-8) {
    delete h.meal;
    mealExpired=true;
  }
  if (h.potion && (h.potion.time-=dt)<1e-8) delete h.potion;
  return mealExpired;
}
export const mealBonus = (h,key) => (h?.soupTime>0 ? effects.soup : effects[h?.meal?.item])?.[key] ?? 0;
export const potionBonus = (h,key) => effects[h?.potion?.item]?.[key] ?? 0;
