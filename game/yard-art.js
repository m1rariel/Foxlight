const ink='2b2037', wood='99503c', oak='e09050', gold='ffdb79', white='fff2cd',
  red='e34c59', green='77bd59', leaf='337855', ice='8cebf1';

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
  // Hang the bowl above the hedgehog.
  if (id==='R125') y-=22;
  const r=(u,v,w,h,c)=>b.r(x+u,y+v,w,h,c);
  const line=(u,v,a,d,c,n=1)=>b.line(x+u,y+v,x+a,y+d,c,n);
  const bob=Math.round(Math.sin(t*3+x));
  function plank(u,v,w,h) {
    r(u,v,w,h,ink);
    r(u+1,v+1,w-2,h-2,wood);
    r(u+1,v+1,w-2,1,oak);
  }
  if (hats[id]) resident(b,x,y,id,t);
  switch(id) {
    case 'R125':
      plank(-5,-6,10,6);
      r(-4,-6,8,2,done?ice:leaf);
      line(-1,-6,2,-11+bob,gold,2);
      break;
    case 'R126':
      plank(-2,-11,4,11);
      r(-4,-14,9,8,ink);
      r(-3,-13,7,6,done?leaf:gold);
      r(-2,-12,5,4,done?green:oak);
      r(-1,-12,1,3,white);
      break;
    case 'R127':
      for (const u of [-4,4,0]) {
        const h=u ? 8 : 15;
        line(u,-2,u*1.5,-h,ink,6);
        line(u,-2,u*1.5,-h,'8467df',4);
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
  }
  if (!done) {
    const v=(hats[id]?-28:-20)+bob;
    r(-2,v,5,1,gold);
    r(0,v-2,1,5,gold);
    r(0,v,1,1,white);
  }
}
