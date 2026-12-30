import { c } from './art.js';
import { scarfColors } from './tailor.js';

// Native world pixels. The head overlaps the collar so it can dip independently.
const ink='241b34', brass='f1a344', glint='fff2a1';
const common={'#':ink,w:'fff1cd',W:'ffffff',g:brass,G:glint,s:'78424a',b:'46324a',l:'bf7145',d:'402944'};
const tailor={
  colors:{...common,p:'78396c',P:'be5183',r:'f18da0',a:'f6ba70',o:'d46a48',c:'73d6c3',C:'2e8589'},
  head:[
    '....##.........##....',
    '...#wa#...###.#wa#...',
    '...#woa###rP##aow#...',
    '..#wa#rPPPPPPpp#a#...',
    '..#a#rPPPPPPpppp##...',
    '..##rPPPPppppppppp#..',
    '..#PPppppp#########..',
    '..#####gggGGgggaaa#..',
    '..#ooaaawwwwaaoooo#..',
    '..#oaawwwwwwwaaooo#..',
    '.#aaaa##wwwww##aaoo#.',
    '.#awwW#cwwwwwW#cwaa#.',
    '.#wwwW##wwwwwW##www#.',
    '#wwwwwwwwsswwwwwwwww#',
    '.#wrrwww#ww#wwwrrww#.',
    '##wwwwwww##wwwwwww##.',
    '..##wwwwwwwwwwwww#...',
    '....#aawwwwwwwaa#....',
    '.....##aaaaaaa##.....',
    '.......#######.......',
  ],
  body:[
    '.....###########.....',
    '....#p#cccccCC#p#....',
    '...#Pr###cc###rPP#...',
    '..#PPrgg#CC#GgrPPp#..',
    '.#PPppGg####ggppPpp#.',
    '.#PpppgsPrrPgspppPp#.',
    '#PppppGgPrPpGgpppppp#',
    '#Ppp#pgsPPppggpp#ppp#',
    '#ppp#pGgPpgpGgpp#ppp#',
    '.###ppggPpppgsppp###.',
    '...#pggpppgpGgppp#...',
    '...#pGspppppggppp#...',
    '..#Ppppppp#ppppppp#..',
    '..#PppPppp#ppPpppp#..',
    '.#PpppPppp#pppPpppp#.',
    '.#rggrgggg#ggggrggg#.',
    '..#################..',
    '....#bbb#...#bbb#....',
    '....#sll#...#sll#....',
    '...#ssls#...#slss#...',
    '..#sssss#...#sssss#..',
    '..#######...#######..',
  ],
};
const architect={
  colors:{...common,a:'a35a38',A:'d98341',o:'ec9944',O:'ffcd63',r:'be532b',c:'479dbc',C:'295786',n:'183957',f:'ffda91'},
  head:[
    '........#####........',
    '......##OGGoo##......',
    '....##OOOo#oOoo##....',
    '...#OOOoOo#oOooor#...',
    '...#OOooOo#oOooor#...',
    '.###oooooo#ooorrr###.',
    '#Aa#rrrrrrrrrrr##aAa#',
    '#As#OGOOOOOOOOOO#sAa#',
    '.#a###############a#.',
    '..#aAAAaaAAAaaAAAa#..',
    '..#aA##AAaaaAA##Aa#..',
    '..#aAWW#AAAAAW#AAa#..',
    '.#aaAW##A###AW##Aaa#.',
    '.#aaAffw#bb#wwffAaa#.',
    '.#aAffww####wwwffAa#.',
    '.#aAffwwwwwwwwwffAa#.',
    '..#aAffssWWssfffAa#..',
    '...#aaaffWWffaaaa#...',
    '....##saaaaaaas##....',
    '......#########......',
  ],
  body:[
    '....#############....',
    '...#AAA#OoooO#AAA#...',
    '..#ffACc#rrr#cCAff#..',
    '.#ffAACcC###CcCAAff#.',
    '.#fAAACgCcccCgCAAAf#.',
    '#fAAA#CCCcccCCC#AAAf#',
    '#AAAa#CcCnnnCcC#aAAA#',
    '#aaa#CCcCwcwCcCC#aaa#',
    '#sss#CCcCcccCcCC#sss#',
    '.###nCCCnnnnCCCnn###.',
    '...#sssssgggsssss#...',
    '...#lllssgGgsslgl#...',
    '...#sssssgggsslsl#...',
    '...#CccCCnnnCClsl#...',
    '...#CCCnnnnnnC###....',
    '...#CCnnn###nnnCC#...',
    '...#nnnnn#.#nnnnn#...',
    '...#llsss#.#sssll#...',
    '...#sssgs#.#sgsss#...',
    '..#llssss#.#ssssll#..',
    '..#ssssss#.#ssssss#..',
    '..########.########..',
  ],
};
const merchant={
  colors:{...common,a:'948092',A:'cbb9aa',t:'16495b',T:'207878',c:'53c5a1',r:'b23941',R:'f86845',p:'673d65'},
  head:[
    '........#####........',
    '......##ccTTT###.....',
    '....##ccTTTTTttt#....',
    '...#cTTTTTTttTTTt#...',
    '.###TTTTttTTTccTt###.',
    '#Aa##ttTTTTccTTt##aA#',
    '#Ab#TTTTcccTTTttt#bA#',
    '.#a#ggggggg#ggggg#a#.',
    '..#taaaAAA#g#Aaaat#..',
    '..#aaAAAA#GRg#AAaa#..',
    '..#AwwAAaa#g#aaAwA#..',
    '.#aa##wwAAA#Aww##aa#.',
    '.#bbbbbbaaaaabbbbbb#.',
    '#aabbW#bbAaAbbW#bbaa#',
    '.#abW##bwwwwwb##Wba#.',
    '##Aabbww#####wwbbaA##',
    '..#AAwww#bbb#wwwAA#..',
    '...##Awww###wwwA##...',
    '.....#AAwwwwwAA#.....',
    '......#########......',
  ],
  body:[
    '....#############....',
    '...#RRRRRRRrrrrrr#...',
    '..#rRRrrrrrRRRrrrp#..',
    '.#tt#rrrrrrrRRrr#Tt#.',
    '.#tTl#######rrr#cTt#.',
    '#tTTslTTcTTT#rR#TTtt#',
    '#tTT#slTTccT#rr#TTtt#',
    '#ttt#TslTTTT#rg#tttt#',
    '.#tg#TTslTTT###T#gt#.',
    '.####TTTslTTgTTt####.',
    '...#ttTTTslTgTTtt#...',
    '..#ttttTTTsgggTttt#..',
    '..#tTttTTTggGgTTtt#..',
    '.#tTTttTTgTgggTTttt#.',
    '.#tttttTgTttgTTtttt#.',
    '#ggggggggggggggggggg#',
    '.#tttttttt#tttttttt#.',
    '..#######...#######..',
    '....#sls#...#sls#....',
    '...#llss#...#ssll#...',
    '..#sssss#...#sssss#..',
    '..#######...#######..',
  ],
};

const swatches=Object.values(scarfColors).map(s=>s.palette);
function sew(b,x,y,beat) {
  // Three samples on a wooden bar, with independently moving fringe.
  b.r(x+5,y-14,13,3,ink);
  b.r(x+6,y-13,11,1,brass);
  swatches.forEach(([base,light,dark],i)=>{
    const u=x+7+i*3, len=8+Math.round(Math.sin(beat+i));
    b.r(u-1,y-12,4,len+1,ink);
    b.r(u,y-12,2,len,dark);
    b.r(u,y-12,1,len,base);
    b.r(u,y-12,2,2,light);
    b.r(u,y-6,2,1,glint);
  });
  b.oval(x+7,y-14,3,2,ink);
  b.r(x+6,y-15,3,3,'ffdc99');
  const u=x-10,v=y-13+Math.round(Math.sin(beat)*2);
  // Open silver scissors with brass handles.
  for(const side of [-1,1]) {
    const tip=u-2+side*(3+Math.round(Math.cos(beat*2)));
    b.line(u,v-1,tip,v-10,ink,3);
    b.line(u,v-1,tip,v-10,'c8ecfa');
    b.oval(u+side*2,v+1,2,2,ink);
    b.oval(u+side*2,v+1,1,1,brass);
    b.p(u+side*2,v+1,ink);
  }
  b.p(u,v-2,glint);
  b.r(u+2,v+1,3,3,'f3ae69');
}

function draft(b,x,y,beat) {
  // Unrolled plan with a roof, sill and doorway.
  const u=x-10,v=y-16+Math.round(Math.sin(beat));
  b.r(u,v,19,11,ink);
  b.r(u+1,v+1,17,9,'28639b');
  b.r(u+2,v+2,15,7,'388dc2');
  for(const i of [0,16]) {
    b.r(u+i-1,v-1,5,13,ink);
    b.r(u+i,v,3,11,'c38953');
    b.r(u+i,v,2,10,'ffedb9');
  }
  const chalk='c8fbff';
  b.line(u+5,v+5,u+9,v+2,chalk);
  b.line(u+9,v+2,u+13,v+5,chalk);
  b.r(u+6,v+5,1,4,chalk);
  b.r(u+12,v+5,1,4,chalk);
  b.r(u+5,v+8,9,1,chalk);
  b.r(u+9,v+6,2,2,chalk);
  b.oval(u+1,v+7,2,2,ink);
  b.r(u,v+6,3,2,'e29a50');
  const pen=x+8+Math.round(Math.sin(beat)*3);
  b.line(pen,v+4,pen+6,v-4,ink,3);
  b.line(pen,v+4,pen+6,v-4,brass);
  b.p(pen,v+4,glint);
  b.oval(pen+3,v+1,2,2,ink);
  b.r(pen+2,v,3,2,'e29a50');
}

function pack(b,x,y) {
  b.r(x-16,y-24,12,19,ink);
  b.r(x-15,y-23,9,17,'84413b');
  b.r(x-15,y-20,7,9,'b56639');
  b.r(x-17,y-15,7,8,ink);
  b.r(x-16,y-14,5,6,'ad5635');
  b.r(x-16,y-13,5,1,brass);
  b.r(x-14,y-12,2,2,glint);
  b.oval(x-12,y-25,5,4,ink);
  b.oval(x-12,y-25,4,3,'c88749');
  b.oval(x-12,y-25,2,2,'743044');
  b.r(x-13,y-26,3,1,'ffce72');
  b.p(x-11,y-25,'ffce72');
}

function lantern(b,x,y,beat) {
  const u=x+13+Math.round(Math.sin(beat)*2),v=y-11;
  b.line(x+8,v-5,u,v-6,ink,3);
  b.line(x+8,v-5,u,v-6,brass);
  b.oval(x+8,v-4,2,2,ink);
  b.r(x+7,v-5,3,2,'ddac79');
  b.oval(u,v-3,2,3,ink);
  b.oval(u,v-3,1,2,'bd7042');
  b.r(u-4,v-1,9,9,ink);
  b.r(u-3,v-2,7,10,ink);
  b.r(u-2,v,5,6,'fb923c');
  b.r(u-1,v+1,3,4,glint);
  b.p(u,v+2,'ffffff');
  b.r(u-2,v-1,5,1,brass);
  b.r(u-2,v+6,5,1,brass);
  b.glow(u,v+3,8,c('ff9c32'),.24+.06*Math.sin(beat*3));
}

const artists={tailor,architect,merchant};
export function drawArtisan(b,role,x,y,t) {
  const {head,body,colors}=artists[role];
  const beat=t*3+(role==='tailor'?0:role==='merchant'?1:2);
  const dip=Math.sin(beat)>.72?1:0;
  b.oval(x,y-1,11,1,'513647');
  if(role==='merchant')pack(b,x,y);
  b.stamp(x-10,y-22,body,colors);
  b.stamp(x-10,y-41+dip,head,colors);
  if(role==='tailor')sew(b,x,y,beat);
  if(role==='architect')draft(b,x,y,beat);
  if(role==='merchant')lantern(b,x,y,beat);
}
