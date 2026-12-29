import { minutesAt } from './calendar.js';
import { weatherAt } from './weather.js';
import { eclipseActive } from './rare-event.js';

// Follow the weather renderer's surface boundary. A chase can cross biomes.
function exposed(g,m) {
  return !g.expedition && Number.isFinite(g.clock) && g.clock>=0 &&
    m.zone==='desert' && (g.map.biomeAt?.(m.x,m.y-1)??m.zone)==='desert' &&
    m.y<=g.map.ground(m.x) && g.h.y-16<=g.map.ground(g.h.x);
}

export const inStorm=(g,m)=>exposed(g,m) && weatherAt(g.clock)==='storm';
export const hearingCells=(g,m)=>m.id==='hound' && inStorm(g,m)?9:8;

export function inSun(g,m) {
  if(!exposed(g,m) || eclipseActive(g) || weatherAt(g.clock))return false;
  // The full daylight interval of dark(g), excluding dawn and dusk.
  const minute=minutesAt(g.clock)%1440;
  return minute>=500 && minute<=1100;
}
