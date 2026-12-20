import atlas from '../assets/foxlight/creatures/atlas.json' with { type: 'json' };
import { Screen } from '../game/art.js';
import { drawCreature, moveOffset } from '../game/creature-art.js';

// Compare the actual ImageIO-backed render in the app with the source render
// computed at build time. Include transparent margins, anchor and both facings.
export function creatureFingerprint() {
  const b = new Screen(atlas.width, atlas.height);
  let hash = 2166136261;
  for (const actor of atlas.creatures) {
    for (const [state,clip] of Object.entries(atlas.clips)) {
      const fps = actor.overrides[state]?.fps ?? clip.fps;
      for (let i=0; i<atlas.count; i++) {
        const time = (i+0.5)/fps;
        const dir = i%2 ? -1 : 1;
        b.data.fill(0);
        drawCreature(b,actor.id,state,time,...atlas.anchor,dir);
        if (state==='move') hash = Math.imul(hash ^ moveOffset(actor.id,time,dir),16777619);
        for (let p=0; p<b.data.length; p++) hash = Math.imul(hash ^ b.data[p],16777619);
      }
    }
  }
  return hash >>> 0;
}
