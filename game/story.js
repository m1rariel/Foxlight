import { blocked } from './terrain.js';
import { restoreFinale, finaleDelta } from './finale.js';

export const keeperNote = Object.freeze([
  'Иди на восток к маяку.',
  'Для огня нужны урожай, камень, древесина и искра',
]);
export const elderClue = 'После затмения маяк погас. Ищи его на востоке.';

// Leave the home approaches and the last garden bed clear.
const clueX=251;
const clueRange=4;

function clueSite(g) {
  const y=g.map.ground(clueX);
  return blocked(g,clueX,y,4,12) ? null : {x:clueX,y};
}

function nearbyClue(g) {
  if (Math.abs(g.h.x-clueX)>clueRange) return null;
  const site=clueSite(g);
  return site && Math.abs(g.h.y-site.y)<=12 ? site : null;
}

export function restoreStory(g,save) {
  g.keeperNoteRead=save?.keeperNoteRead===true;
  restoreFinale(g,save);
}

export function storyDelta(g) {
  return {...(g.keeperNoteRead && {keeperNoteRead:true}),...finaleDelta(g)};
}

export function storyTargets(g,candidate) {
  const site=nearbyClue(g);
  if (!site) return;
  const label=g.keeperNoteRead?'Перечитать записку смотрителя':'Осмотреть линзу и записку';
  candidate('keeperNote',site.x,site.y,clueRange,{label},3);
}

export function readKeeperNote(g) {
  if (!nearbyClue(g)) return null;
  g.keeperNoteRead=true;
  return ['Записка смотрителя',...keeperNote,g.lit?'Маяк уже зажжён':'',
    g.lit && g.finale && !g.finale.completed?'Q · Три руны маяка':''].filter(Boolean).join('\n');
}

export function drawStoryClue(b,g,cam) {
  const x=Math.round(clueX-cam);
  if (x<-8 || x>=b.w+8) return;
  const site=clueSite(g);
  if (!site || site.y+b.offsetY<0 || site.y+b.offsetY>b.h+8) return;
  const {y}=site;
  // Paper and a dull lens lie separately beside the path.
  b.r(x-6,y-6,7,5,'46303a');
  b.r(x-5,y-6,5,4,'ded0a5');
  b.r(x-4,y-4,3,1,'9a7959');
  b.oval(x+3,y-3,4,3,'423944');
  b.oval(x+3,y-4,3,2,'768b8c');
  b.p(x+2,y-5,'b4b6a2');
}
