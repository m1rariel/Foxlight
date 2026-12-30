const ink='2b2037', wood='99503c', oak='e09050', gold='ffdb79', white='fff2cd',
  red='e34c59', green='77bd59', leaf='337855', ice='8cebf1', stone='666281';

const coat = [
  '...########...',
  '..#ffppppff#..',
  '.#ff#pppp#ff#.',
  '.#ff#pggp#ff#.',
  '..###pppp###..',
  '...#pppppp#...',
  '...########...',
  '...#ff##ff#...',
  '..##########..',
];
const face = [
  '.###......###.',
  '.#ff######ff#.',
  '..#ffhhhhff#..',
  '.#fffhhhhfff#.',
  '.#ff#hhhh#ff#.',
  '.#ff#hwwh#ff#.',
  '..#www##www#..',
  '...#wwwwww#...',
  '....######....',
];
const hats = {
  R130:['..####.####...','.#www###www#..','#wwwwwwwwwww#.','#wwwhwwwhwww#.','.##wwwwwww##..','..#wwwwwww#...','..#########...'],
  R131:['.....####.....','...##rrww##...','..#wrrrrrrr#..','.#rrrwwrrwwr#.','#rrrwwrrrrrrr#','#hhhhhhhhhhhh#','.############.'],
  R133:['......##......','...###lg##....','..#ggglggg#...','..#lllllll#...','##gggggggggg##','#hhhhhhhhhhhh#','.############.'],
};
function resident(b,x,y,id,t) {
  const colors={'#':ink,w:white,g:green,l:leaf,r:red,h:gold,
    f:id==='R131'?'a07065':id==='R130'?'cf8249':'c8aa86',
    p:id==='R131'?'6d599a':id==='R130'?'f8d69a':leaf};
  const dip=Math.sin(t*3+x)>.65?1:0;
  b.oval(x,y-1,8,1,'513647');
  b.stamp(x-7,y-9,coat,colors);
  b.stamp(x-7,y-17+dip,face,colors);
  b.stamp(x-7,y-22+dip,hats[id],colors);
}

export function paintYardSite(b,x,y,id,done,t) {
  // Hang the bowl and chair plan above the hedgehog and carpenter's mallet.
  if (id==='R125' || id==='R142') y-=22;
  const r=(u,v,w,h,c)=>b.r(x+u,y+v,w,h,c);
  const line=(u,v,a,d,c,n=1)=>b.line(x+u,y+v,x+a,y+d,c,n);
  const bob=Math.round(Math.sin(t*3+x));
  function plank(u,v,w,h) {
    r(u,v,w,h,ink);
    r(u+1,v+1,w-2,h-2,wood);
    r(u+1,v+1,w-2,1,oak);
  }
  if (hats[id]) paintResident(b,x,y,22,(frame,u,v)=>resident(frame,u,v,id,t));
  switch(id) {
    case 'R125':
      plank(-5,-6,10,6);
      r(-4,-6,8,2,done?ice:leaf);
      line(-1,-6,2,-11+bob,gold,2);
      break;
    case 'R126': case 'R142':
      plank(-2,-11,4,11);
      r(-4,-14,9,8,ink);
      r(-3,-13,7,6,done?leaf:gold);
      r(-2,-12,5,4,done?green:oak);
      r(-1,-12,1,3,white);
      break;
    case 'R127': case 'R148':
      for (const u of [-4,4,0]) {
        const h=u ? 8 : 15;
        line(u,-2,u*1.5,-h,ink,6);
        line(u,-2,u*1.5,-h,id==='R127'?'8467df':'388abb',4);
        line(u-1,-4,u*1.5-1,-h,ice);
      }
      r(-1,-14+bob,3,2,done?gold:white);
      break;
    case 'R130':
      r(-13,-7,8,7,ink);
      r(-12,-6,6,5,wood);
      r(-11,-5,4,4,done?gold:red);
      r(-10,-6,2,1,green);
      break;
    case 'R131':
      plank(5,-7,11,7);
      for (let u=7;u<15;u+=3) r(u,-5,1,4,oak);
      r(9,-10,3,4,white);
      r(7,-11,7,3,done?gold:red);
      break;
    case 'R132':
      plank(-7,-8,15,8);
      r(-5,-10,11,3,gold);
      r(-2,-10,5,2,red);
      if (done) for (const u of [-4,0,4]) r(u,-12,2,2,red);
      break;
    case 'R133':
      line(-4,-4,-10,-12+bob,leaf,2);
      r(-12,-13+bob,5,3,done?gold:green);
      r(-8,-10+bob,4,2,green);
      break;
    case 'R158':
      plank(-7,-6,15,6);
      for (const u of [-4,0,4]) {
        const h=done?12+u/2:8;
        r(u,-h,1,h-5,leaf);
        r(u-1,-h,4,3,u?red:white);
        r(u,-h+1,2,1,gold);
      }
      break;
    case 'R155':
      plank(-5,-5,4,5);
      plank(2,-5,4,done?5:3);
      plank(-6,-8,13,5);
      break;
    case 'R143':
      for (let u=-15;u<15;u+=5) plank(u,-28,6,28);
      line(-17,-27,-3,-37,ink,5);
      line(-17,-27,-3,-37,oak,2);
      line(-3,-37,11,-29,wood,4);
      for (let u=-9;u<=9;u++) {
        const v=-23+(done?0:Math.round(u/5));
        r(u,v,1,16,ink);
        if (Math.abs(u)<9) r(u,v+1,1,14,gold);
        if (Math.abs(u)<7) {
          r(u,v+3,1,10,stone);
          r(u,v+7+Math.abs(u%4),1,6-Math.abs(u%4),green);
        }
      }
      r(-4,-19,3,3,white);
      break;
    case 'R151':
      for (const u of [-12,9]) plank(u,-19,5,19);
      for (const u of [-21,12]) plank(u,-12,10,5);
      if (!done) {
        plank(-8,-14,18,5);
        plank(-8,-7,18,5);
        line(-7,-4,8,-12,oak,2);
        r(5,-12,6,2,gold);
      } else plank(-8,-14,4,12);
      break;
    case 'R156':
      plank(-11,-32,5,32);
      plank(-11,-33,16,4);
      r(1,-30,2,5,ink);
      r(-3,-25,10,11,ink);
      r(-1,-23,6,7,done?gold:stone);
      r(1,-24,2,9,wood);
      plank(-6,-8,17,8);
      plank(-6,done?-13:-10,17,done?6:5);
      r(1,-7,3,4,gold);
      break;
    case 'R159':
      for (let row=0;row<3;row++) {
        const u=row*3-12;
        r(u,-7*(row+1),24-row*6,7,ink);
        r(u+1,-7*(row+1)+1,22-row*6,5,stone);
        r(u,-7*(row+1),24-row*6,2,ice);
      }
      r(-1,-33,3,13,ink);
      line(-10,-26,10,-26,gold,2);
      b.stamp(x-7,y-37,['.........rr...','gg......gggg..','.gg....gggggww','..ggggggggg...','...ggggggg....','....ggggg.....','......gg......'],{g:gold,r:red,w:white},!done);
      break;
  }
  if (!done) {
    const v=(id==='R159'||id==='R143'||id==='R156'?-42:hats[id]?-28:id==='R151'?-23:-20)+bob;
    r(-2,v,5,1,gold);
    r(0,v-2,1,5,gold);
    r(0,v,1,1,white);
  }
}
import { paintResident } from './resident-art.js';
