import { mix, mod, pal, surface } from './art.js';
import { hash } from './strata.js';

// Wrap the distant vaults on both axes. Build once alongside the rock sheet.
export function sandstoneWall(texture) {
  const w = texture.w * 2, h = texture.h * 2;
  const wall = surface(w, h);
  const shade = pal('1c1323 281728 321d2d 402131 512937 683337');
  const arches = [[0,52,54,76],[106,112,29,53],[211,37,63,92],[342,68,35,63],
    [61,224,40,54],[161,208,29,47],[283,201,60,78],[392,201,24,64]];
  for (let x=0;x<w;x++) {
    const a = 2*Math.PI*x/w;
    const bend = Math.round(4*Math.sin(5*a)+2*Math.cos(9*a));
    for (let y=0;y<h;y++) {
      const row = mod(y+bend,h);
      const grain = hash(37,x>>2,row>>1);
      const step = Math.round(3*Math.sin(row*28*Math.PI/h) + grain%3);
      let depth = -Infinity, light = 0;
      for (const [cx,cy,rx,ry] of arches) {
        const dx = Math.min(Math.abs(x-cx),w-Math.abs(x-cx));
        const dy = mod(y-cy+h/2,h)-h/2;
        const span = rx*(1-(dy<0 ? (dy/ry)**2 : dy/ry*.24));
        const inset = Math.min(ry-dy,span-dx)+step;
        if (inset>depth) {
          depth = inset;
          light = (dy/ry+1)*.5;
        }
      }
      const band = row%24;
      const ridge = band<2 || (band===6 && grain%5);
      const tone = depth>6 ? 0 : depth>0 ? 1 : depth>-3 ? 5 : ridge ? 4 : band<7 ? 3 : 2;
      const rock = texture.data[(y%texture.h)*texture.w + x%texture.w];
      const base = depth>6 ? mix(shade[0],shade[3],light*light) : shade[tone];
      wall.p(x,y,mix(base,rock,depth>6 ? .12 : .24));
    }
  }
  return wall;
}
