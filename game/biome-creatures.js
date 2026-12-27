// #120–121. The approved local rosters, in atlas order.
export const biomeCreatures = {
  crystal: [
    ['crystal-crab','Кристальный краб',12,5,.62,'pincer',29],
    ['prism-moth','Призменный мотылёк',6,2,.48,'dust',49,true],
    ['glass-spider','Стеклянный паук',8,3,.65,'drop',64,true],
    ['floating-eye','Парящий глаз',9,3,.64,'beam',112,true],
    ['living-geode','Живой жеод',10,4,.48,'ambush',31],
    ['shadow-spirit','Теневой дух',8,3,.56,'claws',34,true],
  ],
  depths: [
    ['ash-imp','Пепельный бес',8,3,.72,'blinkClaws',94],
    ['abyss-eye','Око бездны',10,3,.84,'beam',128,true],
    ['cursed-knight','Проклятый рыцарь',16,5,.92,'sword',50],
    ['weeping-soul','Плачущая душа',9,3,.70,'wave',64,true],
    ['hell-hound','Адская гончая',12,4,.70,'bounds',71],
    ['ember-keeper','Хранитель углей',14,5,1.05,'pillars',112],
  ],
};

export const biomeMobStats = Object.fromEntries(Object.values(biomeCreatures).flat().map(
  ([id,,hp,tier,windup,action,reach,fly]) => [id,Object.freeze({
    hp,windup,action,reach,fly:!!fly,
    sense:['glass-spider','living-geode','hell-hound','shadow-spirit'].includes(id)?'sound':'sight',
    heavy:tier===5,damage:tier===5?2:1,cooldown:tier===5?1.2:.8,
  })],
));
