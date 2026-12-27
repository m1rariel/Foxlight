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
