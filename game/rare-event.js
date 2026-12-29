import { clockAtMinute, dayIndexAt } from './calendar.js';
import { hash } from './strata.js';

export const rareEvents=Object.freeze({
  eclipse:{name:'Затмение',color:'ffc081',daylight:true},
  shower:{name:'Звёздный дождь',color:'e1c2ff'},
  aurora:{name:'Северное сияние',color:'a2ffe5'},
  bloodMoon:{name:'Кровавая луна',color:'ff908d'},
  magicFog:{name:'Магический туман',color:'aee6ff',daylight:true},
});
const allEvents=Object.keys(rareEvents);
const firstEvening=['eclipse','magicFog'];
const schedules=new WeakMap();

export function dailyRareEvent(seed,day) {
  if(hash(seed,day,0x93)/2**32>=.15)return null;
  // Night starts for subsequent days are at midnight. This keeps the whole
  // event on the selected calendar date. The initial, partial day can roll
  // only events that can start in its remaining daylight.
  const eligible=day===0?firstEvening:allEvents;
  const id=eligible[hash(seed,day,0x9301)%eligible.length];
  const daylight=rareEvents[id].daylight;
  const begins=day===0?0:clockAtMinute(day*1440+(daylight?360:0));
  const ends=clockAtMinute(day*1440+(daylight?1200:360));
  return {id,day,begins,ends,...rareEvents[id]};
}

export function rarePeriod(clock) {
  const day=dayIndexAt(clock),start=day*1440;
  const dawn=clockAtMinute(start+360),dusk=clockAtMinute(start+1200);
  const daylight=clock>=dawn && clock<dusk;
  const ends=daylight?dusk:clock<dawn?dawn:clockAtMinute(start+1440+360);
  return {day,daylight,ends};
}

function naturalSchedule(g) {
  if(!Number.isFinite(g.clock) || g.clock<0)return null;
  const seed=g.mapSpec?.seed??115;
  const day=dayIndexAt(g.clock);
  let cached=schedules.get(g);
  if(cached?.day!==day || cached.seed!==seed) {
    cached={day,seed,event:dailyRareEvent(seed,day)};
    schedules.set(g,cached);
  }
  return cached.event;
}

function schedule(g) {
  const natural=naturalSchedule(g), call=g.rareCall;
  if(!call || g.clock<call.begins)return natural;
  if(g.clock<call.ends || dayIndexAt(g.clock)===call.day)return call;
  // An overnight call cancels the next date's midnight roll. A dawn
  // event can still start, or the player can use that date's one call.
  return natural && natural.begins<call.ends ? null : natural;
}

export function rareEventAt(g) {
  const event=schedule(g);
  return event && g.clock>=event.begins && g.clock<event.ends ? event : null;
}

export function rareDayOccupied(g) {
  const event=schedule(g);
  return event?.day===dayIndexAt(g.clock) && g.clock>=event.begins;
}

export function loadRareCall(g,save) {
  const call=save?.rareCall;
  if(!call || !Object.hasOwn(rareEvents,call.id) ||
     !Number.isFinite(call.begins) || call.begins<0 || call.begins>g.clock)return;
  const {day,daylight,ends}=rarePeriod(call.begins);
  if(call.day!==day || call.ends!==ends || daylight!==!!rareEvents[call.id].daylight ||
     dayIndexAt(g.clock)>dayIndexAt(ends))return;
  g.rareCall={id:call.id,day,begins:call.begins,ends,...rareEvents[call.id]};
}

export function rareCallDelta(g) {
  const call=g.rareCall;
  // Keep the start day after expiry and remember a suppressed midnight
  // roll until the date it belonged to has also passed.
  if(!call || dayIndexAt(g.clock)>dayIndexAt(call.ends))return {};
  const {id,day,begins,ends}=call;
  return {rareCall:{id,day,begins,ends}};
}

export function rareManaTime(g,dt) {
  const call=g.rareCall;
  const event=call?.id==='aurora' && call.ends>g.clock-dt && call.begins<g.clock ? call : schedule(g);
  if(event?.id!=='aurora')return dt;
  const overlap=Math.max(0,Math.min(g.clock,event.ends)-Math.max(g.clock-dt,event.begins));
  return dt+overlap;
}

export const underOpenSky = g => g.h.y-16<=g.map.ground(g.h.x);
export const eclipseActive = g => rareEventAt(g)?.id==='eclipse';
export const bloodMoonPower = g => rareEventAt(g)?.id==='bloodMoon'?1.25:1;

// One extra roll on the same table, independent of the combat stream.
// Only a rare-or-better blade may replace the original treasure.
export function bloodMoonBladeChance(g,tableSize) {
  const event=rareEventAt(g);
  return event?.id==='bloodMoon' && hash(g.combatSeed,event.day,0x9302)/2**32 < .25/tableSize;
}
