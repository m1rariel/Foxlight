import { fishingRod, catchItems, catchModes } from './fishing-items.js';
import { fishingChoice } from './fishing.js';
import { text } from './type.js';

const fishColors={
  [catchItems.common]:'acd4d3',
  [catchItems.rare]:'c09aee',
  [catchItems.legendary]:'ffd484',
};

export const rodPixels=[
  '.........##...',
  '........#w#...',
  '.......#w#s...',
  '......#w#.s...',
  '.....#w#..s...',
  '....#w#...s...',
  '....#w#...s...',
  '...#w#....s...',
  '..#w#.....s...',
  '..###.....r...',
  '.#h#......r...',
  '.#h#.....##...',
  '#h#...........',
  '.#............',
];
const rodColors={'#':'392e42',w:'d6a574',h:'915d55',s:'a9c4c3',r:'ec8067'};

const fishPixels=[
  '..........',
  '....##....',
  '#..#####..',
  'f##hffff#.',
  '#ffhff#ff#',
  '#ffffffff#',
  'f###ffff#.',
  '#...####..',
  '..........',
];

export function drawFishingItem(b,x,y,item) {
  if (item===fishingRod) {
    b.stamp(Math.floor(x-7),Math.floor(y-7),rodPixels,rodColors);
  } else {
    if (!Object.hasOwn(fishColors,item)) return false;
    b.stamp(Math.floor(x-5),Math.floor(y-4),fishPixels,{'#':'352d42',f:fishColors[item],h:'f5f3d3'});
  }
  return true;
}

export const fishingRequirements=catchModes.slice(1).map(mode=>mode.name+' с ур. '+mode.level).join(' · ');

export function drawFishingChoice(b,g,y,button) {
  const center=Math.floor(b.w/2);
  const {modes,index}=fishingChoice(g);
  const mode=catchModes.find(mode=>mode.id===g.fishing?.kind) ?? modes[index];
  const locked=!!g.fishing || modes.length===1;
  b.r(center-116,y,232,37,'21182d');
  text(b,'Вид улова',center,y+4,'fff1c8',.5);
  text(b,mode.name,center,y+15,'ffcb62',.5);
  text(b,fishingRequirements,center,y+27,'fff1c8',.5);
  for (const [id,dir,x] of [['fishing-prev',-1,center-109],['fishing-next',1,center+87]]) {
    const color=button(id,x,y+4,22,21);
    const ink=locked?'a99598':color;
    const tip=x+11+dir*4, back=x+11-dir*4;
    b.line(back,y+14,tip,y+14,ink);
    b.line(tip,y+14,tip-dir*4,y+10,ink);
    b.line(tip,y+14,tip-dir*4,y+18,ink);
  }
}

export function drawFishingLine(b,g,cam) {
  const line=g.fishing;
  if (!line) return;
  const x=line.x-cam, y=line.y+3;
  b.line(g.h.x-cam,g.h.y-19,x,y,'aac3bf');
  b.oval(x,y,2,2,line.phase==='bite'?'ffed98':'e8866b');
  if (line.phase==='bite') b.r(x-6,y+2,13,1,'e7fdce');
}

export function fishingHint(b,line) {
  if (line.phase==='wait') return 'Жди поклёвки';
  if (line.phase==='bite') return 'Клюёт! ЛКМ';
  const w=100,x=Math.floor((b.w-w)/2);
  b.r(x,61,w,6,'4c3a4a');
  b.r(x,69,Math.round(w*line.progress),3,'b2d881');
  if (line.phase==='rare') {
    const left=Math.max(0,line.position-.13);
    const right=Math.min(1,line.position+.13);
    b.r(x+Math.round(w*left),62,Math.round(w*(right-left)),4,'7d9a64');
    b.r(x+Math.round(w*line.fish),60,2,8,'ffdb8a');
    return 'A / D или стрелки · Удерживай рыбу в области';
  }
  b.r(x+28,62,50,4,'7d9a64');
  b.r(x+Math.round(w*line.tension),60,2,8,'ffdb8a');
  if (line.progress>=1) b.r(x,74,Math.round(w*(1-line.distance)),3,'92d4e1');
  return line.progress>=1?'Удерживай ЛКМ · Подтяни к берегу':'Удерживай и отпускай ЛКМ · Следи за натяжением';
}
