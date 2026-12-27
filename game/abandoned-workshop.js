import { modelComplete } from './village.js';
import { round, sin } from './art.js';

// This stretch of the original valley is level on every seed. Like the
// carpenter, stay anchored to the original ground even after player edits.
export function abandonedWorkshop(g) {
  const x = 1072;
  return g.map.biomeAt?.(x, 0) === 'valley' ? { x, y:g.map.ground(x) } : null;
}

const ink = '2b2037', shade = '523344', wood = '945044', oak = 'ca7647', edge = 'f6ad60';
const pennant = [
  'rrrrrrrrrrr',
  'rbbbbbbbbbr',
  'rbybbbbbybr',
  'rbyybbbyybr',
  'rbyyyyyyybr',
  'rbbyyyyybbr',
  'rbbbyyybbbr',
  'rbbbbybbbbr',
  'rbbbbbbbbbr',
  'rbbbrbbrbr.',
  'rb.r.bbr...',
  'r....r.....',
];
const plans = [
  '..##############..',
  '.#wwwwwwwwwwwww#..',
  '#wt============t#.',
  '#wt=cccc=======t#.',
  '#wt=c==c=ccccc=t#.',
  '#wt=cccc=======t#.',
  '#wt=c==c=ccc===t#.',
  '#wt=cccc=======t#.',
  '#wt============t#.',
  '.#wwwwwwwwwwwwww#.',
  '#h#############hh#',
  '.###############..',
];
const paper = {'#':ink, w:'fff2b0', h:'d78647', t:'87e4ef', '=':'256094', c:'e2ffff'};

export function paintAbandonedWorkshop(b, g, cam) {
  const site = g.recipeSites.abandoned;
  if (!site) return;
  const x = round(site.x - cam), y = site.y;
  if (x < -32 || x >= b.w + 32 || y + b.offsetY <= 0 || y + b.offsetY - 60 >= b.h) return;
  const rect = (u,v,w,h,color) => b.r(x+u,y+v,w,h,color);
  const line = (u,v,a,d,color,size) => b.line(x+u,y+v,x+a,y+d,color,size);

  // Broken wall, mortised posts and a brace left under the open rafters.
  for (let i=0; i<9; i++) {
    const h = [34,36,39,42,45,41,30,23,27][i], u = i*5-22;
    rect(u,-h,6,h,ink);
    rect(u+1,1-h,4,h-2,i%3 ? shade : '664048');
    rect(u+1,1-h,1,7,wood);
  }
  line(-19,-21,-4,-36,ink,6);
  line(-19,-21,-4,-36,wood,4);
  for (const u of [-23,18]) {
    const top = u<0 ? -37 : -30;
    rect(u,top,6,-top,ink);
    rect(u+1,top+1,4,-top-2,wood);
    rect(u+1,top+1,1,-top-3,oak);
    rect(u-1,-7,8,7,ink);
    rect(u,-6,6,5,'686078');
    rect(u,-6,5,1,'afa0a0');
  }
  rect(-25,-37,42,6,ink);
  rect(-24,-36,39,3,wood);
  rect(-23,-36,27,1,oak);
  for (const [u,v,a,d] of [[-27,-34,0,-53],[0,-53,11,-45],[13,-36,28,-26]]) {
    line(u,v,a,d,ink,7);
    line(u,v,a,d,wood,5);
    line(u,v-1,a,d-1,edge,2);
  }
  // Moss spills over the eaves. The longer tendril catches the wind.
  for (const [u,v,h] of [[-27,-38,6],[-22,-42,5],[-17,-45,4],[-2,-56,3],[17,-37,5],[22,-34,4]]) {
    rect(u,v,7,h,'315446');
    rect(u,v-1,6,3,'65933e');
    rect(u+1,v-1,4,1,'c3d956');
  }
  for (let i=0; i<6; i++) {
    const u = -25 + round(i*.4*sin(g.t*2+i*.35));
    rect(u,-34+i*3,1,4,'315446');
    rect(u-(i%2)*3,-33+i*3,4,2,i%2 ? '639b40' : '97bd48');
  }
  // The same fox as in the village, on a frayed, sun-bleached pennant.
  b.stamp(x-17,y-35,pennant,{r:'78384a',b:'ad5252',y:'f3cd94'});
  rect(-18,-36,13,1,edge);
  line(-3,-30,11,-30,ink,4);
  rect(-4,-31,5,3,oak);
  rect(1,-31,12,2,'c1c2bd');
  for (let i=2; i<13; i+=2) rect(i,-29,1,1,'8991a5');
  for (const u of [-13,10]) {
    rect(u,-12,5,12,ink);
    rect(u+1,-11,3,10,wood);
    rect(u+1,-9,1,7,oak);
  }
  rect(-16,-14,34,6,ink);
  rect(-15,-13,32,3,oak);
  rect(-15,-13,31,1,edge);
  rect(-10,-6,21,3,shade);
  const studied = modelComplete(g);
  const age = g.villageFx?.type === 'abandoned' ? Math.max(0,g.t-g.villageFx.start) : 1;
  const lift = round(7*sin(Math.PI*Math.min(1,age)));
  const opening = Math.min(1,Math.max(0,(age-.18)/.72));
  // Move the little ladder from the floor to the eaves of the model.
  if (studied || !g.modelLadder) {
    const u = studied ? 17 : -14, v = studied ? -14 : 0;
    rect(u-3,v-9,7,9,ink);
    for (let i=2; i<=8; i+=3) rect(u-2,v-i,5,1,'ffda86');
    for (const side of [-2,2]) rect(u+side,v-9,1,9,'edaa54');
  }
  // The unfinished miniature gets two windows just above floor level.
  rect(4,-22,12,8,ink);
  rect(5,-21,10,6,'dd985b');
  rect(9,-18,2,4,shade);
  for (let i=0; i<6; i++) {
    rect(8-i,-27+i-lift,4+2*i,2,ink);
    rect(9-i,-27+i-lift,2+2*i,1,i%2 ? 'a53e45' : 'e06c4a');
  }
  if (studied && opening>0) {
    const rows = round(3+opening*(plans.length-3));
    b.stamp(x-15,y-13-rows,plans.slice(-rows),paper);
    for (const u of [6,12]) {
      rect(u-1,-19,4,4,shade);
      rect(u,-18,2,2,'ffec87');
    }
  } else {
    // A ribbon holds the rolled plans until the player examines them.
    const v = -20 + round(sin(g.t*3));
    rect(-15,v,17,6,ink);
    rect(-14,v+1,15,4,paper.w);
    rect(-14,v+3,15,2,paper.t);
    rect(-13,v+2,1,2,paper['=']);
    rect(-8,v,3,6,'ad3944');
    rect(-7,v,1,5,'ff8b59');
    const flash = Math.max(0,sin(g.t*4));
    if (flash > .2) b.star(x-4,y+v-2,round(3*flash),'fffbd3');
  }
}
