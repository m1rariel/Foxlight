import { W, H, limit } from './art.js';

// Encounter placement uses the default camera independently of cosmetic settings.
export function viewport(g, width = W, height = H, shake = .5) {
  const {west, east, top, bottom} = g.map;
  const fits = width <= east - west;
  const left = fits ? limit(g.cam - (width-W)/2, west, east-width) : (west+east-width)/2;
  const shaken = Math.round(left + (g.shake > 0 ? g.shake*shake*16*Math.sin(g.t*127) : 0));
  const x = fits ? limit(shaken, west, east-width) : Math.round(left);
  const y = Math.min(bottom-height, Math.round(g.camY)-Math.floor((height-H)/2));
  return {x, y:top < 0 ? Math.max(top,y) : y, width, height};
}
