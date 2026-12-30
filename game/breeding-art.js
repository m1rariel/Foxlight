// The same blossoms identify a ripe plant and its harvest in the backpack.
const crowns = {
  dawnBloom:[
    '.....####.....',
    '..###RKKk###..',
    '.#RKKRKKKKKk#.',
    '.#KKKkRRkKKk#.',
    '..#kKkyykKk#..',
    '.#KKKyooyKKk#.',
    '.#KkkkKKkkKk#.',
    '..###kKKk###..',
    '.....####.....',
  ],
  moonBell:[
    '......####....',
    '...###GGgj#...',
    '..#gggj##j#...',
    '..#bBbj#.#j#..',
    '.#BiBBb#.#j#..',
    '.#iBBbb#.#j#..',
    '#iBBiBBb##j#..',
    '.##y#y##.#g#..',
    '...#.#..#g#...',
  ],
  sunBloom:[
    '......##......',
    '...###yy###...',
    '..#yyoyooyy#..',
    '.#yoodddwoyy#.',
    '.#yowfwwddoo#.',
    '.#yodwwdwdoy#.',
    '..#yodddwoy#..',
    '..#oyyoyyyo#..',
    '...###oo###...',
  ],
  starBloom:[
    '......##......',
    '.....#uu#.....',
    '.####uVVv####.',
    '.#uVVVuuVVVv#.',
    '..#vVuBBuVv#..',
    '...#Vuiiuv#...',
    '...#uVvvVv#...',
    '..#uVv##vVv#..',
    '..###....###..',
  ],
};
const foliage = [
  '.####.#gj####.',
  '.#GGg#gGgGGg#.',
  '..#gggjgggj#..',
  '...###gj###...',
  '......##......',
];
const embroidery = {
  dawnBloom:['.KRK.','KyyyK','.kKk.'],
  moonBell:['..i..','.iBB.','iBbBb'],
  sunBloom:['.yyy.','yowoY','.ooo.'],
  starBloom:['V.u.V','.uBu.','V.v.V'],
};
export const flowerIcons={};
for(const [id,crown] of Object.entries(crowns)) {
  flowerIcons[id]=[...crown,...foliage];
  const motif=embroidery[id].map(row=>'..#ew'+row.replaceAll('.','w')+'we#.');
  flowerIcons[id+'Seeds']=[
    '..............',
    '....######....',
    '...#eyhheh#...',
    '....#wddw#....',
    '....#yyyy#....',
    '...#heeeeh#...',
    '..#hewwwwweh#.',
    ...motif,
    '..#hewwwwwwe#.',
    '...#hwwwwwh#..',
    '....#ddddd#...',
    '.....#####....',
  ];
}

const buds={dawnBloom:'fa7884',moonBell:'8fefff',sunBloom:'ffcf46',starBloom:'dc9aff'};
const petals={
  '#':'271d38', j:'326556', g:'5ea555', G:'bade69', b:'4197ad', B:'7ee7d9', i:'dcfff1',
  v:'8051a8', V:'c48aec', u:'f5dbff', k:'a53c55', K:'f36767', R:'ff9d89',
  y:'ffe780', o:'f6b754', f:'e67842', d:'714535', w:'a66a43',
};
export function flower(b,x,y,id,progress,sway) {
  const stem=x+sway, top=y-5-Math.floor(9*progress);
  b.line(x,y-2,stem,top,petals.j,2);
  const pairs=progress<.45?1:2;
  for(let i=0;i<pairs;i++) {
    const v=y-4-i*4;
    for(const side of [-1,1]){
      const u=x+side*(4-i);
      b.line(x,v,u,v-2,petals.j,3);
      b.line(x,v-1,u,v-3,side<0?petals.g:petals.G,2);
    }
  }
  if(progress>=1)b.stamp(stem-7,top-8,crowns[id],petals);
  else if(progress>=.45){
    b.oval(stem,top-2,2,3,petals['#']);
    b.oval(stem,top-2,1,2,buds[id]);
    b.p(stem,top-3,petals.i);
  }
}
