// The existing world clock starts at 17:20. Day boundaries occur at midnight.
export const daySeconds=288;
export const seasons=['Весна','Лето','Осень','Зима'];
export const minutesAt=(elapsed,period=daySeconds)=>1040+elapsed*(1440/period);
export function calendar(elapsed,period=daySeconds) {
  const minutes=minutesAt(elapsed,period);
  const days=Math.floor(minutes/1440+1e-10);
  return {day:days+1,season:seasons[Math.floor(days/3)%4]};
}
