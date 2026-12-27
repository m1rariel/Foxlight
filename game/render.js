import { drawVillageSellers } from './village-trade-art.js';
import { drawAfflictions } from './condition-art.js';
import { swampBounds, swampHabitat } from './encounter-sites.js';
import { solid } from './terrain.js';
import { mobPose, mobStats } from './mob-ai.js';
import { health } from './encounters.js';
import { viewport } from './viewport.js';
import { drawCreature } from './creature-art.js';
import { slimePose } from './slime-motion.js';
import { chestTarget } from './chest-placement.js';
import { paintAbandonedWorkshop } from './abandoned-workshop.js';
import { paintVillageBackdrop } from './village-art.js';
import { paintDiscoveries } from './discovery-art.js';
import { drawSenses } from './sense-art.js';
import { materialAt } from './grid.js';
import { drawDecor, drawFinish } from './decor-art.js';
import { drawWater } from './water.js';
import { drawFluid, drawPlumbing } from './fluid-art.js';
import { drawFlora } from './flora.js';
import { drawTerrain, drawTarget } from './grid-art.js';
import { blockTarget, vertical } from './terrain.js';
import { Screen, W, H, abs, min, max, round, mod, sin, cos, limit, random } from './art.js';
import { ground, makeSky, makeLand } from './valley.js';
import { drawHero } from './hero.js';
import { effect, drawProjectile, drawStun } from './effects.js';
import { paintGrove, paintObjects, paintRunes, beacon } from './props.js';
import { awakeningAge, awakeningNight, drawAwakening } from './magic-art.js';
import { hud } from './ui.js';
import { text } from './type.js';
import { hop, dark, fires } from './world.js';

// The shallow marsh follows intact terrain. Its edges share the spawn labels.
function drawMarsh(b,g,cam) {
  if (!g.encounters) return;
  const strip=swampBounds(g);
  if (!strip) return;
  for (let x=strip.left-64;x<strip.right+64;x+=16) {
    const u=x-cam;
    if (u < -20 || u > b.w+4) continue;
    const type=swampHabitat(g,x), y=g.map.ground(x);
    if (!type || !solid(g,x,y) || solid(g,x,y-1)) continue;
    const bank=type==='bank';
    b.r(u,y-1,16,3,bank?'64743b':'305a51');
    b.r(u+2,y,6,1,bank?'a8a555':'71ac83');
    if (type==='reeds') {
      for (const i of [3,8,12]) {
        const h=7+((x/16+i*7)%8);
        b.r(u+i,y-h,1,h,'738d49');
        b.r(u+i-1,y-h-3,2,5,'b77749');
        b.line(u+i,y-2,u+i-3,y-6,'a0af58');
      }
    } else if (!bank) {
      b.r(u+9,y-2,5,1,'98caaa');
      b.oval(u+4,y-2,3,1,'84a056');
    }
  }
}

export function renderer() {
  const sky = makeSky(),
    land = makeLand();
  let b = new Screen();
  const rng = random(0x9def);
  const pollen = Array.from({ length: 78 }, () => [rng(0, W), rng(92, 207), rng(1, 9)]);
  function motes(t, cam, night, surfaceY) {
    for (let offset = 0; offset < b.w; offset += W) for (const [x, y, z] of pollen) {
      const u = offset + mod(x - cam * 0.82 + t * (z * 0.75) + sin(t + z) * 4, W),
        v = y + sin(u * 0.03 + z + t * 1.1) * 5;
      const a = sin(t * 1.9 + z * 13 + v * 0.11);
      if (u < b.w && a > 0.16 && v < surfaceY(u + cam)) {
        if (a > 0.9) b.glow(u, v, 6, 'ffc636', 0.31 + 0.3 * night);
        if (z < 2.1 && a > 0.93) b.star(u, v, 2, 'ffed99');
        else b.r(u, v, z > 8 ? 2 : 1, 1, a > 0.5 ? 'fffaae' : 'fac270');
      }
    }
    for (let i = 0; i < 15; i++) {
      const u = mod(i * 292 + cos(5 * i + t * 2) * 8 - cam + t * 10, 700) - 60,
        v = mod(i * 139 + t * 15 + 4 * sin(t * 2 + i * 13), 190) + 25;
      if (u > 80 && u < 370 && v < 140) continue;
      b.line(u, v, u + sin(i + t * 5) * 3, v + 1, 'd97732', 2);
      b.p(u, v, 'ffee65');
    }
  }
  return (g, app, width = W, height = H) => {
    if (b.w !== width || b.h !== height) b = new Screen(width, height);
    const {x:cam, y:top} = viewport(g,width,height);
    b.offsetY = -top;
    app.viewTop = b.offsetY;
    const t = g.t,
      h = g.h,
      age = awakeningAge(g),
      magicNight = awakeningNight(age),
      dayNight = dark(g),
      night = dayNight + (1 - dayNight) * magicNight;
    app.cam = cam;
    sky(b, cam, t, night, !!g.map.biomeAt);
    paintGrove(b,g,cam);
    land(b, t, cam, !!g.mapSpec);
    paintObjects(b, g, cam);
    drawTerrain(b, g, cam);
    paintVillageBackdrop(b,g,cam);
    paintAbandonedWorkshop(b,g,cam);
    drawWater(b,g,cam,drawFluid);
    drawFlora(b,g,cam);
    drawMarsh(b,g,cam);
    paintDiscoveries(b, g, cam);
    drawVillageSellers(b,g,cam);
    for (const f of g.finishes.values()) {
      if (f.x+16<=cam || f.x>=cam+b.w || f.y+16<=top || f.y>=top+b.h) continue;
      if (f.layer==='back' && materialAt(g.grid,f.x,f.y,'front',g.map.baseAt)) continue;
      drawFinish(b,f.x-cam,f.y,f);
    }
    drawDecor(b, g, cam);
    drawPlumbing(b,g,cam);
    for (const bench of g.workbenches) {
      const x = round(bench.x - cam), y = round(bench.y);
      if (x < -8 || x > width + 8 || y + b.offsetY < 0 || y + b.offsetY > height + 16) continue;
      b.stamp(x-8, y-16, [
        '.........###....',
        '........#hhg#...',
        '......##hggd#...',
        '.....#h###d#....',
        '..##.#g#..#..##.',
        '.#bb#d#.....#ww#',
        '################',
        '#wwwhwwwwhwrrww#',
        '#rrgrrrrrrrgrrr#',
        '################',
        '.#wr#d....d#rw#.',
        '.#rr#......#rr#.',
        '.#ar########ra#.',
        '.#rrdrrrrrrdrr#.',
        '.#ra########ar#.',
        '.####......####.',
      ], {'#':'301d35',h:'fff1bd',g:'edb359',w:'f49a53',r:'b55838',a:'823936',d:'592b33',b:'7eabc9'});
    }
    for (const chest of g.chests) {
      const x = round(chest.x - cam), y = round(chest.y);
      if (x < -8 || x > width + 8 || y + b.offsetY < 0 || y + b.offsetY > height + 12) continue;
      b.stamp(x-8, y-12, [
        '..############..',
        '.#hhgwwwwwwghh#.',
        '#wggwrrrrrrwggw#',
        '#rggraaaaaarggr#',
        '#agg########gga#',
        '######hhhh######',
        '#wggwrh##hrwggw#',
        '#rggrah##harggr#',
        '#rggra#gg#arggr#',
        '#aggwaaaaaawgga#',
        '#rggddddddddggr#',
        '################',
      ], {'#':'311f32',h:'fff2ae',g:'eda443',w:'f49a53',r:'b55838',a:'823936',d:'592b33'});
    }
    if (night > 0) {
      b.shade(0, -b.offsetY, width, height, '211943', night * 0.34 + magicNight * 0.16);
      for (const x of [79, 110, 142]) b.glow(x - cam, 176, 32, 'ff8805', night * 0.48);
    }
    beacon(b, g, cam);
    for (const {x,y} of g.materials.burning.values())
      effect(b,'burningWood',x+8-cam,y+8,t);
    for (let x of fires) effect(b, 'camp', x - cam, ground(x), t + x * 3 + 1536);
    drawAwakening(b, cam, age);
    paintRunes(b, g, cam, age);
    for (const drop of g.coinDrops) {
      const x = round(drop.x - cam), y = round(drop.y) - 5;
      if (x < -5 || x > width + 5) continue;
      if (drop.coin !== false) {
        b.oval(x,y,4,5,'54283a');
        b.oval(x,y,3,4,'ef902a');
        b.oval(x,y-1,3,3,'ffdc59');
        b.r(x,y-2,1,4,'cb6721');
        b.r(x-2,y-3,2,1,'fff8c4');
      }
      if (drop.spark) {
        const sparkY = y - (drop.coin === false ? 0 : 10);
        b.star(x,sparkY,5,'9f52d9');
        b.star(x,sparkY,3,'f3cfff');
      }
    }
    for (let m of g.slimes)
      if (abs(m.x - cam - width / 2) < width / 2 + 54) {
        const x = round(m.x - cam);
        const pose = mobStats[m.id] && m.respawn<=0 && m.hurt<=0 ? mobPose(m,g.t) : slimePose(m,g.t);
        if (!pose) continue;
        const feet = round(m.y-hop(m));
        if (m.respawn <= 0 && !mobStats[m.id]?.fly) b.oval(x, m.y, 12 - round(hop(m) * 0.22), 2, '3c2946');
        drawCreature(b,m.id || 'slime',pose.state,pose.seconds,x,feet,m.dir<0?-1:1,true);
        if (m.respawn > 0) continue;
        if (m.freeze>0) b.star(x,feet-32,4,'ffdd84');
        drawStun(b,x,feet,m.stun,0.5,true);
        const full = health(m.id);
        if (m.hp < full) {
          const y = feet - 39;
          b.r(x - 12, y, 25, 5, '1c1834');
          for (let i=0;i<full;i++)
            b.r(x-11+floorBar(i),y+1,floorBar(i+1)-floorBar(i)-1,3,i<m.hp?'ff646f':'643855');
          function floorBar(i) { return Math.floor(i*24/full); }
        }
      }
    if (h.species==='rabbit') drawSenses(b,g,cam,hop);
    const x = round(h.x - cam),
      y = round(h.y);
    const shadow = h.grounded ? y : vertical(g, h, h.y + 80);
    if (Number.isFinite(shadow)) b.oval(x, shadow, h.grounded ? 13 : 8, 2, '392635');
    if (h.shadow>0) {
      for (let i=0;i<5;i++) {
        const a=t*3+i*1.257;
        b.star(x+sin(a)*14,y-17+cos(a)*17,2,'d2a9fa');
      }
    } else if (h.inv <= 0 || h.hurt > 0.01 || mod(t, 0.12) > 0.036) drawHero(b, h, x, y, t);
    drawStun(b,x,y,h.stun,0.4);
    for (const a of g.effects)
      effect(
        b,
        a.id,
        a.id === 'slash' && a.t < 0.14 ? x : a.x - cam,
        a.id === 'slash' && a.t < 0.14 ? y + 5 : a.y,
        a.t,
        a.dir,
      );
    for (const spark of g.sparks) drawProjectile(b, spark, cam);
    for (const p of g.particles) {
      const r = round(p.r * limit(p.life * 8));
      b.r(p.x - cam, p.y, r, r, p.color);
    }
    motes(t, cam, night, g.map.ground);
    for (const n of g.texts) text(b, n.str, n.x - cam, n.y, n.col, 0.5, 1, 2);
    if (h.tool === 1 && app.mode === 'play' && !app.demo && app.px >= 0 && app.py >= 0) {
      const cursor = { x: app.px + cam, y: app.py - b.offsetY, material: app.blockMaterial, layer: app.blockLayer, finish:app.finish };
      const target = blockTarget(g, app.miningTarget ?? cursor);
      drawTarget(b, cam, app.miningTarget ? (target?.ok ? target : null)
        : target?.material ? target : blockTarget(g, { ...cursor, place: true }));
    }
    if (app.px >= 0 && app.py >= 0) {
      const px = app.px + cam, py = app.py - b.offsetY;
      if (app.movingChest) {
        const target = chestTarget(g,app.movingChest,px,py);
        const color = target.valid ? '84eda6' : 'ef7777';
        const tx = target.x - cam - 8, ty = target.y - 16;
        b.shade(tx,ty,16,16,color,0.38);
        for (const edge of [0,15]) {
          b.r(tx+edge,ty,1,16,color);
          b.r(tx,ty+edge,16,1,color);
        }
      } else if (app.mode === 'play') {
        const sign = g.decor.find(d => d.item==='sign' && d.text && px>=d.x && px<d.x+16 && py>=d.y && py<d.y+16);
        if (sign) text(b,sign.text,limit(sign.x+8-cam,100,width-100),max(sign.y-15,3-b.offsetY),'fff2c5',.5,1,2);
        const chest = g.chests.find(c => c.name && px >= c.x-8 && px < c.x+8 && py >= c.y-16 && py < c.y);
        if (chest) text(b,chest.name,limit(chest.x-cam,60,width-60),max(chest.y-30,3-b.offsetY),'fff2c5',0.5,1,2);
      }
    }
    drawAfflictions(b,h,x,y,t);
    b.offsetY = 0;
    if (g.respawn > 0) b.shade(0, 0, width, height, '301c40', 0.42);
    hud(b, g, cam, app);
    return b;
  };
}
