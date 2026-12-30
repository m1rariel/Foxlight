import { random } from './art.js';

// Immutable, one byte per cell. Reuse only the last layout when reloading a
// save. Coordinates here are in cells, including negative world columns.
let last;
export function excavations(seed, west, width, bottom, irregular = false) {
  if (last?.seed === seed && last.irregular === irregular && last.width === width && last.west === west && last.bottom === bottom)
    return last.layout;
  const rng = random(seed ^ 0x7d621c39);
  const roll = n => Math.floor(rng(0,n));
  const cells = new Uint8Array(width * bottom);
  const index = (x,y) => y*width + x-west;
  const chambers = [], edges = [];
  const cols = Math.floor(width / 74), rows = Math.floor((bottom-30) / 51);
  if (irregular) {
    // Scatter rooms across the whole field. Keep a minimum separation,
    // but no rows, columns or fixed directions for the links.
    const count = Math.ceil(width*(bottom-52)/2700);
    // Index each accepted room in the nine buckets from which it can be
    // reached. Appending in creation order preserves both early rejection
    // and every random draw for the same seed.
    const reach = 155, stride = Math.ceil(width/reach)+2;
    const candidates = Array.from({length:stride*(Math.ceil(bottom/reach)+2)},()=>[]);

    for (let attempt=0; chambers.length<count && attempt<count*12; attempt++) {
      // Keep one reachable chamber below the starting valley.
      const x = attempt ? west+14+roll(width-28) : 32+roll(36);
      const y = 40+roll(attempt ? bottom-52 : 30);
      const bucket = (1+Math.floor(y/reach))*stride+1+Math.floor((x-west)/reach);
      const nearby = [];
      let crowded = false;
      for (const a of candidates[bucket]) {
        const dx = x-chambers[a].x, dy = y-chambers[a].y;
        const d = dx*dx+dy*dy;
        if (d<34*34) { crowded = true; break; }
        if (d<reach*reach) nearby.push({a,b:chambers.length,cost:d*rng(.74,1.26)});
      }
      if (crowded) continue;
      edges.push(...nearby);
      for (let row=bucket-stride;row<=bucket+stride;row+=stride)
        for(let i=row-1;i<=row+1;i++) candidates[i].push(chambers.length);
      chambers.push({x,y,degree:0,parent:chambers.length});
    }
    edges.sort((a,b)=>a.cost-b.cost);
  } else {
    const dx = width/cols, dy = (bottom-30)/rows;
    for (let row=0; row<rows; row++) for (let col=0; col<cols; col++) {
      const id = chambers.length;
      const x = west + Math.floor((col + rng(.19,.81))*dx);
      const y = 30 + Math.floor((row + rng(.18,.79))*dy);
      chambers.push({ x, y, degree:0, parent:id });
      if (col) edges.push({a:id-1,b:id});
      if (row) edges.push({a:id-cols,b:id});
    }
    for (let i=edges.length-1;i>0;i--) {
      const j = roll(i+1);
      [edges[i],edges[j]] = [edges[j],edges[i]];
    }
  }
  function root(i) {
    while (chambers[i].parent !== i) {
      chambers[i].parent = chambers[chambers[i].parent].parent;
      i = chambers[i].parent;
    }
    return i;
  }
  function connect(edge) {
    chambers[edge.a].degree++;
    chambers[edge.b].degree++;
    edge.open = true;
  }
  // Random spanning tree first. Give most leaves a second exit, keeping a
  // limited number of blind branches without requiring a loop in every room.
  function join(edge) {
    const a = root(edge.a), b = root(edge.b);
    if (a === b) return false;
    chambers[a].parent = b;
    connect(edge);
    return true;
  }
  for (const edge of edges) {
    if (irregular && (chambers[edge.a].degree>=3 || chambers[edge.b].degree>=3)) continue;
    join(edge);
  }
  if (irregular) {
    // Bridge isolated groups even when no candidate was within the radius.
    for (let b=1;b<chambers.length;b++) {
      if (root(b)===root(0)) continue;
      let nearest = 0, distance = Infinity;
      for (let a=0;a<chambers.length;a++) {
        if (root(a)!==root(0) || chambers[a].degree>=3) continue;
        const d = (chambers[b].x-chambers[a].x)**2+(chambers[b].y-chambers[a].y)**2;
        if (d<distance) { nearest=a; distance=d; }
      }
      const bridge = {a:nearest,b};
      edges.push(bridge);
      join(bridge);
    }
  }
  for (const edge of edges) {
    const a = chambers[edge.a], b = chambers[edge.b];
    if (irregular && (edge.cost>82*82 || a.degree>=3 || b.degree>=3)) continue;
    if (!edge.open && (a.degree===1 || b.degree===1) && rng()<.47) connect(edge);
  }

  // Passage steps reuse the same four circular brushes. Irregular rooms
  // still use their own ellipse without changing the rounding rule.
  const halfHeight = (i,rx,ry)=>Math.max(1,Math.round(ry*Math.sqrt(1-i*i/(rx*rx))));
  const brushes = Array.from({length:6},(_,r)=>r<2?null:
    Array.from({length:2*r+1},(_,i)=>halfHeight(i-r,r,r)));
  function carve(x,y,rx,ry) {
    const brush = rx===ry && brushes[rx];
    for (let i=-rx; i<=rx; i++) {
      if (x+i<west || x+i>=west+width) continue;
      const h = brush ? brush[i+rx] : halfHeight(i,rx,ry);
      const top = Math.max(30,y-h), end = Math.min(bottom-3,y+h);
      if (end-top<2) continue;
      for (let j=top;j<=end;j++) cells[index(x+i,j)] = 1;
    }
  }
  // A passage advances by at most one cell per axis. For each direction,
  // keep only offsets outside the previous circle of the same radius.
  const strokes = brushes.map((brush,r)=>brush && Array.from({length:9},(_,dir)=>{
    const dx=dir%3-1, dy=Math.floor(dir/3)-1, offsets=[];
    for (let i=-r;i<=r;i++) {
      const h=brush[r+i], previous=brush[r+i+dx] ?? -1;
      for (let j=-h;j<=h;j++) if (Math.abs(j+dy)>previous) offsets.push(j*width+i);
    }
    return offsets;
  }));
  function passage(a,b) {
    const steps = Math.max(Math.abs(b.x-a.x),Math.abs(b.y-a.y),1);
    const minRadius = irregular ? 3 : 2;
    let radius = minRadius+roll(2), lastRadius=0, lastX=0, lastY=0;
    for (let i=0;i<=steps;i++) {
      if (roll(13)===0) radius = minRadius+roll(3);
      const x=Math.round(a.x+(b.x-a.x)*i/steps), y=Math.round(a.y+(b.y-a.y)*i/steps);
      const full=x-radius>=west && x+radius<west+width && y-radius>=30 && y+radius<=bottom-3;
      if (full && lastRadius===radius) {
        const offsets=strokes[radius][4+x-lastX+3*(y-lastY)];
        const at=index(x,y);
        for (let k=0;k<offsets.length;k++) cells[at+offsets[k]]=1;
      } else carve(x,y,radius,radius);
      lastX=x;
      lastY=y;
      lastRadius=full ? radius : 0;
    }
  }
  const galleries = [];
  for (const edge of edges) {
    if (!edge.open) continue;
    let a = chambers[edge.a], b = chambers[edge.b];
    if (irregular && a.x>b.x) [a,b]=[b,a];
    // Buried drifts occupy only a short stretch of a few longer links.
    if ((irregular ? Math.abs(a.y-b.y)<35 : edge.b === edge.a+1) && b.x-a.x>48 && Math.min(a.y,b.y)>60 && roll(9)===0) {
      const x = Math.floor((a.x+b.x)/2), y = Math.floor((a.y+b.y)/2);
      const half = 10+roll(8);
      passage(a,{x:x-half,y});
      passage({x:x+half,y},b);
      for (let u=x-half;u<=x+half;u++) carve(u,y,2,2);
      galleries.push({x,y,half});
    } else {
      const n = Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/16);
      let prev = a;
      for (let i=1;i<n;i++) {
        const next = {
          x: Math.max(west+4, Math.min(west+width-5, Math.round(a.x+(b.x-a.x)*i/n)+roll(17)-8)),
          y: Math.max(35, Math.min(bottom-8, Math.round(a.y+(b.y-a.y)*i/n)+roll(17)-8)),
        };
        passage(prev,next);
        prev = next;
      }
      passage(prev,b);
    }
  }
  for (const p of chambers) {
    const w=5+roll(10), h=3+roll(6);
    carve(p.x,p.y,w,h);
    carve(p.x+roll(w)-Math.floor(w/2),p.y+roll(5)-2,5+roll(6),3+roll(4));
  }
  for (const {x,y,half} of galleries) {
    for (let u=x-half+2; u<=x+half-2; u++) {
      // Mark a beam only where the ceiling still supports it.
      if (!cells[index(u,y-3)]) cells[index(u,y-2)] = (u-x+half)%5===2 ? 3 : 2;
    }
  }
  const layout = (x,y) => x<west || x>=west+width ? 0 : cells[index(x,y)] || 0;
  layout.crossroads = chambers.filter(p => p.degree>=4).length;
  layout.chambers = chambers.length;
  layout.deadEnds = chambers.filter(p => p.degree === 1).length;
  last = {irregular,seed,west,width,bottom,layout};
  return layout;
}
