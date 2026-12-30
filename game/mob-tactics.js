// Combat speed and animation cadence relative to the hero.
export const runSpeed=140, strideLength=41;
const slow={speed:.55,rate:.75}, normal={speed:.85,rate:1}, fast={speed:1.08,rate:1.3};
const predator={speed:1.25,rate:1.55}, rush={speed:1.8,rate:2};

export function pursuitPace(m,s,seen) {
  if(m.id==='mimic') return {speed:2,rate:2};
  if(m.id==='leopard') return m.hp<=(m.maxHp??s.hp)*.3 ? predator : fast;
  if(m.id==='hound') return seen.retreating ? predator : fast;
  if(m.id==='doll' && m.hp<=(m.maxHp??s.hp)*.5) return fast;
  if(['wasp','dragonfly','magpie','bat'].includes(m.id)) return fast;
  return s.heavy || m.id==='doll' ? slow : normal;
}

export function rushPace(m,s) {
  if(m.id==='mimic') return {speed:2.7,rate:2.4};
  if(['charge','line','lunge','sickles','dive','sweep','sting'].includes(s.action)) return rush;
}

// Aim from observed movement, never re-read the hero on launch.
export function aim(m,h,seen) {
  const lead=['vulture','magpie','heron'].includes(m.id);
  const airborne=seen.jumping && !h.grounded && ['wasp','vulture','dragonfly'].includes(m.id);
  const x=h.x+(lead?Math.max(-24,Math.min(24,seen.vx*.16)):0);
  const y=h.y-8+(airborne?Math.max(-24,Math.min(24,seen.vy*.12)):0);
  return {targetX:x,targetY:y,dir:Math.sign(x-m.x)||m.dir||1};
}

export function defensiveMove(m,seen,s) {
  if (m.id==='crab' && (seen.flurry || m.hp<=(m.maxHp??s.hp)*.5)) return 'shell';
  if (seen.flurry && ['cobra','leopard'].includes(m.id)) return 'evade';
}

// Accumulate fractional damage so repeated light attacks still wear down armour.
export function shellDamage(m,power) {
  if(m.ai?.state!=='shell') return power;
  const total=(m.shellRemainder||0)+power*(m.id==='hedgehog'?30:15);
  m.shellRemainder=total%100;
  return Math.floor(total/100);
}

// Keep the low-health escape threshold consistent in targeting and movement.
export const birdRetreats=m=>(m.id==='magpie' || m.id==='vulture') &&
  m.hp<=Math.max(1,(m.maxHp??3)/(m.id==='vulture'?6:3));
