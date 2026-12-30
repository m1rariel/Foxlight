import { regalia } from './regalia.js';
import { specialDamage } from './combat-scale.js';
import { equippedBow, durability } from './bow.js';
import { yesterdayLight, dawnThread, hollowStar } from './ancient-items.js';
import { equippedAncient } from './gear-equipped.js';
import { gearItems, gearSlots } from './gear.js';
import { characterFor } from './characters.js';
import { drawHero } from './hero.js';
import { packItem } from './item-art.js';
import { toolFor } from './inventory.js';
import { vitalLimit } from './vitals.js';
import { mix, surface, TAU } from './art.js';
import { text } from './type.js';
import { armorLimit, armorPoints } from './armor.js';

const amber = 'ffcb62', mint = 'a4e6cc', cream = 'fff1c8', bronze = 'b68b65';
const labels = new Map(gearSlots.map(slot => [slot.id,slot.label]));
const orbit = ['head','body','gloves','legs','feet','cloak','backpack',
  'amulet','ring1','ring2','accessory1','accessory2','accessory3','pet'].map((id,i,slots)=>{
  const angle = TAU*i/slots.length;
  return {id,x:89+Math.round(51*Math.sin(angle)),y:60-Math.round(51*Math.cos(angle))};
});

// Outline symbols for empty slots, independent of the items available in this world.
const symbols = {
  head:      ['....###....','..##.#.##..','.##..#..##.','.#...#...#.','#....#....#','#.#######.#','#.#.....#.#','#.#.....#.#','###.....###'],
  body:      ['..##...##..','.##.###.##.','##.......##','#.........#','###.....###','..#.....#..','..#######..','..#.....#..','..#######..'],
  gloves:    ['.....#.....','...#.#.#...','...#.#.#.#.','.#.#.#.#.#.','.#.#.....#.','.##......#.','..#.....#..','...######..','...#....#..','...######..'],
  legs:      ['.#########.','.#.......#.','.#########.','.#.......#.','.#...#...#.','.#..#.#..#.','#...#.#...#','#...#.#...#','#####.#####'],
  feet:      ['.######....','.#....#....','.######....','.#....#....','.#.....##..','.#.......#.','#.........#','###########','#.........#','###########'],
  cloak:     ['....###....','...#...#...','..#######..','..#..#..#..','.#..#....#.','.#..#....#.','#..#......#','#..#......#','###..#..###','...##.##...'],
  backpack:  ['...#####...','...#...#...','.#########.','.#.......#.','##.......##','#.#######.#','#...###...#','#.........#','#.........#','###########'],
  amulet:    ['#.........#','.#.......#.','..#.....#..','...#...#...','....###....','....#.#....','...#...#...','..#..#..#..','...#...#...','....#.#....','.....#.....'],
  ring:      ['...#####...','..#..#..#..','...#...#...','...#####...','..#.....#..','.#.......#.','.#.......#.','.#.......#.','..#.....#..','...#####...'],
  accessory: ['.....#.....','....#.#....','....#.#....','...#...#...','.##.....##.','#....#....#','.##.....##.','...#...#...','....#.#....','....#.#....','.....#.....'],
  pet:       ['...#...#...','..##...##..','..##...##..','#.........#','##..###..##','##.#...#.##','..#.....#..','.#.......#.','.#..###..#.','..##...##..'],
  hand:      ['....#.#....','..#.#.#.#..','..#.#.#.#..','..#.#.#.#..','#.#.....#..','##......#..','.#......#..','..#....#...','...####....'],
};

function symbol(b,x,y,id,color) {
  const map = symbols[id.replace(/[123]$/,'')];
  b.stamp(x-5,y-Math.floor(map.length/2),map,{'#':color});
}

const sky = surface(121,121,b=>{
  for (let y=0;y<121;y++) b.r(0,y,121,1,mix('12132b','54406c',y/120));
  for (let i=0;i<100;i++) b.p(i*71%121,(i*i*11+23*i)%119,i%3?'887ba4':'fff0ae');
  for (const [x,y] of [[37,31],[83,35],[96,53],[28,52],[62,21]]) b.star(x,y,2,'ffedc5');
  for (const [radius,color] of [[29,'755595'],[26,'c79fd7'],[23,'fff0bf']]) b.oval(60,53,radius,radius,color);
  for (let x=0;x<121;x+=2) {
    b.r(x,67+Math.floor(4*Math.sin(x*.2)+7*Math.cos(x*.11)),2,60,'504270');
    b.r(x,78+Math.floor(5*Math.cos(x*.2)),2,50,'292440');
  }
  for (let i=0;i<4;i++) {
    b.r(38-3*i,80+i*2,44+i*6,2,'211a36');
    b.r(38-3*i,80+i*2,44+i*6,1,i?'836688':'ffdd84');
  }
  for (let y=0;y<121;y++) for (let x=0;x<121;x++) {
    const radius = Math.hypot(x-60,y-60);
    if (radius>60) b.data[y*121+x]=0;
    else if (radius>59 || Math.abs(radius-51)<0.5) b.p(x,y,'ad815f');
    else if (Math.abs(radius-41)<0.5 && (x+y)%3) b.p(x,y,'866580');
  }
});

const ancientLabels = {
  [yesterdayLight]: ['Свет','G · повтор'],
  [dawnThread]: ['Нить','F мост · G взрыв'],
  [hollowStar]: ['Звезда','F · обмен'],
};

function handMedallion(b,g,app,button,id,x,y,choice) {
  const main = id==='mainHand';
  const hover = button(b,app,'wear:'+id,x,y,88,29,'plain')===amber;
  const item = g.gear?.[id], gear = gearItems[item];
  const compatible = choice?.slots.includes(id);
  const cx = x+(main?10:77), tx = x+(main?54:33);
  const rim = compatible?mint:hover?amber:bronze;
  b.oval(cx,y+9,10,10,rim);
  b.oval(cx,y+9,9,9,'231a33');
  b.oval(cx,y+9,8,8,hover?'694566':'443152');
  if (gear) packItem(b,cx,y+9,item);
  else symbol(b,cx,y+9,'hand',rim);
  if (compatible) b.r(x+2,y+3,2,2,mint);
  text(b,main?'Основная':'Вторая',tx,y+1,compatible?mint:cream,0.5);
  const compact=main && Object.hasOwn(ancientLabels,item) && ancientLabels[item];
  if (compact) {
    text(b,compact[0]+' '+specialDamage[item],tx,y+10,amber,.5);
    text(b,compact[1],x+44,y+20,mint,.5);
    if (hover) return equippedAncient(g.pack?.cells,item,g.equippedAncientId) ?? gear.name;
    return;
  }
  if (regalia[item]) {
    const type={dagger:'Кинжал',spear:'Копьё',sword:'Меч'}[gear.kind];
    text(b,type,tx,y+10,amber,.5);
    text(b,'Урон '+gear.damage,x+44,y+20,mint,.5);
    if (hover) return {item,count:1};
    return;
  }
  const seriesItem=gear?.id?.startsWith('R');
  const name=seriesItem?gear.name.split(' · ')[0]:item==='fangBlade'?'Клинок':gear?.name ?? 'Пусто';
  text(b,name,tx,y+10,gear?amber:'c4a59e',0.5);
  const bow=item==='bow' && equippedBow(g);
  const effect=item==='fangBlade'?'Урон '+specialDamage.fangBlade:gear?.effect;
  if (gear) text(b,bow?durability(bow)+'/100':effect,x+44,y+20,mint,0.5);
  if (hover) return labels.get(id)+(gear?' · '+(seriesItem || item==='fangBlade'?gear.name+' · ':'')+gear.effect:' · Пусто');
}

const meters = [
  ['hp','ff9283',['.##.##.','#######','#######','.#####.','..###..','...#...']],
  ['mana','89b7ff',['...#...','..###..','..###..','.#####.','.#####.','.#####.','..###..']],
  ['stamina',mint,['...###.','..###..','.###...','######.','..###..','..##...','.#.....']],
];

export function gearPanel(b,g,app,button,x,y) {
  const hero = characterFor(g.h.species);
  const equipped = [g.gear?.mainHand,g.gear?.offHand].filter(Boolean);
  const tool = equipped.find(item=>toolFor(item)===g.h.tool) ?? equipped[0];
  b.r(x,y,178,170,'241e36');
  b.blit(sky,x+29,y);
  const armor=armorPoints(g);
  text(b,'Защита',x+22,y+1,cream,0.5);
  text(b,Math.min(armor,armorLimit)+'%',x+22,y+10,mint,0.5);
  if (armor>armorLimit) {
    text(b,'Избыток',x+155,y+1,cream,0.5);
    text(b,'+'+(armor-armorLimit)+'%',x+155,y+10,amber,0.5);
  }
  drawHero(b,{species:hero.id,grounded:true,vx:0,stride:0,face:1,tool:tool?toolFor(tool):5,
    regaliaArmor:g.h.regaliaArmor,seriesWeapon:g.h.seriesWeapon,offHandTool:g.h.offHandTool,
    fangBlade:g.h.fangBlade,springBoots:g.h.springBoots,goldGlove:g.h.goldGlove,cosmeticScarf:g.h.cosmeticScarf},x+87,y+80,0);
  text(b,hero.name,x+89,y+89,cream,0.5);
  let hovered;
  const choice=gearItems[app.packSelection?.item];
  for (const slot of orbit) {
    const cx=x+slot.x, cy=y+slot.y;
    const hot=button(b,app,'wear:'+slot.id,cx-8,cy-8,17,17,'plain')===amber;
    const item=g.gear?.[slot.id], gear=gearItems[item];
    const compatible=choice?.slots.includes(slot.id);
    b.oval(cx,cy,8,8,compatible?mint:hot?amber:bronze);
    b.oval(cx,cy,7,7,'211932');
    b.oval(cx,cy,6,6,hot?'644567':'3e3155');
    if (gear) packItem(b,cx,cy,item);
    else symbol(b,cx,cy,slot.id,hot?cream:'e1c49c');
    if (compatible) b.r(cx-6,cy-6,2,2,mint);
    if (hot) hovered=gear?.bonuses || regalia[item] ? {item,count:1} : labels.get(slot.id)+(gear?' · '+gear.name+' · '+gear.effect:' · Пусто');
  }
  for (const [id,dx] of [['mainHand',0],['offHand',90]]) {
    hovered=handMedallion(b,g,app,button,id,x+dx,y+121,choice) ?? hovered;
  }
  for (const [i,[key,color,map]] of meters.entries()) {
    const sx=x+3+i*59;
    const value=Math.ceil(g.h[key]), limit=vitalLimit(g.h,key);
    b.stamp(sx,y+155,map,{'#':color});
    text(b,value+'/'+limit,sx+48,y+154,color,1);
    b.r(sx,y+164,48,3,'100f1c');
    b.r(sx,y+164,Math.round(48*g.h[key]/limit),3,color);
  }
  return hovered;
}

