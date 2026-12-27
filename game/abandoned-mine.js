import { walkingRate } from './vitals.js';
import { jumpVelocity } from './mimic-loot.js';
import { runSpeed } from './mob-tactics.js';

const start=-120, end=168, maxSpeed=168, acceleration=320;
const nearCart=s=>s.y===0 && !s.vy && Math.abs(s.x-s.cart)<=19;

export function restoreMine(s,raw={}) {
  s.cart=Number.isFinite(raw.cart) && raw.cart>=start && raw.cart<=end ? raw.cart : start;
  s.riding=raw.riding===true && s.x===s.cart && s.y===0 && !s.vy;
  s.speed=s.riding && Number.isFinite(raw.speed) && Math.abs(raw.speed)<=maxSpeed ? raw.speed : 0;
  s.direction=raw.direction===-1 ? -1 : 1;
  if (s.cart===start || s.cart===end) s.direction=s.cart===start?1:-1;
  s.grounded=s.y===0 && !s.vy;
}

export function minePrompt(s) {
  if (s.riding) return 'E · Сойти на ходу';
  if (nearCart(s)) {
    if (s.cart===end) return 'Дальняя штольня · E · Ехать к выходу';
    if (s.cart===start) return 'E · Сесть в вагонетку до дальней штольни';
    return s.direction<0 ? 'E · Ехать к выходу' : 'E · Ехать к дальней штольне';
  }
  if (s.x>=end-18) return 'Дальняя штольня · Выход слева';
  return s.x<s.cart ? 'Вагонетка справа · Выход слева' : 'Вагонетка и выход слева';
}

export function tickMine(s,input,dt,h,runRate=1) {
  const dir=Number(!!input.right)-Number(!!input.left);
  if (input.press && input.use && nearCart(s)) {
    s.riding=!s.riding;
    s.speed=0;
    if (!s.riding) s.direction=s.cart===start?1:s.cart===end?-1:-s.direction;
    else if (dir && s.cart!==start && s.cart!==end) s.direction=dir;
    s.x=s.cart;
    return;
  }
  if (s.riding) {
    const target=s.direction>0?end:start;
    const distance=Math.abs(target-s.cart);
    const speed=Math.min(maxSpeed,Math.abs(s.speed)+acceleration*dt,Math.sqrt(2*acceleration*distance));
    s.speed=s.direction*speed;
    if (distance<=speed*dt) {
      s.cart=target;
      s.riding=false;
      s.speed=0;
      s.direction*=-1;
    } else s.cart+=s.speed*dt;
    s.x=s.cart;
  } else {
    s.x=Math.max(-224,Math.min(224,s.x+dir*runSpeed*walkingRate(h,s.grounded)*(s.grounded && !input.jump?runRate:1)*dt));
    if (input.jump && s.grounded) s.vy=jumpVelocity(h,-260);
    s.vy+=780*dt;
    s.y=Math.min(0,s.y+s.vy*dt);
    s.grounded=s.y===0;
    if (s.grounded) s.vy=0;
  }
  if (s.x>=end && s.grounded) s.roomSeen=true;
}
