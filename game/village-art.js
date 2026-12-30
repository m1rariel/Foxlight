import { paintResident } from './resident-art.js';
import { paintTailor } from './tailor-art.js';
import { floor, round, sin } from './art.js';
import { workshopSites } from './workshop-art.js';

const ink = '281f30';
const carpenter = [
  '..###......###..',
  '.#ttt#....#ttt#.',
  '.#tet######tet#.',
  '..#tttttttttt#..',
  '..#thhhhhhhht#..',
  '.#thhhhhhhhhht#.',
  '.#th#hhhh#hht#..',
  '.#th#heeh#hht#..',
  '..#hhe##ehhh#...',
  '...#hheehhh#....',
  '....#######.....',
  '...#nnppnnn#....',
  '..#tnnppnnnt#...',
  '.#tt#ppppp#tt#..',
  '.#tt#ppppp#tt#..',
  '..###ppapp###...',
  '....#ppapp#.....',
  '....#ppppp#.....',
  '....#aaaaa#.....',
  '....#nn#nn#.....',
  '....#nn#nn#.....',
  '...#ddd#ddd#....',
  '...#########....',
];
const dyer = [
  '......#####.....',
  '....##uVVVV#....',
  '...#uVVVvvvV##..',
  '..#VVvvvkvvvvV#.',
  '.#vvvKKyKKvvvV#.',
  '..#vvvkKkvvvv#..',
  '..###########...',
  '.#msslllllssm#..',
  '.#s##slls##ss#..',
  '.#sm#mllm#mss#..',
  '..#sli##ills#...',
  '...#sliiiis#....',
  '....#######.....',
  '...#vVBBBVv#....',
  '..#s#vVBVv#s#...',
  '.#ls#bbbbv#ls#..',
  '.#ss#bBbkB#ss#..',
  '..##bbbkKb###...',
  '...#bGbbbbv#....',
  '...#bbbbbbv#....',
  '...#########....',
  '....#mm#mm#.....',
  '....#######.....',
];

const villager = [
  '..##........##..',
  '.#hh########hh#.',
  '.#hwttttttttwh#.',
  '..#thhhhhhhtt#..',
  '..#hhehhhhheh#..',
  '.#hhhdhhhhhdhh#.',
  '.#hddddhhddddh#.',
  '.#hd#llddll#dh#.',
  '.#hd#leeeel#dh#.',
  '..#lee####eel#..',
  '...#leeeeeel#...',
  '....########....',
  '...#KKKKKkkk#...',
  '...#kkkKyKk#....',
  '..#h#nnkKk#h#...',
  '.#th#nnoKn#ht#..',
  '.#tt#nnonn#tt#..',
  '..###nnonn###...',
  '....#ddodd#.....',
  '....#hh#hh#.....',
  '....#tt#tt#.....',
  '...#ddd#ddd#....',
  '...#########....',
];

// The heads overlap the first row of the apron on a downbeat. Boots stay planted.
function parts(sprite, neck, eyes, fur) {
  const head = sprite.slice(0,neck);
  const blink = head.slice();
  blink[eyes] = blink[eyes].slice(0,3) + blink[eyes].slice(3,11).replaceAll('#',fur) + blink[eyes].slice(11);
  return {head, blink, body:sprite.slice(neck)};
}
const villagers = {
  villager:parts(villager,12,7,'d'),
  carpenter:parts(carpenter,11,6,'h'),
  dyer:parts(dyer,13,8,'s'),
  farmer:parts(workshopSites.farmer,13,8,'t'),
  herbalist:parts(workshopSites.herbalist,13,8,'l'),
};

function woodwork(b,x,y,beat) {
  // A mallet follows a short arc, rests against the board, then lifts slowly.
  const lift = [2,3,5,7,7,4,0,0,0,1,2,2][beat];
  const u = x-12+round(lift*.6), v = y-8-lift;
  b.r(x-16,y-7,11,4,ink);
  b.r(x-15,y-6,9,2,'bf683e');
  b.r(x-15,y-6,7,1,'ffca72');
  b.r(x-14,y-3,7,3,ink);
  b.r(x-13,y-3,5,2,'994c39');
  b.line(x-5,y-8,u,v,ink,3);
  b.line(x-5,y-8,u,v,'efaa5a');
  b.line(u-1,v-1,u-1+round(lift*.32),v+1,ink,3);
  b.line(u-1,v-1,u-1+round(lift*.32),v+1,'adc3ce');
  b.r(x-6,y-9,2,2,'ebbc7e');
  if (beat===6 || beat===7) {
    b.p(x-16-(beat-6)*2,y-10,'ffdb87');
    b.p(x-15,y-9-(beat-6)*2,'ffaf51');
  }
}

function dyeBucket(b,x,y,beat) {
  const u = x+10+round(2*sin(beat*Math.PI/6));
  b.line(x+5,y-8,u,y-12,ink,3);
  b.line(x+5,y-8,u,y-12,'d2dee1');
  b.line(u,y-14,x+11,y-5,ink,3);
  b.line(u,y-14,x+11,y-5,'efbf79');
  b.r(x+7,y-7,10,5,ink);
  b.r(x+8,y-2,8,2,ink);
  b.r(x+9,y-4,6,3,'63334c');
  b.r(x+8,y-5,8,2,'c07541');
  b.r(x+8,y-6,8,2,'b62869');
  b.r(x+9+beat%4,y-6,3,1,'ff94ac');
  b.r(x+13,y-5,1,3,'f44676');
}

function harvest(b,x,y,beat) {
  const lift = round(1.6*sin(beat*Math.PI/6));
  // The farmer checks an ear of wheat, the awns trailing the moving paw.
  const u=x+8+round(lift*.6), v=y-14+lift;
  b.line(x+5,y-6,u,v,ink,3);
  b.line(x+5,y-6,u,v,'ebb758');
  for (let i=0;i<3;i++) {
    b.r(u-2,v+i*2,2,2,'e89037');
    b.r(u+1,v+i*2-1,2,2,'ffcd57');
    b.p(u+1,v+i*2-1,'fff493');
  }
  b.r(u,v-2,1,4,'fff1a8');
  b.r(x+5,y-8+lift,2,2,'ffd679');
}

function herbs(b,x,y,beat) {
  const u=x-8+round(sin(beat*Math.PI/6)), v=y-10+round(2*sin(beat*Math.PI/6));
  b.line(x-4,y-7,u,v,ink,3);
  b.line(x-4,y-7,u,v,'d2dee1');
  b.line(u,v+1,u-1,v-5,ink,2);
  b.r(u-4,v-4,4,2,'38775a');
  b.r(u-3,v-4,2,1,'bade69');
  b.r(u,v-6,3,2,'75c96f');
  b.r(u-2,v-7,2,3,'a85597');
  b.r(u-2,v-7,2,1,'ffbfd2');
}

function wave(b,x,y,beat) {
  const lift=[0,0,1,3,5,6,5,6,4,2,0,0][beat];
  const u=x+7+round(lift/2), v=y-7-lift;
  b.line(x+5,y-8,u,v,ink,4);
  b.line(x+5,y-8,u,v,'df9464',2);
  b.r(u-1,v-1,2,2,'ffe780');
}

const gestures = {villager:wave, farmer:harvest, herbalist:herbs, carpenter:woodwork, dyer:dyeBucket};

export function paintVillagers(b,g,cam,colors) {
  function draw(site,kind,speed,phase) {
    if (!site || site.cooldown>0) return;
    const x=round(site.x-cam), y=round(site.y), t=g.t ?? 0;
    if (x < -40 || x >= b.w+40 || y+b.offsetY<0 || y+b.offsetY>=b.h+45) return;
    paintResident(b,x,y,23,(b,x,y)=>{
      const beat=floor(t*speed+phase)%12;
      const sprite=villagers[kind];
      const head=(floor(t*12)+phase*3)%43===2 ? sprite.blink : sprite.head;
      const dip=beat>=6 && beat<=8 ? 1 : 0;
      b.oval(x,y-1,8,1,'533349');
      b.stamp(x-8,y-sprite.body.length,sprite.body,colors);
      b.stamp(x-8,y-23+dip,head,colors);
      gestures[kind](b,x,y,beat);
    });
  }
  for (const site of g.workshopSites ?? []) {
    if (site.item==='farmer') draw(site,'farmer',5,4);
    if (site.item==='herbalist') draw(site,'herbalist',4,8);
  }
  draw(g.recipeSites?.carpenter,'carpenter',9,0);
  // The nearby tree canopy covers both arrows in the background pass.
  const elder=g.recipeSites?.villager;
  const sign=g.residents?.find(r=>r.role==='villager')?.camp ?? elder;
  if (sign && sign.x-cam>=-4 && sign.x-cam<b.w+23 && sign.y+b.offsetY>0 && sign.y+b.offsetY<b.h+65) {
    const age=g.villageFx?.type==='villager' ? Math.max(0,g.t-g.villageFx.start) : Infinity;
    trailSign(b,round(sign.x-cam)-10,sign.y,g.knownRecipes?.has('R154'),age);
  }
  draw(elder,'villager',5,1);
  draw(g.recipeSites?.dyer,'dyer',7,2);
  paintTailor(b,g,cam);
}

function post(b,x,y,height) {
  b.r(x-2,y-height,5,height,ink);
  b.r(x-1,y-height+1,3,height-2,'88423b');
  b.r(x-1,y-height+1,1,height-3,'e19750');
  b.r(x-2,y-height+4,5,2,'512c3c');
  b.p(x,y-height+5,'ffd781');
}

// Alternating fabric panels widen toward the scalloped edge.
function canopy(b,x,y,panels,cloth) {
  const half=panels*3;
  for (const side of [-1,1]) post(b,x+side*(half-5),y,44);
  b.r(x-half+3,y-41,panels*6-6,6,ink);
  b.r(x-half+4,y-40,panels*6-8,2,'bf6e45');
  b.poly(ink,x-half+4,y-47,x+half-4,y-47,x+half+2,y-34,x-half-2,y-34);
  for (let i=0;i<panels;i++) {
    const u=x-half+6*i;
    const [shadow,mid,light]=i%2 ? ['aa593d','edb05d','ffe591'] : cloth;
    for (let j=0;j<10;j++) {
      const edge=n=>round((1-j/9)*(4-8*n/panels));
      b.r(u+edge(i),y-45+j,6+edge(i+1)-edge(i),1,j<2?light:j<8?mid:shadow);
    }
    b.r(u-1,y-36,8,5,ink);
    b.r(u,y-32,6,2,ink);
    b.r(u,y-36,6,3,mid);
    b.r(u+1,y-33,4,2,shadow);
    b.r(u+1,y-36,4,1,light);
  }
  b.r(x-half+5,y-48,panels*6-10,3,ink);
  b.r(x-half+6,y-47,panels*6-12,1,'ffcd77');
}

const fox = ['x.....x','xx...xx','xxxxxxx','.xxxxx.','..xxx..','...x...'];

function dyeShop(b,x,y,t,dyed,age) {
  canopy(b,x,y,7,['572e73','8950ad','ce93dc']);
  const u=x+14, drift=round(sin(t*2));
  // Raise the emblem above the player standing at the bush.
  post(b,u+5,y,57);
  b.r(u-7,y-54,15,3,ink);
  b.r(u-6,y-53,13,1,'e19750');
  const [shadow,mid,light]=['aa806e','fff2cd','e4ad7e'];
  for (let i=0;i<17;i++) {
    const left=u-5+(i>11?drift:0);
    b.r(left-1,y-51+i,13,1,ink);
    if (i===16) continue;
    b.r(left,y-51+i,11,1,shadow);
    b.r(left+1,y-51+i,9,1,i===14?light:mid);
  }
  if (dyed && age>.21) b.stamp(u-3,y-47,fox,{x:'c4253c'});
  if (dyed && age<.55) {
    const f=age/.55;
    for (let i=-2;i<=2;i++) {
      b.r(u+round(i*5*f),y-11-round((34-i*i)*4*f*(1-f)),2,2,'dc2443');
    }
  }
  for (const [dx,dy] of [[-3,-8],[4,-8],[1,-11]]) {
    b.oval(u+dx,y+dy,4,3,ink);
    b.oval(u+dx,y+dy,3,2,'437c4d');
    b.r(u+dx-1,y+dy-2,3,1,'a0c752');
    b.r(u+dx,y+dy,2,2,'e43557');
    b.p(u+dx,y+dy,'ff9991');
  }
  b.r(u-3,y-52,1,3,'ffc76a');
  b.r(u+3,y-52,1,3,'ffc76a');
}

function farmShop(b,x,y) {
  canopy(b,x,y,9,['813037','d34e36','ff9750']);
  b.r(x-25,y-18,22,4,ink);
  b.r(x-24,y-17,20,2,'b76838');
  b.r(x-24,y-17,20,1,'f5b765');
  for (let i=0;i<=2;i++) {
    const u=x+7*i,v=y-29+(i%2===0?0:3);
    b.r(u-1,y-31,2,5,ink);
    b.oval(u,v,3,4,ink);
    b.oval(u,v,2,3,'bd632f');
    b.r(u-1,v-2,2,5,'ffbe47');
    b.p(u,v-2,'fff39a');
    b.line(u-2,v+1,u,v+3,'83b445');
  }
}

function arrow(b,x,y,scale) {
  const u=n=>x+round(scale*n);
  b.poly(ink,u(-11),y-5,u(7),y-5,u(12),y,u(7),y+5,u(-11),y+5);
  b.poly('ba6039',u(-9),y-3,u(6),y-3,u(9),y,u(6),y+3,u(-9),y+3);
  b.line(u(-8),y,u(6),y,'ffeb8d',2);
  b.line(u(4),y-2,u(6),y,'ffeb8d',2);
  b.line(u(4),y+2,u(6),y,'ffeb8d',2);
  b.p(u(-7),y-2,'ffba62');
}

function trailSign(b,x,y,ready,age) {
  post(b,x,y,64);
  arrow(b,x,y-56,-1);
  arrow(b,x,y-45,ready ? -Math.cos(Math.PI*Math.min(age/.45,1)) : -1);
}

function hedgehog(b,x,y,healed,t) {
  if (!healed) {
    const v=y-4+round(.6*sin(t*4));
    b.stamp(x-6,v-4,[
      '..#.#.#.....',
      '.#whwhw##...',
      '#whwdwww##..',
      '.#wwwdweee#.',
      '#wdwwhe#eh##',
      '.#dwdeeeeh#.',
      '..##d##d##..',
    ],{'#':ink,w:'894541',d:'653540',h:'db9659',e:'ffe8ad'});
  }
  for (let i=-4;i<=4;i+=2) {
    b.line(x+i,y-1,x+i+round(i/2+sin(t*2)),y-(healed?5:2)-Math.abs(i%3),i%4?'76b23e':'a3c644',2);
  }
}

function bowls(b,x,y,t) {
  for (const dx of [-5,5]) {
    const u=x+dx;
    b.r(u-4,y,9,4,ink);
    b.r(u-3,y+2,7,3,ink);
    b.r(u-3,y+1,7,2,'f7d996');
    b.r(u-2,y+3,5,1,'b97348');
    b.r(u-3,y,7,1,'f78736');
    for (let i=0;i<3;i++) {
      const rise=floor(t*9+i*3+dx+5)%10;
      b.r(u+round(1.3*sin(rise+dx)),y-2-rise,1,2,'fff3d6');
    }
  }
}

function gardenFence(b,x,y,finished) {
  if (!finished) {
    b.stamp(x-4,y-7,[
      '......g.g',
      '....##gg.',
      '..##yoog#',
      '..#ooff#.',
      '...#ff#..',
      '..fo##...',
      '..##.....',
    ],{'#':ink,g:'8cc951',o:'ff872c',f:'d15125',y:'ffd277'});
    return;
  }
  for (const dx of [-5,0,5]) post(b,x+dx,y,12);
  for (const dy of [-9,-5]) {
    b.r(x-8,y+dy,17,4,ink);
    b.r(x-7,y+dy+1,15,2,'bd683a');
    b.r(x-7,y+dy+1,15,1,'ffc473');
    b.p(x-5,y+dy+1,ink);
    b.p(x+5,y+dy+1,ink);
  }
}

export function paintVillageBackdrop(b,g,cam) {
  const t=g.t??0;
  const age=type=>g.villageFx?.type===type ? Math.max(0,t-g.villageFx.start) : Infinity;
  const known=id=>g.knownRecipes?.has(id);
  function visible(site,left,right) {
    return site && site.x-cam>=-right && site.x-cam<b.w+left &&
      site.y+b.offsetY>0 && site.y+b.offsetY<b.h+65;
  }
  const {carpenter}=g.recipeSites ?? {};
  const dyer=g.residents?.find(r=>r.role==='dyer')?.camp ?? g.recipeSites?.dyer;
  if (visible(dyer,25,25)) dyeShop(b,round(dyer.x-cam),dyer.y,t,known('R038'),age('dyer'));
  if (visible(carpenter,28,0)) gardenFence(b,round(carpenter.x-cam)-19,carpenter.y,known('R150'));
  for (const site of g.workshopSites??[]) {
    if (site.item==='farmer' && visible(site,0,70)) {
      const x=round(site.x-cam);
      farmShop(b,x+40,site.y);
      if (known('R129')) bowls(b,x+26,site.y-23,t);
    }
    if (site.item==='herbalist' && visible(site,22,0))
      hedgehog(b,round(site.x-cam)-13,site.y,known('R124'),t);
  }
}
