import { fishingRod, catchItems, catchModes } from './fishing-items.js';
import { castingRows, fishingChoice } from './fishing.js';
import { CELL } from './grid.js';
import { names } from './biomes.js';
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

export function fishingLayout(b,g,app,bottom){
  const scale=100/(app.scale??100);
  // The HUD already has the hero's scaled feet. Only scale the offset
  // from the hero to each castable surface and leave the gauge above y=80.
  const water=castingRows(g).map(y=>g.h.y+app.viewTop+(y-g.h.y)*scale);
  const clear=top=>water.every(v=>v+CELL*scale<=top-1 || top+38<=v);
  const belt=[bottom+243,b.h-45,131,84].find(clear)??bottom+243;
  const choice=[bottom+178,b.h-110,84,131,178,b.h-47].find(y=>
    Math.abs(y-belt)>=46 && clear(y))??bottom+178;
  return {belt,choice};
}

export function drawFishingChoice(b,g,y,button) {
  const center=Math.floor(b.w/2);
  const {modes,index}=fishingChoice(g);
  const mode=catchModes.find(mode=>mode.id===g.fishing?.kind) ?? modes[index];
  const locked=!!g.fishing || modes.length===1;
  b.r(center-116,y,232,37,'21182d');
  if(g.fishing)text(b,names[g.fishing.zone],center,y+4,'a4e6cc',.5);
  else {
    const ink=button('fishing-guide',center-80,y+2,160,22,'plain');
    text(b,'Улов и шансы  >',center,y+4,ink==='ffcb62'?ink:'a4e6cc',.5);
  }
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
    const left=Math.max(0,line.position-line.band);
    const right=Math.min(1,line.position+line.band);
    b.r(x+Math.round(w*left),62,Math.round(w*(right-left)),4,'7d9a64');
    b.r(x+Math.round(w*line.fish),60,2,8,'ffdb8a');
    return 'A / D или стрелки · Удерживай рыбу в области';
  }
  b.r(x+28-Math.round(w*line.margin),62,50+2*Math.round(w*line.margin),4,'7d9a64');
  b.r(x+Math.round(w*line.tension),60,2,8,'ffdb8a');
  if (line.progress>=1) b.r(x,74,Math.round(w*(1-line.distance)),3,'92d4e1');
  return line.progress>=1?'Тяни ЛКМ в зелёной зоне · у правого края отпускай':'Удерживай и отпускай ЛКМ · Следи за натяжением';
}
