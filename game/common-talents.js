import { CELL } from './grid.js';
import { hasTalent } from './talents.js';

export function thirdSwingReach(h,weapon,index) {
  return index===3 && (!weapon || weapon.kind==='sword') && hasTalent(h,'reach') ? CELL/2 : 0;
}

// Only the learned Spark travels without a kind. Store contact coordinates,
// never the target or a projectile that could enter collision handling again.
export function leaveSparkLight(g,spark,distance) {
  if (spark.kind || !g.knowsSpark || !hasTalent(g.h,'glow')) return;
  (g.sparkLights ??= []).push({
    x:spark.x+spark.dx*distance, y:spark.y+spark.dy*distance, remaining:2,
  });
}

export function tickSparkLights(g,dt) {
  if (!g.sparkLights?.length) return;
  g.sparkLights=g.sparkLights.filter(light=>(light.remaining-=dt)>1e-9);
}

// Match the warm light of the PixelFX projectile without replaying its tail.
export function drawSparkLights(b,g,cam) {
  if (!g.sparkLights) return;
  for (const light of g.sparkLights) {
    const x=Math.round(light.x-cam), y=Math.round(light.y);
    if (x<-34 || x>=b.w+34 || y+b.offsetY<-34 || y+b.offsetY>=b.h+34) continue;
    const fade=Math.min(1,light.remaining*4);
    b.glow(x,y,34,'ff932d',.62*fade);
    b.glow(x,y,9,'ffda84',.8*fade);
  }
}
