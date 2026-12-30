import { elitePoise } from './elite.js';
// #208. Use the existing species tiers, never the remaining HP of a wounded mob.
export function poiseLimit(m, stats) {
  if (m.id==='mimic') return 10*elitePoise(m);
  if (m.elite) return (stats?.heavy ? 10 : 7)*elitePoise(m);
  if (stats?.heavy) {
    const charging=m.id==='boar' && (!m.ai?.move || m.ai.move==='charge');
    return charging && (m.warning || m.attacking) ? 6 : 5;
  }
  const tier=stats?.legacyHp??stats?.hp;
  if (tier===4) return 3;
  return tier===2 ? 1 : 2;
}

export function vulnerable(m,stats) {
  if (m.elite || m.stun>0 || m.stunGuard>0) return false;
  if (!stats) return !m.attacking;
  return (stats.legacyHp??stats.hp)<=3 || (m.id==='scarab' && m.warning);
}

export function tickStun(body,dt) {
  if (body.stun>0) {
    const elapsed=Math.min(dt,body.stun);
    body.stun-=elapsed;
    dt-=elapsed;
    if (body.stun<1e-9) body.stun=0;
  }
  if (body.stunGuard>0 && dt>0)
    body.stunGuard=body.stunGuard<=dt+1e-9 ? 0 : body.stunGuard-dt;
}

export function tickPoise(m,dt,now) {
  tickStun(m,dt);
  // Recover one strike per second, only for time beyond the quiet interval.
  if (m.poiseDamage>0 && now>m.hitAt+2)
    m.poiseDamage=Math.max(0,m.poiseDamage-Math.min(dt,now-m.hitAt-2));
}

export function strikePoise(m,stats,amount=1) {
  if (m.hp<=0 || m.stun>0 || m.stunGuard>0) return false;
  m.poiseDamage=(m.poiseDamage||0)+amount;
  if (m.poiseDamage+1e-9<poiseLimit(m,stats)) return false;
  stunMob(m);
  m.ai=null;
  return true;
}

function stunMob(m) {
  m.poiseDamage=0;
  m.stun=.5;
  m.stunGuard=1;
  m.warning=m.attacking=false;
  m.knock=0;
}

export function wallStun(m) {
  if(!m.stunGuard) stunMob(m);
  m.ai.state='recover';
  m.ai.time=0;
  m.warning=m.attacking=false;
}

export function stunHero(h,stats) {
  if (h.hp<=0 || h.stun>0 || h.stunGuard>0 ||
      !['slam','overhead','charge'].includes(stats?.action)) return;
  h.stun=.4;
  h.stunGuard=3;
  h.buffer=h.queue=h.vx=0;
}
