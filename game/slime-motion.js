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
