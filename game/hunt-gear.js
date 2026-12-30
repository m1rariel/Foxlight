const ring = ['ring1', 'ring2'];
const amulet = ['amulet'];
const pin = ['accessory1', 'accessory2', 'accessory3'];
const labels = {
  magnet:' пикс. к подбору', jump:'% высоты прыжка', attack:'% скорости атак',
  rush:'% темпа атак без маны',
  hp: ' HP', stamina: ' вын.', mana: ' маны', walk: '% ходьбы',
  wounded: '% ходьбы до 50% HP', winded: '% ходьбы при 0 вын.',
  drained: '% ходьбы без маны', unhurt: '% ходьбы при 100% HP',
  mining:'% скорости добычи руды', woodcut:'% скорости рубки',
  ward:' защиты', lastStand:'% темпа атак при 0 вын.',
};

export function jewelEffect(bonuses) {
  return Object.entries(bonuses).map(([key, n]) => {
    if (key==='mud') return 'Время замедления / 2';
    if (key==='venom') return '−1 HP урона от яда';
    if (key==='frost') return 'Время холода / 2';
    if (key==='blind') return 'Время слепоты / 2';
    if (key==='fatigue') return 'Время усталости / 2';
    if (key==='air') return '−'+n+'% расхода воздуха';
    return '+' + n + labels[key];
  }).join(' · ');
}
function jewel(name, slots, bonuses) {
  return { name, slots, bonuses, effect:jewelEffect(bonuses) };
}

// Species trophies are drops only. Each region also has a separate craft.
export const huntGear = {
  'trophy-slime': jewel('Кольцо искорки', ring, {hp:3, mana:1}),
  'trophy-hedgehog': jewel('Ежевичная брошь', pin, {hp:4, stamina:1}),
  'trophy-wasp': jewel('Жёлудь на нити', amulet, {stamina:1, walk:3}),
  'trophy-boar': jewel('Клык корнерыла', amulet, {hp:8, stamina:2}),
  'trophy-magpie': jewel('Перо-серп', pin, {mana:1, magnet:24}),
  'trophy-stump': jewel('Кольцо корней', ring, {hp:6, walk:1}),
  'hunt-valley': jewel('Лесная пряжка', pin, {hp:5, walk:3}),

  'trophy-frog': jewel('Кольцо пузырей', ring, {mana:2, jump:8}),
  'trophy-leech': jewel('Кровавый янтарь', amulet, {hp:5, wounded:6}),
  'trophy-heron': jewel('Хохолок цапли', pin, {stamina:2, walk:3}),
  'trophy-crab': jewel('Омутный перстень', ring, {hp:10, mana:2}),
  'trophy-dragonfly': jewel('Брошь-фонарик', pin, {mana:2, unhurt:5}),
  'trophy-doll': jewel('Торфяной идол', amulet, {hp:7, mana:1}),
  'hunt-jungle': jewel('Амулет заводи', amulet, {mana:3, mud:100}),

  'trophy-amanita': jewel('Алая шляпка', pin, {hp:6, unhurt:5}),
  'trophy-snail': jewel('Виток трутовика', amulet, {hp:12, stamina:2}),
  'trophy-jelly': jewel('Кольцо разряда', ring, {mana:3, drained:6}),
  'trophy-mantis': jewel('Парные серпы', pin, {stamina:3, attack:6}),
  'trophy-mole': jewel('Коготь землероя', amulet, {hp:6, stamina:2}),
  'trophy-puffball': jewel('Звёздная спора', pin, {hp:4, mana:3}),
  'hunt-mushroom': jewel('Перстень грибницы', ring, {mana:2, stamina:3}),

  'trophy-scorpion': jewel('Жало обелиска', pin, {hp:8, winded:7}),
  'trophy-cobra': jewel('Солнечное кольцо', ring, {mana:3, walk:4}),
  'trophy-vulture': jewel('Маска грифа', amulet, {stamina:3, unhurt:7}),
  'trophy-scarab': jewel('Печать скарабея', ring, {hp:13, stamina:3}),
  'trophy-hound': jewel('Глиняный свисток', pin, {stamina:2, walk:5}),
  'hunt-desert': jewel('Пояс барханов', pin, {hp:8, venom:1}),

  'trophy-ibex': jewel('Рог ледника', amulet, {hp:12, stamina:4}),
  'trophy-owl': jewel('Брошь-клинок', pin, {mana:3, unhurt:8}),
  'trophy-golem': jewel('Сланцевое ядро', amulet, {hp:15, mana:3}),
  'trophy-leopard': jewel('Двойная кисть', pin, {stamina:3, walk:5}),
  'trophy-bat': jewel('Перстень эха', ring, {mana:4, drained:8}),
  'trophy-centipede': jewel('Кольцо пластин', ring, {hp:9, wounded:8}),
  'hunt-frost': jewel('Знак перевала', pin, {hp:9, stamina:3}),

  'trophy-crystal-crab': jewel('Гранёная клешня', pin, {hp:13, mana:4}),
  'trophy-prism-moth': jewel('Призменный бант', pin, {mana:4, walk:4}),
  'trophy-glass-spider': jewel('Стеклянная сеть', amulet, {stamina:4, winded:8}),
  'trophy-floating-eye': jewel('Перстень взора', ring, {hp:7, mana:4}),
  'trophy-living-geode': jewel('Сердце жеода', amulet, {hp:11, mana:2}),
  'trophy-shadow-spirit': jewel('Кольцо сумерек', ring, {mana:3, wounded:8}),
  'hunt-crystal': jewel('Многогранник', amulet, {mana:4, rush:12}),

  'trophy-ash-imp': jewel('Пепельная искра', pin, {mana:3, winded:9}),
  'trophy-abyss-eye': jewel('Зрачок бездны', amulet, {mana:5, drained:9}),
  'trophy-cursed-knight': jewel('Перстень клятвы', ring, {hp:15, stamina:4}),
  'trophy-weeping-soul': jewel('Слеза души', pin, {hp:8, mana:4}),
  'trophy-hell-hound': jewel('Огненный ошейник', amulet, {hp:9, walk:5}),
  'trophy-ember-keeper': jewel('Вечный уголёк', pin, {hp:14, wounded:10}),
  'hunt-depths': jewel('Печать горнила', ring, {hp:10, mana:4}),

  'trophy-winged-guard': jewel('Крылатый герб', pin, {hp:10, unhurt:9}),
  'trophy-storm-spirit': jewel('Кольцо молнии', ring, {mana:4, walk:5}),
  'trophy-cloud-drake': jewel('Чешуя облаков', pin, {stamina:4, walk:5}),
  'trophy-sky-automaton': jewel('Небесный ротор', amulet, {hp:14, mana:5}),
  'trophy-star-deer': jewel('Созвездие рогов', amulet, {stamina:5, unhurt:9}),
  'trophy-moon-phantom': jewel('Зеркало луны', pin, {mana:5, wounded:9}),
  'hunt-sky': jewel('Перстень высоты', ring, {stamina:4, jump:12}),
};
