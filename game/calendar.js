// The existing world clock starts at 17:20. Day boundaries occur at midnight.
export const daySeconds=288;
export const seasons=['Весна','Лето','Осень','Зима'];
const startMinute=1040, minutesPerDay=1440;
export const minutesAt=(elapsed,period=daySeconds)=>startMinute+elapsed*(minutesPerDay/period);
export const clockAtMinute=minute=>(minute-startMinute)*daySeconds/minutesPerDay;
export const dayIndexAt=(elapsed,period=daySeconds)=>Math.floor(minutesAt(elapsed,period)/minutesPerDay+1e-10);
export function calendar(elapsed,period=daySeconds) {
  const days=dayIndexAt(elapsed,period);
  return {day:days+1,season:seasons[Math.floor(days/3)%4]};
}

// At 2^47 seconds a double's next neighbour is 1/32 s away. Adding
// STEP rounds back to the same value. Keep that last reachable clock readable.
export const maxClock = 2 ** 47;

// Compensated summation keeps midnight and weather transitions on their
// scheduled step. A load starts a new sum at the exact saved clock.
export function advanceClock(g,dt) {
  const delta=dt-g.clockError;
  const next=g.clock+delta;
  g.clockError=next>=maxClock ? 0 : (next-g.clock)-delta;
  g.clock=Math.min(maxClock,next);
}
