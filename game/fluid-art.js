import { surface } from './art.js';
import { tankCapacity } from './plumbing.js';

const palettes = {
  lava:   ['792d42','a0323b','c84030','ee652e','ff943b','ffca59','fff4aa'],
  honey:  ['84402b','a45927','bf7027','dc8e2d','f9ad39','ffda72','fff1b0'],
  poison: ['28413f','385b42','50783e','709937','99be4a','cdea70','f4ffbd'],
  dew:    ['354074','4d589c','647ab9','809fd4','8acdeb','bfe9ef','f7fff0'],
  water:  ['204260','225577','296b90','328bac','59b6cd','89dfdd','cef8e9'],
};
const kinds = new Set(['lava','honey','poison','dew']);
const plumbing = new Set(['tank','pipe','pump']);
const tiles = new Map();
const metal = {
  '#':'282438', d:'344055', s:'52637a', m:'8398a6', L:'d0e1da',
  a:'915335', g:'d5ac67', G:'ffdf89', t:'183342', b:'285263', c:'418196',
};

function body(b, type, [deep,shade,base,mid,light,crest]) {
  b.r(0,0,16,16,base);
  if (type === 'lava') {
    // The fissures continue through the opposite edge of the adjacent tile.
    for (const [x,y,u,v] of [[0,5,5,6],[5,6,9,12],[9,12,15,5],[9,12,7,15],[7,0,5,6]]) {
      b.line(x,y,u,v,mid,3);
      b.line(x,y,u,v,light);
    }
    b.line(1,5,4,6,crest);
    b.line(11,10,13,8,crest);
    b.r(1,9,4,3,shade);
    b.r(2,10,4,2,deep);
    b.r(9,2,5,2,shade);
    b.r(10,3,3,2,deep);
  } else if (type === 'honey') {
    b.r(0,4,16,2,mid);
    b.r(3,5,10,2,mid);
    b.r(1,4,7,1,light);
    b.r(2,4,3,1,crest);
    b.r(0,11,16,2,shade);
    b.r(4,10,7,2,shade);
    b.r(5,11,5,1,deep);
    b.r(8,9,5,1,mid);
    b.r(11,9,3,1,light);
    b.p(3,8,light);
    b.p(12,13,mid);
  } else if (type === 'poison') {
    for (const [x,y] of [[3,5],[11,11]]) {
      b.oval(x,y,2,2,shade);
      b.r(x-1,y+1,3,1,deep);
      b.r(x-1,y-1,3,2,mid);
      b.r(x-1,y-1,2,1,light);
      b.p(x-1,y-1,crest);
    }
    b.r(8,5,4,1,shade);
    b.r(2,12,2,1,mid);
    b.p(13,3,light);
    b.p(6,10,light);
  } else if (type === 'dew') {
    b.line(0,10,6,4,mid);
    b.line(2,10,6,6,mid);
    b.line(9,14,15,8,shade);
    for (const [x,y] of [[4,6],[11,11]]) {
      b.star(x,y,2,light);
      b.p(x,y,crest);
    }
    b.r(9,4,3,1,mid);
    b.r(2,13,3,1,shade);
  } else {
    b.r(0,6,9,1,mid);
    b.r(2,6,4,1,light);
    b.r(6,9,9,1,shade);
    b.r(9,12,5,1,mid);
  }
}

// Four small, reversible steps keep the lip level, including at cell boundaries.
function tile(type, exposed, time) {
  const phase = exposed ? Math.floor((Number.isFinite(time) ? time : 0) * 3) & 3 : -1;
  const key = type + phase;
  if (!tiles.has(key)) {
    const palette = palettes[type];
    const image = surface(16,16,b => {
      body(b,type,palette);
      if (!exposed) return;
      const [,,,,light,crest,glint] = palette;
      const a = [1,2,3,2][phase], z = [10,9,10,11][phase];
      b.r(0,0,16,2,light);
      b.r(0,0,16,1,crest);
      b.r(a,0,4,1,glint);
      b.r(a+1,1,4,1,crest);
      b.r(z,0,2,1,glint);
      b.r(z-1,1,4,1,crest);
      if (type === 'lava' || type === 'poison') b.p(z,1,glint);
    });
    image.freezeLayer();
    tiles.set(key,image);
  }
  return tiles.get(key);
}

export function drawFluid(b,x,y,type,exposed,t=0) {
  if (kinds.has(type)) b.blit(tile(type,exposed,t),x,y);
}

// Cylinder with a rolled brass collar. The end of each arm is flush with its cell.
function pipeArm(b,x,y,dx,dy) {
  const u = dx < 0 ? 0 : 8, v = dy < 0 ? 0 : 8;
  const tube = '#Lmsd#', ring = '#Ggga#';
  for (let i = 0; i < tube.length; i++) {
    if (dx) {
      b.r(x+u,y+5+i,8,1,metal[tube[i]]);
      b.r(x+(dx < 0 ? 1 : 13),y+5+i,2,1,metal[ring[i]]);
    } else {
      b.r(x+5+i,y+v,1,8,metal[tube[i]]);
      b.r(x+5+i,y+(dy < 0 ? 1 : 13),1,2,metal[ring[i]]);
    }
  }
}

const joint = [
  '..####..',
  '.#LLmm#.',
  '#Lmsssd#',
  '#msGGad#',
  '#msggad#',
  '#ssaaad#',
  '.#sddd#.',
  '..####..',
];
const pump = [
  '.....######.....',
  '....#Ggggga#....',
  '...##########...',
  '..#m#dd#ttttm#..',
  '..#s#dd#tttts#..',
  '..#s########d#..',
  '..#sttttttttd#..',
  '..#sttttttttd#..',
  '..#sttttttttd#..',
  '..#sttttttttd#..',
  '..#sttttttttd#..',
  '..#s########d#..',
  '..#mGggggggGs#..',
  '..#ddaaaaaadd#..',
  '.#Lmmmsssssssd#.',
  '.##############.',
];
function hardware(rows) {
  if (!tiles.has(rows)) {
    const image = surface(rows[0].length, rows.length, b => b.stamp(0,0,rows,metal));
    image.freezeLayer();
    tiles.set(rows,image);
  }
  return tiles.get(rows);
}

function drawPump(b,x,y,entry) {
  pipeArm(b,x,y,-1,0);
  pipeArm(b,x,y,1,0);
  b.blit(hardware(pump),x,y);
  const enabled = entry.enabled === true;
  b.r(x+5,y+3,2,2,enabled ? '9edb8a' : 'af6466');
  b.p(x+5,y+3,enabled ? 'd6ffaf' : 'ed9381');
  // Only real progress through a one-unit transfer drives the piston.
  const phase = enabled && entry.elapsed > 0 && entry.elapsed < 1 ? entry.elapsed : 0;
  const stroke = Math.round(1.5 - 1.5 * Math.cos(phase * Math.PI * 2));
  b.r(x+8,y+3,stroke+1,2,metal.s);
  b.r(x+8+stroke,y+3,1,2,metal.L);
  const dir = entry.reverse ? -1 : 1;
  b.r(x+5,y+8,7,1,metal.g);
  for (const dy of [-1,1]) {
    b.p(x+8+dir,y+2*dy+8,metal.g);
    b.p(x+8+2*dir,y+dy+8,metal.G);
    b.p(x+8+dir,y+dy+8,metal.g);
  }
  b.p(x+8+dir*3,y+8,metal.G);
}

function drawTank(b,x,y,entry,t) {
  b.r(x+1,y,14,16,metal['#']);
  b.r(x+2,y+2,12,12,metal.t);
  b.r(x+3,y+3,9,10,metal.b);
  b.r(x+4,y+3,2,9,metal.c);
  const amount = Number.isFinite(entry.amount) ? Math.max(0,Math.min(tankCapacity,Math.floor(entry.amount))) : 0;
  const height = Math.floor(12 * amount / tankCapacity);
  if (height && Object.hasOwn(palettes,entry.liquid)) {
    const fill = tile(entry.liquid,true,t);
    for (let py=0; py<height; py++) for (let px=2; px<14; px++)
      b.p(x+px,y+14-height+py,fill.data[py*16+px]);
  }
  for (const dy of [0,14]) {
    b.r(x+1,y+dy,14,2,metal['#']);
    b.r(x+2,y+dy,12,1,metal.g);
    b.r(x+3,y+dy,4,1,metal.G);
    b.r(x+10,y+dy,4,1,metal.a);
    b.r(x+3,y+dy+1,10,1,metal.d);
  }
  for (const dx of [0,14]) {
    b.r(x+dx,y+2,2,12,metal['#']);
    b.r(x+dx+(dx ? 0 : 1),y+2,1,12,dx ? metal.s : metal.m);
    for (const dy of [2,12]) {
      b.r(x+dx,y+dy,2,2,metal.a);
      b.p(x+dx,y+dy,metal.G);
    }
  }
  b.r(x+3,y+3,1,3,'ade1dc');
  b.p(x+4,y+3,'eaffea');
  b.p(x+3,y+7,'8ebcc3');
  for (const dy of [4,7,10]) b.r(x+12,y+dy,2,1,metal.L);
}

// Four connections give at most sixteen immutable tiles.
const ports=[[0,-1,1],[1,0,2],[0,1,4],[-1,0,8]];
const pipeTiles=[];
function pipeTile(mask) {
  if (!pipeTiles[mask]) {
    const image=surface(16,16,b=>{
      for (const [dx,dy,bit] of ports) if (mask & bit) pipeArm(b,0,0,dx,dy);
      b.stamp(4,4,joint,metal);
    });
    image.freezeLayer();
    pipeTiles[mask]=image;
  }
  return pipeTiles[mask];
}

export function drawPlumbing(b,g,cam) {
  // Visible pipes can connect to a neighbour just outside the viewport.
  let occupied, visible;
  for (const entry of g.decor ?? []) {
    if (!entry || !Number.isFinite(entry.x) || !Number.isFinite(entry.y)) continue;
    const x=entry.x-cam, y=entry.y+b.offsetY;
    if (x+32<=0 || x>=b.w+16 || y+32<=0 || y>=b.h+16 || !plumbing.has(entry.item)) continue;
    (occupied ??= new Map()).set(`${entry.x},${entry.y}`,entry.item);
    if (x+16>0 && x<b.w && y+16>0 && y<b.h) (visible ??= []).push(entry);
  }
  if (!visible) return;
  for (const entry of visible) {
    const x = entry.x-cam, y = entry.y;
    if (entry.item === 'tank') drawTank(b,x,y,entry,g.clock ?? 0);
    else if (entry.item === 'pump') drawPump(b,x,y,entry);
    else {
      let mask=0;
      for (const [dx,dy,bit] of ports) {
        const neighbor = occupied.get(`${entry.x+dx*16},${entry.y+dy*16}`);
        if (neighbor && !(dy && neighbor === 'pump')) mask|=bit;
      }
      b.blit(pipeTile(mask),x,y);
    }
  }
}
