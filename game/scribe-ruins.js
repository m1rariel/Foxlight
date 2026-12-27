import { CELL } from './grid.js';
import { addStock, canAddStock } from './inventory.js';
import { hash } from './strata.js';
import { blocked } from './terrain.js';

// Leave the old cache free and stay within the Mimic's six-cell boundary.
// Anchor to generated ground so digging cannot relocate the puzzle.
function layout(g, cache, side, across = false) {
  const origin = Math.floor(cache.x / CELL) * CELL + CELL / 2;
  const cells = across ? [-2,-1,1,2] : [2,3,4,5];
  const points = cells.map(i => {
    const x = origin + side * i * CELL;
    return {x, y:g.map.ground(x)};
  });
  const obstacles = [...(g.gates ?? []), ...(g.miniSites ?? []), ...(g.workshopSites ?? [])];
  if (g.greenPortal) obstacles.push(g.greenPortal);
  let score = 0;
  for (const [i,p] of points.entries()) {
    score += Math.abs(p.y - (i ? points[i-1] : cache).y);
    if (obstacles.some(o => Math.abs(o.x-p.x)<=24 && Math.abs(o.y-p.y)<=24)) score += 1000;
  }
  return {points, score, side, across};
}

export function restoreScribe(g, save) {
  const cache = g.recipeSites?.cache;
  if (!cache) {
    g.scribe = null;
    return;
  }
  const left = layout(g,cache,-1), right = layout(g,cache,1);
  let best = left.score < right.score ? left : right;
  // When gates flank both sides, run the slabs past the original cache,
  // skipping its cell. Both interaction points remain two cells from it.
  if (best.score >= 1000) {
    const across = layout(g,cache,1,true);
    if (across.score < best.score) best = across;
  }
  const {points:[desk,...tiles],side,across} = best;
  const state = save?.scribe;
  const dismantled = state?.dismantled === true;
  g.scribe = {desk,tiles,side,across,dismantled,read:dismantled || state?.read === true,opened:state?.opened === true};
}

export function scribeDelta(g) {
  const s = g.scribe;
  if (!s || !(s.read || s.opened)) return {};
  return {scribe:{read:s.read,opened:s.opened,dismantled:s.dismantled}};
}

const noticed = g => g.scribe.read || g.h.species === 'raccoon';

export function scribePrompt(g) {
  const s = g.scribe, h = g.h;
  if (!s || g.expedition || g.noclip || g.respawn>0 || h.hp<=0 || h.grab) return null;
  const near = p => Math.abs(h.x-p.x)<=12 && Math.abs(h.y-p.y)<=12 && !blocked(g,p.x,p.y,6,12);
  if (!s.dismantled && near(s.desk))
    return {type:'scribe',...s.desk,entity:s.read?'dismantle':'read',
      label:s.read?'Разобрать старый стол':'Последняя запись переписчика',slot:3};
  if (!s.opened && noticed(g) && near(s.tiles[2]))
    return {type:'scribe',...s.tiles[2],entity:'tile',label:'Осмотреть третью плиту',slot:3};
  return null;
}

// Stable identity of the first scribe desk, independent of portal-driven layout.
const SCRIBE_DESK_ID = 1;
const SCRIBE_SALT = 0x53435249;
export const deskClasp = g => hash(g.mapSpec.seed,SCRIBE_SALT,SCRIBE_DESK_ID) % 4 === 0;

export function useScribe(g, entity) {
  const prompt = scribePrompt(g);
  if (!prompt || prompt.entity !== entity) return 'Недоступно';
  const s = g.scribe;
  if (entity === 'read') {
    s.read = true;
    return 'Песок забился даже под третью плиту';
  }
  const tile = entity === 'tile';
  const clasp = !tile && g.h.species === 'raccoon' && deskClasp(g);
  const items = tile ? {lens:1} : {plank:2,nail:1};
  if (clasp) items.silver = 1;
  // Reserve enough space for the entire reward before changing the desk or inventory.
  if (!canAddStock(g,items)) return 'В рюкзаке нет места';
  for (const [item,count] of Object.entries(items)) addStock(g,item,count);
  if (tile) s.opened = true;
  else s.dismantled = true;
  if (clasp) return 'А под ящиком — серебряная застёжка!';
  return tile ? 'Тайник · Линза ×1' : 'Доска ×2 · Гвозди ×1';
}

const colors = {
  '#':'392636', d:'63393a', w:'a45438', h:'df8950', e:'ffc273',
  p:'fff0b8', i:'544368', a:'6d4641', b:'af7050', c:'e3ac6f', f:'fff0a0',
  t:'4bc5bf', l:'c7ffff',
};
const table = [
  '.................##...',
  '................#lp#..',
  '...............#pt#...',
  '..............#pt#....',
  '....#######...#i#.....',
  '...#ppppppp###i#......',
  '..#peiipippp#ii##.....',
  '###ppppppiip#tit#.....',
  '#eehheeepppp#iii####..',
  '#whwwwwheeeeeeehheee##',
  '##dd#dwwwwhwwwwwwhwwh#',
  '..#hw########dddddd###',
  '..#wd#dwwd#ww####hw#..',
  '..#hd##ddhheehwd#hw#..',
  '.#hwd#.##dwwwwd##wd#..',
  '.#wd#....######.#wd#..',
  '.#hd#..........#hw#...',
  '.#wd#..........#wd#...',
  '#hwd#..........#wd#...',
  '####..........#hwd#...',
  '..............####....',
];
const slab = [
  '..aaaaaaaaaaa..',
  '.accfcccccbbca.',
  'accccbbcccccbaa',
  'abbbbaabbbbbbaa',
  '.aaaaaaaaaaaaa.',
];
const innerSlab = ['.aaaaaaa.','acfcbbcca','abbbabbaa','.aaaaaaa.'];
const glint = ['..l..','.ltl.','ltplt','.ltl.','..l..'];
const hollow = ['..aaaaaaa..','.a#######a.','a#########a','abaaaaaaaba'];

export function paintScribe(b,g,cam) {
  const s = g.scribe;
  if (!s) return;
  const stamp = (p,art,dx=0,dy=0) => {
    const x = Math.floor(p.x-cam-art[0].length/2)+dx, y = p.y-art.length+dy;
    if (x+art[0].length<=0 || x>=b.w || y+b.offsetY>=b.h || y+b.offsetY+art.length<=0) return;
    b.stamp(x,y,art,colors);
  };
  if (!s.dismantled) stamp(s.desk,table);
  for (const [i,p] of s.tiles.entries()) {
    if (i===2 && s.opened) {
      stamp(p,hollow);
      stamp(p,slab,6*s.side,-3);
    } else {
      // Narrow inner slabs leave room for the off-centre blueprint sprite.
      if (s.across && i<2) stamp(p,innerSlab,i===0?-2:3);
      else stamp(p,slab);
      if (i===2 && noticed(g)) stamp(p,glint,0,-7);
    }
  }
}
