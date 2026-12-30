import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen, c } from '../game/art.js';
import { hud } from '../game/ui.js';
import { createGame, snapshot } from '../game/world.js';

const world = snapshot(createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:9}));
const legacy = createGame({...world,lit:true,knowsSpark:false});
const learned = createGame({...world,lit:true,knowsSpark:true});

for (const [w,h] of [[512,288],[699,288],[512,384]]) {
  test('#258 · quest leaves space around the Spark lesson at '+w+'×'+h, () => {
    assert.ok(legacy.finale && legacy.lit && !legacy.knowsSpark);
    const b = new Screen(w,h);
    hud(b,legacy,0,{mode:'quest'});
    const top = Math.floor((h-328)/2);
    const rows = color => Array.from({length:46},(_,i)=>i+185).filter(y=>
      b.data.subarray((top+y)*w,(top+y+1)*w).includes(c(color)));
    const lesson = rows('ffcb62');
    const destination = rows('fff2c5');
    const practice = rows('fff1c8');
    assert.equal(lesson.length,7);
    assert.ok(practice.length, "profession toggle visible");
    assert.ok(destination.at(-1)+2 < lesson[0], 'route text and shadow above lesson');
    assert.ok(lesson.at(-1)+2 < practice[0], 'lesson and shadow above professions');
  });
  test('#258 · help keeps shortcut columns apart and inside the panel at '+w+'×'+h, () => {
    const b = new Screen(w,h);
    hud(b,learned,0,{mode:'help'});
    const left = Math.floor(w/2)-256, top = Math.floor((h-288)/2);
    for (let y=65; y<185; y++) {
      const row = b.data.subarray((top+y)*w+left+100,(top+y)*w+left+413);
      const label = row.lastIndexOf(c('ffcb62')), action = row.indexOf(c('fff1c8'));
      if (action < 0) continue;
      assert.ok(label+5 < action, 'shortcut and action at '+y);
      assert.ok(row.lastIndexOf(c('fff1c8')) < row.length-10, 'right inset at '+y);
    }
  });
}
