import atlas from '../assets/foxlight/creatures/atlas.json' with { type: 'json' };
import { artists, ids } from '../assets/foxlight/creatures/src/motion.mjs';
import { frame } from '../assets/foxlight/creatures/src/frame.mjs';
import { Screen } from './art.js';

const { width, height, count, anchor, stridePixels } = atlas;
const actors = new Map(atlas.creatures.map(actor => [actor.id, {
  ...actor,
  clips: Object.fromEntries(Object.entries(atlas.clips).map(([name, clip]) =>
    [name, {...clip, ...actor.overrides[name]}])),
}]));
const sheets = new Map();
const frames = new Map();
const faded = new Screen(width,height);
const sheetWidth = width * count;

// The native host decodes each bundled PNG once, on first use. Headless
// simulations without ImageIO use the original artists that produced the PNGs.
function sprite(id, state, row, index, layer) {
  // The PNG includes every limb. Cache each independently composited base
  // separately from the native sheet, even at the same clip and frame.
  if (layer || !globalThis.nativeCreatureSheet) {
    const key = id + '/' + state + '/' + index + (layer ? '/' + layer : '');
    if (!frames.has(key)) {
      if (frames.size >= 144) frames.delete(frames.keys().next().value);
      frames.set(key, frame(artists[ids.indexOf(id)], state, index, layer));
    }
    return frames.get(key);
  }
  let sheet = sheets.get(id);
  if (!sheet) {
    const pixels = new Uint32Array(sheetWidth * height * Object.keys(atlas.clips).length);
    if (!globalThis.nativeCreatureSheet(id, pixels)) throw new Error('Creature sheet unavailable: ' + id);
    sheet = {pixels, tile:new Screen(width,height), offset:-1};
    sheets.set(id, sheet);
  }
  // One reusable pose per species. Facing and fade are applied after sampling.
  const {pixels,tile} = sheet;
  let start = row * height * sheetWidth + index * width;
  if (sheet.offset === start) return tile;
  sheet.offset = start;
  for (let y=0; y<height; y++, start+=sheetWidth) {
    tile.data.set(pixels.subarray(start, start + width), y * width);
  }
  tile.cacheRows();
  return tile;
}

const elapsedFrames = (seconds, fps) => Math.floor(Math.max(0, seconds) * fps);

// Round distance before reflection, including the step across a loop boundary.
export function moveOffset(id, seconds, dir=1) {
  const actor = actors.get(id);
  if (actor.motion !== 'ground') return 0;
  const steps = elapsedFrames(seconds, actor.clips.move.fps);
  return dir * Math.round(steps * stridePixels / count);
}

// x,y is the current world anchor relative to the camera. When physics already
// moved the feet, cancel only the rise painted into the selected frame.
export function drawCreature(b, id, state, seconds, x, y, dir=1, physical=false, layer=false, opacity=1) {
  const actor = actors.get(id);
  const clip = actor.clips[state];
  const elapsed = elapsedFrames(seconds, clip.fps);
  const index = clip.loop ? elapsed % count : Math.min(count-1, elapsed);
  const rise = state === 'move' ? actor.moveHeight : state === 'attack' ? actor.attackHeight : 0;
  const correction = physical && rise ? Math.round(rise * Math.max(0, 1-((index-5)/4)**2)) : 0;
  let image=sprite(id,state,clip.row,index,layer===true?'tail':layer);
  if(opacity<1) {
    for(let i=0;i<image.data.length;i++) {
      const c=image.data[i];
      faded.data[i]=(c&0xffffff)|(Math.round((c>>>24)*opacity)<<24);
    }
    image=faded;
  }
  b.blit(image, Math.round(x)-anchor[0], Math.round(y)-anchor[1]+correction, dir<0);
  return {index, contact:index === clip.contact};
}
