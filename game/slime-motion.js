// The physical jump sets the clock for frames 1 through 9. The contact
// marker is a pose, not a second damage event.
export const takeoff = 0.9, flight = 0.54;
export const hop = m => {
  if (m.waiting || (m.id && m.id!=='slime')) return 0;
  const q = Math.max(0, Math.min(1, (m.phase-takeoff)/flight));
  return 18*q*(1-q)*4;
};

export function slimePose(m, now) {
  if (m.respawn > 0) {
    // A loaded respawn timer is not a new death.
    if (m.hp > 0 || m.respawn <= 24-12/16) return null;
    return {state:'death', seconds:24-m.respawn};
  }
  if (m.hurt > 0 || (now-m.hitAt < 0.12 && !m.attacking))
    return {state:'hurt', seconds:now-(m.hitAt ?? now)};
  if (m.waiting) return {state:'idle', seconds:m.phase};
  const frame = 1 + (m.phase-takeoff)*8/flight;
  if (frame >= 0 && frame < 12 && (m.jumpClip || m.phase <= takeoff)) {
    const attack = m.jumpClip ? m.jumpClip==='attack' : m.warning;
    return {state:attack?'attack':'move', seconds:frame/(attack?24:15)};
  }
  if ((m.warning || (m.heard && m.grounded)) && m.phase < takeoff) {
    const start = takeoff - flight/8 - 12/18;
    if (m.phase >= start) return {state:'tell', seconds:m.phase-start};
  }
  return {state:'idle', seconds:m.phase};
}

// Lock velocity on takeoff. A nearby target invites a vertical jump,
// while a running target leads the landing by up to one cell.
export function planHop(dx,vx) {
  if(Math.abs(dx)<=18) return 0;
  const lead=Math.max(-16,Math.min(16,(vx||0)*.18));
  return Math.max(-112,Math.min(112,(dx+lead)/flight));
}

export function drawHop(b,m,x,y) {
  if(m.warning && m.phase>=.48) {
    const t=(m.phase-.48)/.42;
    const dir=Math.sign(m.hopVx);
    const u=x+Math.round(dir*(12+6*t)),v=y-15-Math.round(5*t)-(dir?0:9);
    for(const side of [-1,1]) b.line(u,v,u+(dir?(side>0?-6:0):4*side),v+(dir?(side>0?0:6):4),'ffef8b',2);
    b.star(u,v,2,'ffffdd');
  }
  if(m.splat>0) {
    const t=1-m.splat/.22;
    for(const d of [-1,1]){
      const u=x+d*Math.round(12+t*12);
      const v=y-Math.round(1+6*4*t*(1-t));
      b.oval(u,v,2,2,'83bd39');
      b.r(u-1,v-1,2,1,'efff8e');
      b.line(x+d*9,y-2,u,y-2,'c4e553');
    }
  }
}
