// The first choice in each row is the default for a new Mac profile.
const toggle = [true, false];
export const combatRows = [
  ['numbers', 'Числа урона и лечения', toggle],
  ['bars', 'Полосы здоровья', toggle],
  ['elite', 'Подсветка элиты', toggle],
  ['flashes', 'Вспышки попаданий', toggle],
  ['trails', 'Следы быстрых движений', toggle],
  ['edges', 'Затемнение при уроне', toggle],
  ['shake', 'Тряска камеры', [0.5, 0, 1], ['50%', 'Выкл', '100%']],
  ['particles', 'Частицы', ['high', 'off', 'low'], ['Высокие', 'Выкл', 'Низкие']],
];

export function combatOptions(raw) {
  const result = {};
  for (const [key, , values] of combatRows) {
    result[key] = values.includes(raw?.[key]) ? raw[key] : values[0];
  }
  return result;
}
