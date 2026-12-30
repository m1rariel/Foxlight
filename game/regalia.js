// #570. The source key is shared by drops, recipes, equipment and the rematch record.
export const regalia = Object.create(null);
export const pairEffects = Object.create(null);

const damage = (when, amount, text) => ({when, damage:amount, text:text+' +'+amount+'% урона'});
const reach = (when, amount, text) => ({when, reach:amount, text:text+' +'+amount+' пикс. вдаль'});
const poise = (when, amount, text) => ({when, poise:amount, text:text+' +'+amount+' к оглушению'});
const guard = (when, amount, text) => ({when, defense:amount, text:text+' +'+amount});
const reserve = (stat, amount, text) => ({bonuses:{[stat]:amount}, text:'+'+amount+' '+text});
function pair(source, name, kind, hp, strike, armorName, slot, defense, trait, bonus) {
  const item=source+'-weapon', armor=source+'-armor';
  regalia[item]={item,source,name,kind,damage:hp,tool:0,slots:['mainHand'],strike,bonus,
    effect:'Урон '+hp+' · '+strike.text};
  regalia[armor]={item:armor,source,name:armorName,kind:slot,defense,slots:[slot],trait,
    effect:'Защита +'+defense+' · '+trait.text};
  pairEffects[source]=bonus.text;
}

pair('mini-valley', 'Клык разгона','spear',15,damage('ground',10,'На земле'),
  'Шлем с клыками','head',2,reserve('stamina',1,'вын.'),reach('first',8,'1-й удар'));
pair('boss-valley', 'Корнеруб','sword',18,poise('heavy',2,'Заряд'),
  'Кора исполина','body',4,guard('ground',3,'на земле ещё'),damage('ground',14,'На земле'));

pair('mini-jungle', 'Серп лианы','dagger',15,reach('second',10,'2-й удар'),
  'Хват лозы','gloves',2,guard('poison',6,'при яде ещё'),damage('second',20,'2-й удар'));
pair('boss-jungle', 'Шип бутона','spear',23,damage('full',15,'При 100% HP'),
  'Мантия цветка','cloak',2,reserve('hp',6,'HP'),poise('third',2,'3-й удар'));

pair('mini-mushroom', 'Споровый веер','sword',24,reach('third',12,'3-й удар'),
  'Шляпка спор','head',4,guard('vulnerable',6,'при уязвимости ещё'),damage('third',16,'3-й удар'));
pair('boss-mushroom', 'Нить грибницы','dagger',22,damage('second',18,'2-й удар'),
  'Панцирь мицелия','body',7,reserve('mana',2,'маны'),reach('third',14,'3-й удар'));

pair('mini-desert', 'Зуб пескороя','dagger',23,damage('first',18,'1-й удар'),
  'Поножи червя','legs',4,guard('spent',5,'при 0 вын. ещё'),poise('first',1,'1-й удар'));
pair('boss-desert', 'Клинок бури','sword',32,reach('heavy',16,'Заряд'),
  'Венец песков','head',5,guard('blind',7,'при слепоте ещё'),damage('heavy',18,'Заряд'));

pair('mini-frost', 'Пика ледника','spear',34,poise('first',1,'1-й удар'),
  'Ледоступы','feet',3,guard('frost',6,'при холоде ещё'),damage('first',15,'1-й удар'));
pair('boss-frost', 'Белый оскал','dagger',30,damage('low',18,'Ниже 50% HP'),
  'Доспех пасти','body',10,reserve('hp',8,'HP'),poise('low',1,'Ниже 50% HP'));

pair('mini-crystal', 'Луч призмы','sword',38,reach('second',12,'2-й удар'),
  'Рукавицы граней','gloves',4,reserve('mana',2,'маны'),damage('second',22,'2-й удар'));
pair('boss-crystal', 'Жало зеркала','spear',43,damage('second',24,'2-й удар'),
  'Маска змея','head',6,guard('guard',4,'в блоке ещё'),reach('second',12,'2-й удар'));

pair('mini-depths', 'Уголь горна','dagger',32,damage('spent',18,'При 0 вын.'),
  'Кираса горна','body',10,guard('slow',6,'при замедлении ещё'),damage('heavy',15,'Заряд'));
pair('boss-depths', 'Пепельный раскол','sword',44,damage('heavy',14,'Заряд'),
  'Длани титана','gloves',4,reserve('stamina',2,'вын.'),poise('heavy',2,'Заряд'));

pair('mini-sky', 'Коготь сокола','spear',44,damage('fall',22,'В падении'),
  'Крыло сокола','cloak',3,guard('fall',5,'в падении ещё'),reach('air',12,'В воздухе'));
pair('boss-sky', 'Грань затмения','sword',46,damage('air',16,'В воздухе'),
  'Покров затмения','cloak',4,guard('air',4,'в воздухе ещё'),damage('ground',12,'На земле'));

Object.freeze(regalia);
Object.freeze(pairEffects);

// Arenas and dungeons keep position and velocity on the expedition, not the hero.
function applies(g, when, index, maxHP) {
  if (!g.h) return false;
  const h=g.h, body=g.expedition ?? h;
  switch (when) {
    case 'ground': return body.grounded;
    case 'air': return body.grounded===false;
    case 'fall': return body.grounded===false && body.vy>0;
    case 'first': return index===1;
    case 'second': return index===2;
    case 'third': return index===3;
    case 'heavy': return index===0;
    case 'full': return h.hp===maxHP;
    case 'low': return h.hp*2<maxHP;
    case 'spent': return h.stamina===0;
    case 'guard': return h.guarding;
    default: return h.conditions?.[when]?.remaining>0;
  }
}

export function regaliaPairActive(g, source) {
  const armor=regalia[source+'-armor'];
  return !!armor && g.h?.tool===0 && !g.h.offHandTool && g.gear?.mainHand===source+'-weapon' &&
    g.gear[armor.kind]===armor.item &&
    (source.startsWith('mini-') || !!g.bossRematchWins?.has(source.slice(5)));
}

export function regaliaDefense(g, armor) {
  const trait=armor.trait;
  return armor.defense+(trait?.defense && applies(g,trait.when) ? trait.defense : 0);
}

// Snapshot the weapon and both modifiers once per swing, including multi-target hits.
export function regaliaStrike(g, weapon, index, maxHP) {
  const strike=applies(g,weapon.strike.when,index,maxHP) ? weapon.strike : null;
  const bonus=regaliaPairActive(g,weapon.source) && applies(g,weapon.bonus.when,index,maxHP) ? weapon.bonus : null;
  return {
    damage:weapon.damage*(100+(strike?.damage??0)+(bonus?.damage??0))/100,
    reach:(strike?.reach??0)+(bonus?.reach??0),
    poise:(strike?.poise??0)+(bonus?.poise??0),
  };
}
