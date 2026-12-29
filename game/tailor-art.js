import { scarfColors } from './tailor.js';

export function paintTailor(b,g,cam) {
  const site=g.recipeSites?.tailor;
  if (!site) return;
  const x=Math.round(site.x-cam),y=Math.round(site.y);
  if (x < -16 || x >= b.w+16 || y+b.offsetY < 0 || y+b.offsetY > b.h+32) return;
  b.oval(x,y-1,7,1,'533349');
  b.stamp(x-6,y-21,[
    '....####.....','...#hhhh#....','..########...',
    '...#sss#.....','...#ses#.....','...##ss##....',
    '..#cccccc#...','..#ttttcc#...','..#cppppp#...',
    '..#cppcpp#...','..#cppccc#...','..#cccccc#...',
    '..#pppppp#...','..#pppppp#...','..########...',
    '...#dd#d#....','...#dd#d#....','...#dd#d#....',
    '...#dd#d#....','..#######....','..#######....',
  ],{'#':'392634',h:'8c5080',s:'dea175',e:'623b48',c:'764468',t:'e094ac',p:'a97057',d:'6b5360'});
  const sway=Math.round(Math.sin((g.t??0)*5));
  Object.values(scarfColors).forEach(({palette},i)=>{
    b.r(x+3+i*3,y-12,2,8+(i+sway+1)%3,palette[0]);
    b.p(x+3+i*3,y-11,palette[1]);
  });
}
