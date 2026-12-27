// Original small pixel silhouettes. Bright eyes and facets are painted pixels;
// these creatures never contribute light or alter their simulation state.
const palettes = {
  shade:{o:'242738',s:'42455e',m:'676780',h:'9695ad',e:'d4d7cf'},
  eater:{o:'28283a',s:'554156',m:'906173',h:'c58e84',e:'ead3a1',t:'e9b873'},
  moth:{o:'303449',s:'4c6885',m:'79a7bf',h:'b6d6df',e:'e7edcf',v:'8e84b8'},
  watcher:{o:'302d3d',s:'62535d',m:'9c7e75',h:'ccb09b',e:'ecbd72',p:'362e3f'},
};
const bodies = {
  shade:[
    '.......ss......',
    '......soos.....',
    '.....sommos....',
    '....sommmmso...',
    '....smememms...',
    '....smooomms...',
    '...osmmmmmso...',
    '..osmmmmmsso...',
    '.osmmmmssoos...',
    'osssmmsso..so..',
    '..ossso....o...',
    '...so..........',
  ],
  eater:[
    '...............',
    '....oooooo.....',
    '...oshhhmso....',
    '..osmmmmmmso...',
    '..osmsmsmmsoo..',
    '..osmmmmmmeeoo.',
    '..osssssssoot..',
    '...ooooooooot..',
    '....s..s..s....',
    '...os.os.oso...',
  ],
  moth:[
    '....o.....o....',
    '.....s...s.....',
    '.oo...oso...oo.',
    'oshho.osoomhhso',
    'osmhmsomosmhmso',
    '.osvhmomosmvso.',
    '..osmmomosmso..',
    '.osvmsomosmvso.',
    '..ossoosossso..',
    '...oo..so.oo...',
    '.......o.......',
  ],
  watcher:[
    '.....ooooo.....',
    '....osmhhso....',
    '...osmmmmhso...',
    '...omoooohmo...',
    '...oseeeeeso...',
    '...ompepehmo...',
    '...oseeeeeso...',
    '....ommmhso....',
    '....osssso.....',
    '.....ommo......',
    '..ooosmmsooo...',
    '..o..osso..o...',
    '.so...oo...os..',
  ],
};

function pixel(b,x,y,dir,u,v,color) { b.p(x+dir*u,y+v,color); }
function body(b,x,y,dir,id,phase,lit,mode) {
  const rows=bodies[id], palette=palettes[id];
  const still=id==='watcher' && mode==='still';
  const bob=still ? 0 : id==='moth' ? (phase===1 ? -1 : 0) : phase===1 ? 1 : 0;
  for(let row=0;row<rows.length;row++) for(let col=0;col<rows[row].length;col++) {
    const symbol=rows[row][col];
    if(symbol==='.') continue;
    let u=col-7,v=row-6+bob;
    if(id==='moth' && Math.abs(u)>1) {
      // Fold faceted wings inward; antennae and the thin body stay distinct.
      if(phase===1) u=Math.sign(u)*(1+Math.floor(Math.abs(u)*.5));
      if(phase===2) v+=Math.abs(u)>3 ? -1 : 0;
    }
    if(id==='shade' && (lit || mode==='retreat') && row>6) u+=2;
    const color=id==='shade' && lit && symbol==='e' ? 'a4b9ba' : palette[symbol];
    if(color) pixel(b,x,y,dir,u,v,color);
  }
  if(id==='eater') {
    const eating=['eat','douse','extinguish'].includes(mode);
    pixel(b,x,y,dir,6,0+bob,palette.o);
    pixel(b,x,y,dir,6,1+bob,eating && phase!==0 ? palette.o : palette.t);
    if(phase===1) for(const u of [-3,0,3]) {
      pixel(b,x,y,dir,u,3+bob,palette.o);
      pixel(b,x,y,dir,u+1,4+bob,palette.m);
    }
  } else if(id==='shade' && phase===2) {
    pixel(b,x,y,dir,-5,3,palette.m);
    pixel(b,x,y,dir,-6,4,palette.s);
  } else if(id==='watcher' && !still && phase===1) {
    pixel(b,x,y,dir,-5,6,palette.m);
    pixel(b,x,y,dir,4,6,palette.s);
  }
}

export function drawCaveLife(b,g,cam) {
  const time=Number.isFinite(g.t) ? g.t : 0;
  for(const creature of Array.isArray(g.caveLife) ? g.caveLife : []) {
    if(!creature || !Object.hasOwn(bodies,creature.id) || !Number.isFinite(creature.x) || !Number.isFinite(creature.y)) continue;
    const x=Math.round(creature.x-cam), y=Math.round(creature.y);
    if(x+10<0 || x-10>=b.w || y+10+b.offsetY<0 || y-10+b.offsetY>=b.h) continue;
    const phase=creature.id==='watcher' && creature.mode==='still' ? 0 : Math.floor(time*(creature.id==='moth'?12:6))%3;
    body(b,x,y,creature.dir<0?-1:1,creature.id,phase,creature.lit,creature.mode);
  }
}
