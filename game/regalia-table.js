// Recipe numbers are permanent, including for old worlds. Winning the second
// roll saves the cost of making the other half of a one-off encounter's set.
export const miniNames = {
  valley:'Клыкастый секач', jungle:'Страж лиан', mushroom:'Споронос', desert:'Песчаный червь',
  frost:'Живой ледник', crystal:'Блуждающая призма', depths:'Живая топка', sky:'Небесный сокол',
};

function reward(number,source,percent,material,station,costs) {
  const [kind,zone]=source.split('-'), mini=kind==='mini';
  const weapon=source+'-weapon', armor=source+'-armor', part=source+'-part';
  return {source,zone,mini,weapon,armor,part,material,percent,
    guaranteed:mini?armor:weapon,extra:mini?weapon:armor,recipe:'R'+number,station,costs};
}
export const regaliaRows = [
  reward(186,'mini-valley',12,'Скол бивня','workbench',{wood:3,wildFur:2}),
  reward(187,'boss-valley',20,'Сердцевина корня','workbench',{wood:5,slimeGel:3}),
  reward(188,'mini-jungle',13,'Шип лианы','workbench',{copper:2,fiber:3}),
  reward(189,'boss-jungle',21,'Тычинка сердца','workbench',{cloth:2,wingDown:3}),
  reward(190,'mini-mushroom',14,'Споровая сумка','anvil',{bronze:2,mushroom:2}),
  reward(191,'boss-mushroom',22,'Царская грибница','anvil',{bronze:3,spiritDust:3}),
  reward(192,'mini-desert',15,'Зуб пескожила','anvil',{iron:2,shellChip:3}),
  reward(193,'boss-desert',23,'Солнце гробницы','anvil',{gold:2,glass:2}),
  reward(194,'mini-frost',16,'Вечная сосулька','anvil',{steel:2,ice:3}),
  reward(195,'boss-frost',24,'Иней из пасти','anvil',{steel:3,wildFur:4}),
  reward(196,'mini-crystal',17,'Ось призмы','anvil',{cobalt:2,crystal:3}),
  reward(197,'boss-crystal',26,'Зеркальная чешуя','anvil',{cobalt:3,lens:1}),
  reward(198,'mini-depths',18,'Сердце топки','forge',{titanium:2,coal:3}),
  reward(199,'boss-depths',28,'Палец титана','forge',{deepAlloy:2,shellChip:4}),
  reward(200,'mini-sky',20,'Маховое перо','forge',{deepAlloy:2,wingDown:3}),
  reward(201,'boss-sky',30,'Венец затмения','forge',{deepAlloy:2,spiritDust:4}),
];
export const regaliaBySource=Object.fromEntries(regaliaRows.map(row=>[row.source,row]));
export const regaliaParts=Object.fromEntries(regaliaRows.map(row=>[row.part,row.material]));
