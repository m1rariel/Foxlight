import { dungeonId, dungeonMap, threshold } from './dungeon.js';
import { dungeonEnemies, dungeonRosters } from './dungeon-enemies.js';
import { drawCreature } from './creature-art.js';
import { chargeWeapon, swing, swingDuration, swordDamage } from './sword.js';
import { strikeHP } from './combat-scale.js';
import { enemyHealth } from './difficulty.js';
import { attackRate } from './conditions.js';
import { combatNumber, heroNumber } from './combat-numbers.js';
import { damageRemainders, typedDamage } from './damage-types.js';
import { holdsTool } from './death.js';
import { defend, updateGuard } from './defense.js';
import { addStock, itemName, onDisplay } from './inventory.js';
import { combatRoll, gloveRate, hungerHeal } from './mimic-loot.js';
import { wispLimit } from './fox-magic.js';
import { rememberSlime } from './raccoon-talents.js';
import { award } from './progression.js';
import { huntDrop } from './hunt-loot.js';
import { mobStats } from './mob-ai.js';
import { strikePoise, tickPoise } from './poise.js';
import { noteCombat } from './professions.js';
import { shielded } from './vitals.js';
import { rageRate, wolfHit, wolfHurt } from './wolf-pack.js';
import { refund as catRefund } from './cat-talents.js';
import { limit, lerp } from './art.js';
import { countdown } from './countdown.js';

const bay = 64;
const thresholdRadius = 28;
const sole = 7;
const styles = {
  sweep: {reach: 38, tell: .54, active: .16, recover: .84, color: 'ffb57d'},
  rush: {reach: 72, tell: .66, active: .29, recover: 1.02, color: 'ffd172'},
  pulse: {reach: 46, tell: .77, active: .21, recover: 1.08, color: 'a0f1b1'},
  shot: {reach: 120, tell: .82, active: .43, recover: 1.04, color: 'c6b8ff'},
};

function runway(map, x, y) {
  const ledge = map.ledges.find(r => y === r.y && x >= r.x && x <= r.x+r.w);
  let left = ledge?.x, right = ledge && ledge.x+ledge.w;
  if (!ledge) {
    let a = Math.floor(x/bay), b = a;
    while (a > 0 && map.ground[a-1] === y) a--;
    while (b+1 < map.ground.length && map.ground[b+1] === y) b++;
    left = a*bay;
    right = (b+1)*bay;
  }
  return {
    left: Math.min(x, Math.max(left+sole, x-70, threshold+70)),
    right: Math.max(x, Math.min(right-sole, x+70, map.width-threshold-70)),
  };
}

export function startEnemies(g, s, raw) {
  const map = dungeonMap(s.portal);
  const roster = dungeonRosters[dungeonId(s.portal)];
  s.enemies = (map.spawns ?? []).map(({x,y}, index) => {
    const id = roster[index%roster.length];
    const [health, damage, kind, flying, heavy] = dungeonEnemies[id];
    const maxHp = enemyHealth(g, health);
    const saved = Array.isArray(raw) && raw[index]?.id === id ? raw[index] : null;
    const point = runway(map,x,y);
    return {
      id, kind, damage, heavy, maxHp, legacyHp: heavy ? 5 : 3, home: x, ...point,
      x: Number.isFinite(saved?.x) ? limit(saved.x,point.left,point.right) : x,
      y: y-(flying ? 10 : 0),
      hp: Number.isInteger(saved?.hp) ? limit(saved.hp,0,maxHp) : maxHp,
      face: saved?.face === 1 ? 1 : -1,
      swordRemainder: Number.isInteger(saved?.swordRemainder) ? limit(saved.swordRemainder,-500,499) : 0,
      damageRemainders: damageRemainders(id,saved?.damageRemainders),
      phase: 0, hurt: 0, cooldown: .26, didHit: false,
    };
  });
}

export function saveEnemies(s) {
  return s.enemies?.map(({id, x, hp, face, swordRemainder, damageRemainders}) =>
    ({id,x,hp,face,...(swordRemainder && {swordRemainder}),...(damageRemainders && {damageRemainders:{...damageRemainders}})}));
}

function protectedSpot(map, s) {
  return s.x <= threshold+thresholdRadius && Math.abs(s.y) <= 30 ||
    Math.abs(s.x-map.exit.x) <= thresholdRadius && Math.abs(s.y-map.exit.y) <= 30;
}

function rayLimit(map, x, y, end, endY) {
  const steps = Math.max(1,Math.ceil(Math.hypot(end-x,endY-y)/3));
  for (let i=1;i<=steps;i++) {
    const p = i/steps;
    const ground = map.ground[Math.floor(lerp(x,end,p)/bay)];
    if (ground === undefined || lerp(y,endY,p) >= ground) return (i-1)/steps;
  }
  return 1;
}

function collectHunt(g, s, id) {
  // Passages grant no coins. Advance the saved stream once in their place.
  combatRoll(g);
  const {loot = []} = huntDrop(g.combatSeed,id,mobStats[id]?.heavy,0);
  if (id === 'slime') loot.unshift({item:'spark',count:1});
  if (!loot.length) return;

  const left = [];
  let taken = 0;
  let spark = false;
  for (const {item,count} of loot) {
    const n = addStock(g,item,count);
    taken += n;
    if (n === count) continue;
    if (item === 'spark') spark = true;
    else left.push({item,count:count-n});
  }
  if (left.length || spark) {
    g.coinDrops.push({x:s.portal.x,y:s.portal.y,vy:0,coin:false,
      ...(spark && {spark}),...(left.length && {source:id,loot:left})});
  }
  const names = loot.map(({item,count})=>itemName(item)+(count > 1 ? ' ×'+count : '')).join(', ');
  const text = !taken ? 'У входа · '+names : left.length || spark
    ? 'Добыча · '+names+' · Остаток у входа' : 'Взято · '+names;
  s.lootNotice = {text,until:g.t+3};
  g.sounds.push('loot');
}

function strike(g, s, map, a) {
  let enemy, closest = Infinity;
  for (const m of s.enemies) {
    const dx = (m.x-s.x)*a.face, dy = Math.abs(m.y-s.y);
    if (!m.hp || dx < -5 || dx > 43+a.reach || dy > 30) continue;
    if (rayLimit(map,s.x,s.y-17,m.x,m.y-13) < 1) continue;
    const distance = Math.hypot(dx,dy);
    if (distance < closest) {
      enemy = m;
      closest = distance;
    }
  }
  if (!enemy) return;
  wolfHit(g);
  catRefund(g.h,a);
  const amount = typedDamage(enemy,swordDamage(enemy,a.power*strikeHP,g.h),a.damageType);
  enemy.hp = Math.max(0,enemy.hp-amount);
  if (amount > 0) noteCombat(g.professions);
  enemy.hurt = .16;
  enemy.hitAt = g.t;
  if (strikePoise(enemy,enemy,a.poise)) enemy.attack = null;
  if (!enemy.hp) {
    enemy.attack = null;
    award(g,'enemy',enemy.id);
    if (g.h.species==='fox' && g.wisps<wispLimit) g.wisps++;
    rememberSlime(g,enemy);
    heroNumber(g,hungerHeal(g.h),'heal');
    collectHunt(g,s,enemy.id);
  }
  combatNumber(g,enemy.x,enemy.y-43,amount,a.critical ? 'critical' : 'normal');
  g.sounds.push('hit');
}

function heroAttack(g, s, map, input, dt) {
  const h = g.h;
  h.comboLeft = countdown(h.comboLeft || 0,dt);
  const canStrike = holdsTool(g,'sword') && !onDisplay(g,'sword');
  chargeWeapon(g,canStrike && h.tool === 0 && !h.guarding && input.charge,dt);
  if (!h.action && !h.charge && h.hurt < .16 && canStrike) {
    if (input.special && h.counterUntil >= g.t-1e-9 && !h.dash && !h.stun && !h.grab) {
      h.guarding = false;
      h.queue = h.comboLeft = 0;
      delete h.counterUntil;
      h.action = swing(g);
      h.action.counter = true;
      h.action.power *= 2;
    } else if (!h.guarding && (input.slash || input.attack && h.tool === 0)) h.action = swing(g);
  }
  const a = h.action;
  if (!a || a.tool !== 0) return;
  const previous = a.t;
  a.t += dt*attackRate(h)*gloveRate(h)*rageRate(g);
  if (previous < .12 && a.t >= .12) g.sounds.push('swing');
  if (previous < .18 && a.t >= .18) strike(g,s,map,a);
  if (a.t >= swingDuration(a)) {
    h.action = null;
    h.comboLeft = .8;
  }
}

function prepareAttack(m, s, map) {
  const {reach} = styles[m.kind];
  const x = m.x, y = m.y-(m.kind === 'pulse' ? 5 : 15);
  const dir = Math.sign(s.x-x) || m.face;
  let end = x+dir*reach, endY = y;
  if (m.kind === 'rush') end = limit(end,m.left,m.right);
  if (m.kind === 'shot') {
    const incline = (s.y-16-y)/Math.max(28,Math.abs(s.x-x));
    endY += reach*limit(incline,-.62,.62);
  }
  const p = rayLimit(map,x,y,end,endY);
  m.face = dir;
  m.didHit = false;
  m.attack = {age:0,x,y,end:lerp(x,end,p),endY:lerp(y,endY,p)};
}

function hurtHero(g, s, m, source, melee) {
  const h = g.h;
  if (h.inv) return;
  const dx = (s.x-source) || m.face;
  const loss = shielded(h,defend(g,melee ? m : null,m,melee,dx,m.damage));
  if (!loss) return;
  if (h.charge) {
    h.charge = 0;
    h.chargeBlocked = true;
  }
  h.hp = Math.max(0,h.hp-loss);
  h.inv = .55;
  h.hurt = .20;
  if (!h.action?.heavy) h.action = null;
  g.heroHitAt = g.t;
  heroNumber(g,loss);
  wolfHurt(g,loss);
  g.sounds.push('hurt');
}

function advanceAttack(g,s,map,m,dt,safe) {
  const a = m.attack, style = styles[m.kind];
  a.age += dt;
  if (a.age < style.tell) return;
  const p = limit((a.age-style.tell)/style.active);
  const shot = m.kind === 'shot', pulse = m.kind === 'pulse', rush = m.kind === 'rush';
  if (rush) m.x = lerp(a.x,a.end,p);
  const x = shot ? lerp(a.x,a.end,p) : m.x;
  const y = shot ? lerp(a.y,a.endY,p) : a.y;
  const dx = s.x-x;
  const within = shot || rush ? Math.abs(dx) <= (shot ? 12 : 19)
    : pulse ? Math.abs(dx) <= style.reach
    : dx*m.face >= -6 && (s.x-a.end)*m.face <= 0;
  const height = shot ? 5 : pulse ? 8 : 13;
  if (!safe && !m.didHit && within && s.y >= y-height && s.y-29 <= y+height &&
      rayLimit(map,x,y,s.x,s.y-15) === 1) {
    m.didHit = true;
    hurtHero(g,s,m,x,!shot && !pulse);
    if (m.parriedUntil > g.t) m.attack = null;
  }
  if (!m.attack || p === 1) {
    m.attack = null;
    m.cooldown = style.recover;
  }
}

function patrol(m, s, map, dt, warning, safe, hidden) {
  const style = styles[m.kind];
  const dx = s.x-m.x;
  const gap = Math.abs(dx);
  const sees = !safe && !hidden && gap <= style.reach+60 && Math.abs(s.y-m.y) <= 64 &&
    rayLimit(map,m.x,m.y-12,s.x,s.y-16) === 1;
  const reach = style.reach+(m.kind === 'rush' ? 9 : 0)-6;
  if (sees && !warning && !m.cooldown && gap <= reach && Math.abs(s.y-m.y) <= 41) {
    prepareAttack(m,s,map);
    return true;
  }
  const desired = m.kind === 'shot' ? 75 : m.kind === 'rush' ? 48 : 25;
  const target = sees ? limit(s.x-(Math.sign(dx) || m.face)*desired,m.left,m.right) : m.home;
  // Waiting enemies leave room to disengage while another windup is visible.
  const pace = m.heavy ? 32 : 46;
  const stride = limit(target-m.x,-pace*dt,pace*dt);
  m.moving = Math.abs(stride) > .05;
  if (m.moving) {
    m.x += stride;
    m.face = sees ? Math.sign(dx) || m.face : Math.sign(stride);
  }
  return false;
}

export function tickDungeonCombat(g, s, input, dt) {
  if (!s.enemies?.length) return;
  const map = dungeonMap(s.portal), h = g.h;
  const safe = protectedSpot(map,s);
  updateGuard(h,input,dt);
  heroAttack(g,s,map,input,dt);
  let warning = s.enemies.some(m=>m.attack);
  for (const m of s.enemies) {
    if (!m.hp) continue;
    m.hurt = countdown(m.hurt,dt);
    m.cooldown = countdown(m.cooldown,dt);
    tickPoise(m,dt,g.t);
    if (m.stun) continue;
    if (m.attack) advanceAttack(g,s,map,m,dt,safe);
    else if (patrol(m,s,map,dt,warning,safe,h.shadow)) warning = true;
  }
}

function drawTell(b, m, cam, floor) {
  const a = m.attack, style = styles[m.kind];
  const x = a.x-cam, y = floor+a.y;
  const end = a.end-cam, endY = floor+a.endY;
  const active = a.age >= style.tell;
  const color = active ? 'ff6e64' : style.color;
  const p = limit((a.age-style.tell)/style.active);
  if (m.kind === 'shot') {
    if (active) {
      b.line(lerp(x,end,Math.max(0,p-.18)),lerp(y,endY,Math.max(0,p-.18)),lerp(x,end,p),lerp(y,endY,p),color,2);
      b.star(lerp(x,end,p),lerp(y,endY,p),5,'fff1dd');
    } else {
      b.line(x,y,end,endY,color);
      b.star(end,endY,3,color);
    }
  } else if (m.kind === 'pulse') {
    b.oval(x,y,2*style.reach,active ? 9 : 3,color);
    b.oval(x,y-2,active ? 2*style.reach : 8,3,'ffecd3');
  } else {
    const u = m.kind === 'rush' ? m.x-cam : x;
    b.line(u,y+13,active && m.kind === 'rush' ? u+m.face*19 : end,y+13,color,active ? 3 : 1);
    b.line(end,y+13,end-m.face*6,y+9,color);
    b.line(end,y+13,end-m.face*6,y+17,color);
  }
}

export function drawDungeonEnemies(b, s, t, cam, floor) {
  for (const m of s.enemies ?? []) {
    if (!m.hp) continue;
    const x = m.x-cam, y = m.y+floor;
    if (x < -136 || x > b.w+136) continue;
    if (m.attack) drawTell(b,m,cam,floor);
    const style = styles[m.kind], age = m.attack?.age ?? 0;
    const state = m.hurt || m.stun ? 'hurt' : m.attack ? age < style.tell ? 'tell' : 'attack'
      : m.moving ? 'move' : 'idle';
    const time = state === 'tell' ? .61*age/style.tell : state === 'attack'
      ? .12+(age-style.tell) : state === 'hurt' ? .16-m.hurt : t+m.home*.1;
    drawCreature(b,m.id,state,time,x,y,m.face,true);
    b.r(x-13,y-52,26,4,'141322');
    b.r(x-12,y-51,24,2,'604352');
    b.r(x-12,y-51,Math.ceil(24*m.hp/m.maxHp),2,'e88f82');
  }
}
