import { dawnThread, hollowStar, yesterdayLight } from './ancient-items.js';

// The two scales share their metal and enamel ramps, but the pack needs
// its own silhouettes. A reduced combat sprite loses the guard and fuller.
const moon = {
  '#':'241c39', k:'483159', b:'986051', g:'e5a450', G:'ffe594',
  v:'74559c', V:'d09dea', d:'203762', s:'306690', t:'1fafa9',
  m:'53e9ca', M:'afffe3', w:'ffffeb',
};
const dawn = {
  '#':'301834', k:'612748', b:'a84145', r:'e74551', R:'ff7858',
  o:'ff9a42', g:'ffc64c', G:'ffe891', w:'fffdd9', v:'82416a',
};

const moonIcon = [
  '...........###',
  '.........##Mw#',
  '........#Mwmt#',
  '.......#Mwmt#.',
  '..#...#wMdt#..',
  '.#G#.#Mwmts#..',
  '.#g##Mwdts#...',
  '..#GwMmts#....',
  '..#Ggmts#.....',
  '...#wmtg##....',
  '..#Vt#bGgG#...',
  '.#gk#..###....',
  '#Mm#..........',
  '.##...........',
];
const dawnIcon = [
  '...........##.',
  '..........#w#.',
  '.........G#G#.',
  '........G#og#.',
  '.......G.#Rg#.',
  '..##..w.#rGw#.',
  '.#wG#G.#rGw#..',
  '..#og##RoG#...',
  '...#GwRog#....',
  '..#kgRgg#.....',
  '..#v#brG#.....',
  '.#gk#.ko#.....',
  '#wR#..#g#.....',
  '.##....#......',
];

// Upright masters. The crescent holds a turquoise cabochon below the
// three cuts in the fuller. The hand covers the centre of the grip.
const moonBlade = [
  '........#........',
  '.......#w#.......',
  '.......#Mm#......',
  '......#wMmt#.....',
  '......#wMmt#.....',
  '.....#wMMmts#....',
  '.....#wMmtts#....',
  '.....#Mmdmss#....',
  '.....#MmMdts#....',
  '.....#wMdmts#....',
  '.....#wMMdts#....',
  '.....#wMdmts#....',
  '.#...#MmMdts#..#.',
  '.#G#.#Mmdmts#.#G#',
  '.#wg##Mtddts##gg#',
  '..#Gg#tGmGts#gg#.',
  '..#bGgGwMmgGggb#.',
  '...#bGgMwtgGb#...',
  '....##bgtgb##....',
  '......#bgb#......',
  '......#Vvk#......',
  '......#vkk#......',
  '......#Vvk#......',
  '......#vkk#......',
  '......#Vvk#......',
  '......#Ggb#......',
  '.....#gMmgb#.....',
  '......#mtb#......',
  '.......###.......',
];

// The thread is drawn separately between its two settings so that it
// stays one continuous pixel wide when the curved blade rotates.
const dawnBlade = [
  '....##...........',
  '....#w#..........',
  '.....#G#.........',
  '.....#wg#........',
  '......#Gg#.......',
  '......#wgo#......',
  '.......#Gor#.....',
  '.......#wor#.....',
  '.......#wgrb#....',
  '.......#GorR#....',
  '.......#gorb#....',
  '......#wgrRb#....',
  '......#GorR#.....',
  '..##..#grRb#.....',
  '.#wG##GorR#......',
  '..#ggGwrbg####...',
  '...#boGgGgogGw#..',
  '....##GwrRbb##...',
  '.....#grrb##.....',
  '.....#bgb#.......',
  '....#g#vk#.......',
  '....#o#kv#.......',
  '....#b#vk#.......',
  '.....#gkb#.......',
  '......#Ggb#......',
  '......#wRk#......',
  '.......#b#.......',
  '........#........',
];

export function drawAncientIcon(b,item,x,y) {
  if(item===yesterdayLight) b.stamp(x-7,y-7,moonIcon,moon);
  else if(item===dawnThread) b.stamp(x-7,y-7,dawnIcon,dawn);
  else drawAncientWeapon(b,item,x-3,y+3,-Math.PI/4,.54);
}

function drawBlade(b,item,x,y,angle,scale) {
  const thread=item===dawnThread;
  const rows=thread?dawnBlade:moonBlade, colors=thread?dawn:moon;
  const length=thread?21:22;
  const cos=Math.cos(angle), sin=Math.sin(angle);
  const dx=cos*scale, dy=sin*scale;
  // Sample the master backwards. Forward rotation leaves holes in the
  // broad faces and turns a one-pixel bevel into scattered dots.
  const extent=Math.ceil(16*scale);
  const cx=Math.round(x+8*dx), cy=Math.round(y+8*dy);
  for(let v=cy-extent;v<=cy+extent;v++) {
    for(let u=cx-extent;u<=cx+extent;u++) {
      const along=Math.round(((u-x)*cos+(v-y)*sin)/scale);
      const row=rows[length-along];
      if(!row) continue;
      const across=Math.round(((v-y)*cos-(u-x)*sin)/scale);
      const color=colors[row[8+across]];
      if(color) b.p(u,v,color);
    }
  }
  if(thread) {
    b.line(x+7*dx+5*dy,y+7*dy-5*dx,x+20*dx+3*dy,y+20*dy-3*dx,dawn.G);
  }
  // Keep the glint upright during the swing. It catches the moon blade's
  // bevel or the middle of the taut thread between the two gold settings.
  if(scale>=1) {
    const along=thread?13.5:16, side=thread?-4:-2;
    const u=Math.round(x+along*dx-side*dy), v=Math.round(y+along*dy+side*dx);
    b.r(u-1,v,3,1,thread?dawn.G:moon.M);
    b.r(u,v-1,1,3,colors.w);
    if(!thread) {
      b.p(u,v-2,moon.m);
      b.p(u,v+2,moon.m);
    }
  }
}

export function drawAncientWeapon(b,item,x,y,angle,scale=1) {
  if(item===yesterdayLight || item===dawnThread) return drawBlade(b,item,x,y,angle,scale);
  if(item!==hollowStar) return;
  const dx=Math.cos(angle)*scale,dy=Math.sin(angle)*scale;
  const point=(along,across=0)=>[x+dx*along-dy*across,y+dy*along+dx*across];
  function paintLine([x1,y1],[x2,y2],color,width=1) {
    const steps=Math.max(1,Math.abs(Math.round(x2)-Math.round(x1)),Math.abs(Math.round(y2)-Math.round(y1)));
    const half=Math.floor(width/2);
    for(let i=0;i<=steps;i++) {
      const u=x1+(x2-x1)*i/steps,v=y1+(y2-y1)*i/steps;
      if(width===1)b.p(u,v,color);
      else b.r(u-half,v-half,width,width,color);
    }
  }
  const line=(p,q,color,width)=>paintLine(p,q,color,Math.max(1,Math.round(width*scale)));
  function star([u,v],radius,color) {
    paintLine([u-radius+1,v],[u+radius-1,v],color);
    paintLine([u,v-radius],[u,v+radius],color);
    if(radius>2)b.r(u-1,v-1,3,3,color);
  }
  const dark='382341';
  line(point(-9),point(17),dark,4);
  line(point(-7),point(15),'ab87e2',2);
  const p=point(19), r=Math.max(2,Math.round(5*scale));
  star(p,r,'dfa9ff');
  b.r(p[0]-1,p[1]-1,3,3,'3a285b');
  b.p(...point(20,-1),'fff4cc');
}
