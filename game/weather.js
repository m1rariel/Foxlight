import { createFrame, clearFrame, createFx, composite } from 'pixelfx';
import * as rain from 'pixelfx/fx/weather/rain';
import * as storm from 'pixelfx/fx/weather/storm';
import * as fog from 'pixelfx/fx/weather/fog';
import * as blizzard from 'pixelfx/fx/weather/blizzard';
import { calendar, daySeconds, minutesAt, seasons } from './calendar.js';
import { mix } from './art.js';

// PixelFX weather, MIT License, Copyright (c) 2026 Hugo Duprez.
// Upstream license and attribution remain in pixelfx/src/fx/weather/.
const effects={rain,storm,fog,blizzard};
const seasonalWeather=['rain','storm','fog','blizzard'];
const weatherSeconds=60, fps=15;

export function weatherAt(clock) {
  if(!Number.isFinite(clock) || clock<0)return null;
  const minutes=minutesAt(clock),day=Math.floor(minutes/1440+1e-10);
  const sinceMidnight=Math.max(0,(minutes-day*1440)*daySeconds/1440);
  if(sinceMidnight>=weatherSeconds-1e-8)return null;
  return seasonalWeather[seasons.indexOf(calendar(clock).season)];
}

// One working frame and one output, independent of session length and viewport size.
// The upstream effects are pure time functions, so seeking needs no history.
const frame=createFrame(320,180),pixels=new Uint32Array(320*180);
const bytes=new Uint8ClampedArray(pixels.buffer);
let lastType,lastIndex=-1;
function weatherFrame(type,clock) {
  const mod=effects[type],index=Math.floor((clock%mod.meta.duration)*fps+1e-8);
  if(type!==lastType || index!==lastIndex) {
    const [x,y]=mod.meta.origin;
    const fx=createFx(mod,{x,y,light:.35});
    fx.update(index/fps);
    clearFrame(frame);fx.draw(frame);composite(frame,bytes);
    lastType=type;lastIndex=index;
  }
  return pixels;
}

let limits=new Uint32Array(0);
export function drawWeather(b,g,cam) {
  const type=weatherAt(g.clock);
  if(!type || g.expedition || !b.w || !b.h)return;
  const ground=g.map.ground,offset=b.offsetY??0;
  if(g.h.y-16>ground(g.h.x))return;
  const source=weatherFrame(type,g.clock);
  // AppKit composites the same PixelFX frame, clipped to each terrain column.
  if(globalThis.nativeWeather) {
    if(limits.length!==b.w) limits=new Uint32Array(b.w);
    for(let x=0;x<b.w;x++) limits[x]=Math.min(b.h,Math.max(0,Math.ceil(ground(x+cam)+offset)));
    if(globalThis.nativeWeather(b.data,b.w,b.h,source,limits)) return;
  }
  for(let x=0;x<b.w;x++) {
    // Clip against the world surface even when looking down a cave entrance.
    const bottom=Math.min(b.h,Math.max(0,Math.ceil(ground(x+cam)+offset)));
    const sx=Math.min(319,Math.floor((x+.5)*320/b.w));
    for(let y=0;y<bottom;y++) {
      const color=source[Math.min(179,Math.floor((y+.5)*180/b.h))*320+sx],alpha=color>>>24;
      if(!alpha)continue;
      const i=y*b.w+x;
      b.data[i]=alpha===255?color:mix(b.data[i],color,alpha/255);
    }
  }
}
