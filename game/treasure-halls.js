import { isArena } from './boss-fight.js';
import { trailCompleted } from './trail-rooms.js';

export const isPlatformRoom=p=>[130,134,135,137].includes(p.room);
export function roomCompleted(s) {
  const p=s.portal;
  if(p.room===126 || p.room===132 || isPlatformRoom(p))return s.roomSeen===true;
  return trailCompleted(s);
}
export const colorChestX=168;
// Keep the interaction clear of the cart, the last relic and each
// inspection point. The reward becomes available on finishing the hall.
const hallSpots={126:[206,0],130:[144,-24],132:[175,0],134:[112,-88],135:[136,-92],137:[139,-8]};
export function hallTreasure(s) {
  const p=s.portal;
  if(s.trail || isArena(p))return;
  if(!p.room)return {id:p.color??'green',x:colorChestX,y:0,ready:true};
  const [x,y]=hallSpots[p.room]??[112,-48];
  return {id:String(p.room),x,y,ready:roomCompleted(s)};
}
export function besideChest(s) {
  if(s.vy || s.riding)return;
  const c=hallTreasure(s);
  // Keep the 30-pixel activation area of the shrine/instrument free.
  const radius=isPlatformRoom(s.portal)?10:s.portal.room?17:24;
  if(c && s.y===c.y && Math.abs(s.x-c.x)<=radius)return c;
}
