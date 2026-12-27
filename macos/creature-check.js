import atlas from '../assets/foxlight/creatures/atlas.json' with { type: 'json' };
import { Screen } from '../game/art.js';
import { drawCreature, moveOffset } from '../game/creature-art.js';
import { drawVenom } from '../game/desert-venom.js';
import { articulated } from '../game/scorpion-tail.js';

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
  // The extended attack exceeds the sheet margins. Check the whole composite
  // in both directions, including the transition back to the bundled sprite.
  const scene=new Screen(192,96);
  for(const dir of [-1,1]) for(const move of ['arc','sting','heavy']) {
    const heavy=move==='heavy', arc=move==='arc';
    const ai={dir,venomMove:arc?'arc':'sting',venomHeavy:heavy,
      windup:arc?1:heavy?.9:.7,duration:arc?.2:.28};
    const m={id:'scorpion',dir,hp:4,ai};
    for(const [state,clip,duration] of [['warning','tell',ai.windup],['attack','attack',ai.duration],
      ['recover','idle',heavy?1.3:.6]]) {
      m.warning=state==='warning';m.attacking=state==='attack';
      ai.state=state;ai.stuck=heavy && state==='recover';ai.tailReleased=!m.warning;
      for(let i=0;i<12;i++) {
        ai.time=i*duration/12;
        scene.data.fill(0);
        drawCreature(scene,m.id,clip,i/atlas.clips[clip].fps,96,80,dir,true,articulated(m));
        drawVenom(scene,m,96,80);
        for(const pixel of scene.data) hash=Math.imul(hash ^ pixel,16777619);
      }
    }
  }
  return hash >>> 0;
}
