import { drawArtisan } from './resident-portraits.js';

export function paintTailor(b,g,cam) {
  const site=g.recipeSites?.tailor;
  if (!site) return;
  const x=Math.round(site.x-cam),y=Math.round(site.y);
  if (x < -24 || x >= b.w+24 || y+b.offsetY < 0 || y+b.offsetY > b.h+45) return;
  drawArtisan(b,'tailor',x,y,g.t??0);
}
