import { mineSight } from './mine-sight.js';
import { drawDungeonEnemies } from './dungeon-combat.js';
import { dungeonWater } from './dungeon-mechanics.js';
import { drawDungeon, drawDungeonRoute, dungeonCamera } from './dungeon-art.js';
import { heldMaterial } from './inventory.js';
import { packItem } from './item-art.js';
import { placement, buckets } from './placement.js';
import { interfaceLayer } from './ui-scale.js';
import { drawYardSites } from './yard-discovery.js';
import { drawFang } from './fang-art.js';
import { paintWatered } from './irrigation.js';
import { paintScribe } from './scribe-ruins.js';
import { paintCircuitWorld } from './circuit.js';
import { paintVillageBackdrop } from './village-art.js';
import { drawVillageSellers } from './village-trade-art.js';
import { drawStoryClue } from './story.js';
import { drawFinaleRunes, drawStoryEclipse, storyEclipseVisible } from './finale-art.js';
import { drawFishingLine } from './fishing-art.js';
import { paintAbandonedWorkshop } from './abandoned-workshop.js';
import { drawDisguise, drawMimic } from './desert-mimic.js';
import { drawHunter } from './frost-hunters.js';
import { drawHeavy } from './frost-heavy.js';
import { drawFrostAir } from './frost-air.js';
import { drawCanopy, drawTrail } from './fungal-canopy.js';
import { drawHound } from './desert-hound.js';
import { attackLayer } from './scorpion-tail.js';
import { eliteSize } from './elite.js';
import { drawVenom } from './desert-venom.js';
import { drawGrab, drawHowl } from './mob-attack-art.js';
import { drawRuins } from './desert-ruins.js';
import { drawBalls } from './desert-ball.js';
import { drawSpores } from './spores.js';
import { drawCaps } from './fungal-caps.js';
import { drawCaveLife } from './cave-life-art.js';
import { drawMantis, mantisCamouflage } from './fungal-mantis.js';
import { drawMole } from './fungal-mole.js';
import { drawJungleAir } from './jungle-air.js';
import { drawArmor } from './jungle-armor.js';
import { drawMarshAttack } from './jungle-marsh.js';
import { drawShots } from './jungle-shots.js';
import { drawAfflictions } from './condition-art.js';
import { drawAir } from './valley-air.js';
import { drawForest } from './valley-forest.js';
import { drawThorn } from './valley-thorn.js';
import { swampBounds, swampHabitat } from './encounter-sites.js';
import { solid } from './terrain.js';
import { mobPose, mobStats } from './mob-ai.js';
import { biomeOpacity, isBiomeMob } from './mob-biomes.js';
import { drawBiomeMob } from './mob-biome-art.js';
import { health } from './encounters.js';
import { viewport } from './viewport.js';
import { drawEliteCreature, drawEliteFrame } from './elite-art.js';
import { craftIcon, paintDiscoveries } from './discovery-art.js';
import { slimePose, drawHop } from './slime-motion.js';
import { chestTarget } from './chest-placement.js';
import { drawDrop } from './station-art.js';
import { drawRaccoon } from './raccoon-talents.js';
import { drawSenses } from './sense-art.js';
import { drawFlora } from './flora.js';
import { itemName } from './inventory.js';
import { bucketOf } from './buckets.js';
import { drawFluid, drawPlumbing } from './fluid-art.js';
import { drawWeather } from './weather.js';
import { drawRareSky, drawRareShards, drawRareForeground } from './rare-event-art.js';
import { rareEventAt, underOpenSky } from './rare-event.js';
import { drawWater } from './water.js';
import { drawBreath } from './breath.js';
import { drawDecor, drawFinish } from './decor-art.js';
import { materialAt } from './grid.js';
import { siteReused } from './treasure-sites.js';
import { drawTerrain, drawTarget } from './grid-art.js';
import { blockTarget, vertical } from './terrain.js';
import { Screen, W, H, abs, min, max, round, mod, sin, cos, limit, random } from './art.js';
import { ground, makeSky, makeLand } from './valley.js';
import { drawPlantLights } from './biome-surface.js';
import { drawWolves } from './wolf-pack.js';
import { drawTrials } from './spirit-trials.js';
import { drawMiniBoss, drawMiniHealth } from './mini-boss-art.js';
import { drawMiniAttack } from './mini-boss.js';
import { miniCut, miniSky, miniStage } from './mini-stage.js';
import { drawMiniExit } from './boss-exit-art.js';
import { drawGreenPortal, drawStoneCave } from './portal-art.js';
import { title as gateTitle } from './gates.js';
import { drawAncient } from './ancient-art.js';
import { drawArena, drawBossHealth } from './boss-arena.js';
import { impactKick } from './boss-stage.js';
import { isArena } from './boss-fight.js';
import { drawFortress } from './ice-fortress.js';
import { drawMine, drawMineFront } from './mine-art.js';
import { drawTrailRoom } from './trail-rooms.js';
import { drawPlatformRoom, platformWater } from './platform-rooms.js';
import { portalPrompt } from './portal.js';
import { isPlatformRoom, hallTreasure } from './treasure-halls.js';
import { drawTreasure } from './treasure-art.js';
import { drawTorches } from './torch-light.js';
import { drawFoxMagic, drawWispLight } from './fox-art.js';
import { drawSpikes } from './elements.js';
import { drawSpirit } from './combat-spells.js';
import { drawGuard, drawParry } from './defense.js';
import { combatOptions } from './combat-options.js';
import { mobBarOffset, showMobBar, impactCanvas, drawImpact, drawDamageEdges } from './combat-feedback.js';
import { drawCatTalents } from './cat-talents.js';
import { drawHero } from './hero.js';
import { drawSparkLights } from './common-talents.js';
import { effect, drawProjectile, drawStun } from './effects.js';
import { paintGrove, paintObjects, paintRunes, beacon } from './props.js';
import { awakeningAge, awakeningNight, drawAwakening } from './magic-art.js';
import { hud, saveWarning } from './ui.js';
import { text, width as textWidth } from './type.js';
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

function drawDashTrail(b,h,x,y) {
  if(!(h.dash>0) || h.shadow)return;
  for(let i=0;i<3;i++) {
    const u=x-h.face*(9+i*3);
    b.line(u,y-9-i*5,u-h.face*(i===1?16:9),y-9-i*5,i===1?'fff3a5':'cffb97');
  }
}

function hoveredFurnishing(decor,px,py) {
  for (const d of decor) {
    if (px<d.x || px>=d.x+16 || py<d.y || py>=d.y+16) continue;
    if (d.item==='pump' || d.item==='tank' || (d.item==='sign' && d.text)) return d;
  }
}

export function renderer(overlay = interfaceLayer()) {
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
  return (g, app, width = W, height = H, controlsOnly = false) => {
    if (b.w !== width || b.h !== height) b = new Screen(width, height);
    const options=combatOptions(app.combatOptions);
    if(g.expedition) {
      const s=g.expedition,mid=Math.floor(width/2);
      const shake=Math.max(0,(s.shakeUntil??0)-g.t);
      const view=s.trail?dungeonCamera(s,width,height):null;
      const center=view?-view.cam:mid+round(options.shake*(shake*16*sin(g.t*127)+impactKick(s.boss)));
      b.offsetY=app.viewTop=app.cam=0;
      app.hits=[];
      const floor=view?.floor??Math.floor(height/2)+64;
      if(view){
        drawDungeon(b,s,g.t,view.cam,floor);
        drawDungeonEnemies(b,s,g.t,view.cam,floor);
      }
      else if(isArena(s.portal)){
        drawArena(b,g,s,false,options.flashes,center,options);
        drawAncient(b,g,-center,s,floor);
        const hit=s.criticalHit;
        if(hit && g.t-hit.at<.32)drawImpact(b,{...hit,critical:true,t:g.t-hit.at,y:floor+hit.y},-center,options.particles);
        drawWolves(b,g,-center,floor);
        drawGreenPortal(b,center-176,floor,g.t,'red');
      } else if(s.portal.room) {
        if(s.portal.room===126)drawMine(b,s,g.t);
        else if(s.portal.room===132)drawFortress(b,g.t);
        else if(isPlatformRoom(s.portal))drawPlatformRoom(b,s,g.t);
        else drawTrailRoom(b,s,g.t);
        drawGreenPortal(b,center-176,floor,g.t);
      } else drawStoneCave(b,g.t,g.greenPortal.claimed,s.portal.color);
      const chest=hallTreasure(s);
      if(chest && chest.id!=='green'){
        const x=center+chest.x,y=floor+chest.y;
        const opened=!!g.treasureLoot?.[chest.id];
        drawTreasure(b,x,y,chest.id,opened);
        if(!chest.ready && !opened){
          b.r(x-3,y-15,7,5,'2b2132');
          b.r(x-2,y-14,5,4,'aa8192');
          b.r(x-4,y-12,9,7,'322239');
          b.r(x-3,y-11,7,5,'c6a9b5');
          b.r(x,y-10,1,3,'38283b');
        }
      }
      const hero={...g.h,action:g.h.action,x:s.x,y:s.y,grounded:s.trail||isPlatformRoom(s.portal)||isArena(s.portal)?s.grounded:!s.vy,vy:s.vy};
      const water=s.portal.room===130?{water:view?dungeonWater():platformWater(s),h:hero,t:g.t,lastBubbleAt:g.lastBubbleAt}:null;
      if(options.trails)drawDashTrail(b,hero,round(center+s.x),round(floor+s.y));
      drawHero(b,hero,center+s.x,floor+s.y,g.t,water,options.flashes);
      if(view || isArena(s.portal))drawGuard(b,hero,center+s.x,floor+s.y);
      drawFang(b,hero,center+s.x,floor+s.y,g.t);
      if (hero.barrier>0) effect(b,'barrier',center+s.x,floor+s.y,5-hero.barrier);
      if(!view&&s.portal.room===126)drawMineFront(b,s,g.t);
      const scaled=app.scale && app.scale!==100;
      if(app.mode==='play' && isArena(s.portal) && !scaled)drawBossHealth(b,s.boss,options.bars);
      if(options.numbers)for(const n of s.combatTexts??[])text(b,n.str,center+n.x,floor+n.y,n.col,.5,1,2);
      if(options.edges)drawDamageEdges(b,g);
      if(water)drawBreath(b,water,center+s.x,floor+s.y);
      overlay(b,app,layer=>{
        if(app.mode!=='play')return hud(layer,g,0,app);
        const cx=Math.floor(layer.w/2),warning=saveWarning(app);
        if(scaled && isArena(s.portal))drawBossHealth(layer,s.boss,options.bars);
        text(layer,warning||gateTitle(s.portal),cx,16,warning?'ff9980':'fff2c5',.5,1,2);
        text(layer,'HP '+Math.ceil(g.h.hp)+' · Монеты '+g.coins+(g.greenPortal.claimed?' · Золотой ключ':''),cx,33,'ffc967',.5,1,2);
        if(view)drawDungeonRoute(layer,s);
        if(s.lootNotice?.until>g.t && !s.boss){
          const {text:items,hint}=s.lootNotice;
          text(layer,items,cx,layer.h-(hint?58:44),'ffcb62',.5,1,2);
          if(hint)text(layer,hint,cx,layer.h-44,'a4e6cc',.5,1,2);
        }
        const prompt=portalPrompt(g);
        if(prompt)text(layer,prompt,cx,layer.h-29,'fff2c5',.5,1,2);
      });
      return b;
    }
    const cut=miniCut(g.miniBoss);
    const {x:left,y:cameraTop}=viewport(g,width,height,options.shake);
    const cam=cut && width<=g.map.east-g.map.west
      ? Math.max(g.map.west,Math.min(g.map.east-width,left+round(cut.kick*options.shake))) : left;
    // Keep the speaker above the lower panel without moving the simulation camera.
    const top=app.mode==='dialogue'
      ? Math.max(cameraTop,Math.round(g.h.y)-height+132)
      : cameraTop;
    b.offsetY = -top;
    app.viewTop = b.offsetY;
    const t = g.t,
      h = g.h,
      age = awakeningAge(g),
      magicNight = awakeningNight(age),
      dayNight = dark(g),
      night = dayNight + (1 - dayNight) * magicNight;
    app.cam = cam;
    // The host needs camera coordinates and hit targets for remote input.
    // The guest rasterizes the scenery from the synchronized state.
    if (controlsOnly && app.mode==='play') {
      b.offsetY=0;
      overlay(b,app,(layer,sx,sy)=>{
        app.viewTop=(g.h.y-top)*sy-g.h.y;
        hud(layer,g,g.h.x-(g.h.x-cam)*sx,app);
      },false);
      app.viewTop=-cameraTop;
      return b;
    }
    const worldEvent=rareEventAt(g)?.id;
    const replacedOrb=(worldEvent==='eclipse' || worldEvent==='bloodMoon') && underOpenSky(g);
    const storyEclipse=!replacedOrb && storyEclipseVisible(g,night);
    sky(b, cam, t, night, !!g.map.biomeAt,!replacedOrb && !storyEclipse);
    if(storyEclipse)drawStoryEclipse(b,g,cam);
    paintGrove(b,g,cam);
    land(b, t, cam, !!g.mapSpec);
    if(app.weather!==false) drawWeather(b,g,cam);
    drawRareSky(b,g,cam);
    miniSky(b,g.miniBoss,cam,cut,options);
    paintVillageBackdrop(b,g,cam);
    paintAbandonedWorkshop(b,g,cam);
    paintObjects(b, g, cam);
    const sight=b.mineSight=mineSight(b,g,cam);
    drawTerrain(b, g, cam);
    drawStoryClue(b,g,cam);
    for (const f of g.finishes.values()) {
      if (f.x+16<=cam || f.x>=cam+b.w || f.y+16<=top || f.y>=top+b.h) continue;
      if (f.layer==='back' && materialAt(g.grid,f.x,f.y,'front',g.map.baseAt)) continue;
      drawFinish(b,f.x-cam,f.y,f);
    }
    drawDecor(b,g,cam);
    drawPlumbing(b,g,cam);
    drawWater(b,g,cam,drawFluid);
    drawFishingLine(b,g,cam);
    drawFlora(b,g,cam);
    drawMarsh(b,g,cam);
    const residents=[];
    paintDiscoveries(b,g,cam,residents);
    drawYardSites(b,g,cam,residents);
    paintScribe(b,g,cam);
    paintWatered(b,g,cam);
    if (app.mode==='play') paintCircuitWorld(b,g,cam);
    for (const p of g.treasureSites??[]) {
      const x=round(p.x-cam), y=p.y;
      if(x<-16 || x>width+16 || y+b.offsetY<0 || y+b.offsetY>height+32)continue;
      const opened=!!g.treasureLoot[p.id];
      if(opened && siteReused(g,p))continue;
      drawTreasure(b,x,y,p.id,opened);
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
    drawFinaleRunes(b,g,cam);
    for (const {x,y} of g.materials.burning.values())
      effect(b,'burningWood',x+8-cam,y+8,t);
    for (let x of fires) effect(b, 'camp', x - cam, ground(x), t + x * 3 + 1536);
    drawPlantLights(b,g,cam);
    drawTorches(b,g,cam);
    if(g.greenPortal) for(const p of [g.greenPortal,...g.gates])
      if(p.x>=cam-48 && p.x<cam+width+48 && p.y>top-48 && p.y<=top+height+80)
        drawGreenPortal(b,p.x-cam,p.y,t,p.color);
    const wisps=drawWispLight(b,g,cam);
    if(g.spikes) drawSpikes(b,g,cam);
    drawAwakening(b, cam, age);
    paintRunes(b, g, cam, age);
    drawRareShards(b,g,cam);
    // Additive scenery lights can erase a sprite's entire palette. Keep
    // residents with the other actors, still subject to underground sight.
    drawVillageSellers(b,g,cam);
    for(const paint of residents) paint();
    drawCaveLife(b,g,cam);
    for (const drop of g.coinDrops) {
      const x = round(drop.x - cam), y = round(drop.y) - 5;
      const spread=drop.loot ? (drop.loot.length-1)*8 : 0;
      if (x < -7-spread || x >= width + 7+spread) continue;
      // A treasure reaches 7 px above its centre, up to 12 px above a coin.
      const screenY = y + b.offsetY;
      if (screenY < -7 || screenY >= height + (drop.loot && drop.spark ? 32 : 19)) continue;
      drawDrop(b, drop, x, y, t);
      if (drop.loot) {
        const top=y-(drop.coin===false?0:12)-(drop.spark?13:0);
        for (const [i,{item}] of drop.loot.entries()) {
          const cx=x-spread+i*16;
          if (item.startsWith('trophy-')) b.star(cx,top,9,'93633d');
          craftIcon(b,cx,top,item);
        }
      }
      if (drop.treasure) craftIcon(b, x, y - (drop.coin === false ? 0 : 12), drop.treasure);
    }
    drawTrail(b,g,cam);
    drawAncient(b,g,cam);
    drawTrials(b,g,cam);
    // Keep threat indicators, enemy silhouettes and the hero above sword light.
    for(const a of g.effects){
      if(a.id==='slash'){
        const follow=a.t<.14;
        effect(b,a.id,(follow?h.x:a.x)-cam,follow?h.y+5:a.y,a.t,a.dir);
      }else if(a.id==='hit' && options.flashes)effect(b,a.id,a.x-cam,a.y,a.t,a.dir);
    }
    for(const a of g.effects)if(a.id==='impact')drawImpact(b,a,cam,options.particles);
    drawMiniExit(b,g,cam);
    miniStage(b,g.miniBoss,cam,cut,options);
    drawMiniBoss(options.flashes?impactCanvas(b,g.miniBoss,g.t):b,g,cam,false);
    drawMiniAttack(b,g.miniBoss,cam,t,g);
    for (let m of g.slimes)
      if (abs(m.x - cam - width / 2) < width / 2 + (isBiomeMob(m)?160:m.id==='scorpion'?90:54)) {
        const x = round(m.x - cam);
        const pose = mobStats[m.id] && m.respawn<=0 && m.hurt<=0 ? mobPose(m,g.t) : slimePose(m,g.t);
        if (!pose) continue;
        const feet = round(m.y-hop(m));
        if (m.respawn <= 0 && !mobStats[m.id]?.fly) b.oval(x, m.y, 12 - round(hop(m) * 0.22), 2, '3c2946');
        const hidden=(m.ai?.hiddenSand || m.ai?.buried || (m.id==='leech' && m.ai?.move==='hide' && m.ai.state==='recover') ||
          (m.id==='doll' && m.ai?.camouflaged)) &&
          !m.stun && !m.freeze && !m.hurt && m.respawn<=0;
        if(m.id==='mimic' && !m.awake && m.respawn<=0) {
          drawDisguise(b,x,feet,g.t);continue;
        }
        if(m.id==='jelly' && m.plantLit===false && m.respawn<=0) {
          const dim=m.ai?.state==='recover' && m.ai.canopyMove==='pulse';
          b.glow(x,feet-13,dim?12:31,'9ad7fa',dim?.12:.44);
        }
        if(!hidden) drawEliteCreature(options.flashes?impactCanvas(b,m,g.t):b,m,pose,x,feet,g.t,attackLayer(m,h.grab?.mob),mantisCamouflage(m)*biomeOpacity(m),options);
        if (m.respawn > 0) continue;
        drawBiomeMob(b,g,m,cam);
        if(m.id==='ibex'||m.id==='golem') drawHeavy(b,m,x,feet,cam,g,options.trails);
        if(!m.stun && !m.freeze) {
          if(m.id==='leopard'||m.id==='centipede') drawHunter(b,m,x,feet,cam,g);
          if(m.id==='owl'||m.id==='bat') drawFrostAir(b,m,x,feet,cam,g,options.trails);
          if(m.id==='hound') drawHound(b,m,x,feet,g.t);
          if(m.id==='scorpion'||m.id==='cobra') drawVenom(b,m,x,feet,cam,g);
          if(m.id==='vulture'||m.id==='scarab') drawRuins(b,m,x,feet,cam,g,options.trails);
          if(m.id==='amanita'||m.id==='puffball') drawCaps(b,m,x,feet);
          if(m.id==='snail'||m.id==='jelly') drawCanopy(b,m,x,feet);
          if(m.id==='mantis') {
            drawMantis(b,m,x,feet,cam,g);
            if(g.t-m.parryAt<.2)drawParry(b,x,feet,m.parryDir,.2-(g.t-m.parryAt));
          }
          if(m.id==='mole') drawMole(b,m,x,feet,cam,g);
          if(m.sporeBoost) b.star(x,feet-31,3,'77dbff');
          if(m.id==='heron'||m.id==='dragonfly') drawJungleAir(b,m,x,feet,cam,g,options.trails);
          if(m.id==='crab'||m.id==='doll') drawArmor(b,m,x,feet,cam,g);
          if(m.id==='frog'||m.id==='leech') drawMarshAttack(b,m,x,feet);
          if(m.id==='wasp'||m.id==='magpie') drawAir(b,m,x,feet,cam,g,options.trails);
          if(m.id==='boar'||m.id==='stump') drawForest(b,m,x,feet,cam,g);
          if(!m.id || m.id==='slime') drawHop(b,m,x,feet);
          if(m.id==='hedgehog') drawThorn(b,m,x,feet);
        }
        if (m.howlUntil>g.t) drawHowl(b,x,feet,g.t,m.howlUntil);
        if (m.id==='stump' && !m.perception?.engaged && !m.attacking && !m.stun) {
          for(const d of [-1,1]) {
            b.oval(x+d*7,feet-9,8,6,'375746');
            b.oval(x+d*8,feet-12,6,3,'769044');
            b.line(x+d*5,feet-11,x+d*10,feet-14,'b1c95d');
          }
        }
        if (m.id==='leech' && m.warning) {
          for (let i=0;i<3;i++) {
            const lift=round(mod(m.ai.time*38+i*7,21));
            const u=x+m.dir*(4+i*4),v=feet-7-lift;
            b.oval(u,v,2,2,'244059');
            b.oval(u,v,1,1,'60e2cd');
            b.r(u-1,v-1,1,1,'ecfffa');
          }
        }
        if (h.grab?.mob===m) {
          const u=round(h.x-cam),v=round(h.y)-13;
          drawGrab(b,x,feet,u,v,g.t,m);
          for(let i=0;i<2;i++) {
            b.oval(u-4+i*8,v-29,3,3,'342541');
            b.oval(u-4+i*8,v-29,2,2,i<Math.max(h.grab.jumps,h.grab.hits)?'93efb9':'e97689');
          }
        }
        if (m.id==='crab' && m.ai?.state==='shell') {
          // A closed carapace and a moving highlight, below the health strip.
          b.oval(x,feet-12,14,11,'20304d');
          b.oval(x,feet-13,12,9,'397585');
          for(const side of [-1,1]) {
            b.line(x,feet-22,x+side*10,feet-16,'99dacb',2);
            b.line(x+side*10,feet-16,x+side*6,feet-7,'23405b',2);
          }
          b.line(x,feet-22,x,feet-5,'255266');
          b.star(x-7+round(m.ai.time*24),feet-18,2,'edfff6');
        }
        if (m.freeze>0) b.star(x,feet-32,4,'ffdd84');
        if(m.chill>0) {
          b.glow(x,feet-12,22,'73dafa',.4);
          b.star(x-8,feet-16,3,'bef5ff');
        }
        if(m.arrowPoison>0) {
          b.glow(x,feet-10,15,'72ef59',.45);
          for(let i=0;i<3;i++) b.star(x+7*(i-1),feet-8-((1-m.arrowPoison)*22+i*7)%20,2,'b5ff68');
        }
        drawStun(b,x,feet,m.stun,0.5,true);
        const full = m.maxHp??health(m.id);
        if(m.id==='mimic') drawMimic(b,m,x,feet,g.t,options);
        else if (options.bars && !hidden && m.hp < full && showMobBar(m,t)) {
          const y = feet - mobBarOffset(m);
          b.r(x - 12, y, 25, 5, '1c1834');
          if(options.elite)drawEliteFrame(b,m,x-12,y,25,5);
          if(full>12) {
            b.r(x-11,y+1,23,3,'643855');
            b.r(x-11,y+1,Math.ceil(23*Math.min(1,m.hp/full)),3,'ff646f');
          } else for (let i=0;i<full;i++)
            b.r(x-11+floorBar(i),y+1,floorBar(i+1)-floorBar(i)-1,3,i<m.hp?'ff646f':'643855');
          function floorBar(i) { return Math.floor(i*24/full); }
        }
      }
    drawWolves(b,g,cam);
    drawSpirit(b,g,cam);
    drawFoxMagic(b,g,cam,wisps);
    if (h.species==='raccoon') drawRaccoon(b,g,cam);
    const x = round(h.x - cam),
      y = round(h.y);
    for (const other of g.party ?? []) {
      if (other === h || other.hp <= 0) continue;
      const ox=round(other.x-cam), oy=round(other.y);
      if (ox < -48 || ox > b.w+48) continue;
      drawHero(b,other,ox,oy,t,g,options.flashes);
      b.r(ox-3,oy-43,7,2,'59e1cb');
      b.r(ox-1,oy-41,3,2,'59e1cb');
    }
    const shadow = h.grounded ? y : vertical(g, h, h.y + 80);
    if (Number.isFinite(shadow)) b.oval(x, shadow, h.grounded ? 13 : 8, 2, '392635');
    if(h.species==='cat')drawCatTalents(b,g,cam,drawHero,effect,options);
    if(options.trails)drawDashTrail(b,h,x,y);
    if (h.shadow>0) {
      for (let i=0;i<5;i++) {
        const a=t*3+i*1.257;
        b.star(x+sin(a)*14,y-17+cos(a)*17,2,'d2a9fa');
      }
    } else if (h.inv <= 0 || h.hurt > 0.01 || mod(t, 0.12) > 0.036) drawHero(b, h, x, y, t, g, options.flashes);
    drawFang(b,h,x,y,t);
    if(h.barrier>0) effect(b,'barrier',x,y,5-h.barrier);
    drawGuard(b,h,x,y);
    if(h.counterUntil>g.t) {
      b.r(x-10,y-53,21,3,'243344');
      b.r(x-9,y-52,round(19*(h.counterUntil-g.t)),1,'ffce52');
      text(b,'F',x,y-62,'fff7ae',.5,1,2);
    }
    drawStun(b,x,y,h.stun,0.4);
    for (const a of g.effects)
      if(a.id!=='slash' && a.id!=='hit' && a.id!=='impact')effect(b,a.id,a.x-cam,a.y,a.t,a.dir);
    drawSpores(b,g,cam);
    drawShots(b,g,cam,options.trails);
    drawBalls(b,g,cam);
    drawSparkLights(b,g,cam);
    for (const spark of g.sparks) drawProjectile(b, spark, cam,options.trails);
    if(options.particles!=='off') for(let i=0;i<g.particles.length;i+=options.particles==='low'?3:1) {
      const p=g.particles[i];
      const r = round(p.r * limit(p.life * 8));
      b.r(p.x - cam, p.y, r, r, p.color);
    }
    // Pollen reaches y=207+5+6 with its glow. Leaves start at 25,
    // allowing two pixels for rounding and the line brush.
    if (top <= 218 && top + height > 22) motes(t, cam, night, g.map.ground);
    sight.apply();
    b.mineSight=null;
    if (h.species==='rabbit') drawSenses(b,g,cam,hop);
    for (const n of g.texts) if(options.numbers || !n.combat) text(b, n.str, n.x - cam, n.y, n.col, 0.5, 1, 2);
    let hoverLabel;
    const item=heldMaterial(g);
    if ((h.tool===1 || item && !buckets.includes(item)) && app.mode==='play' && app.px>=0 && app.py>=0) {
      const cursor={x:app.px+cam,y:app.py-b.offsetY,layer:app.blockLayer};
      const target=blockTarget(g,item ? {...cursor,...placement(item,app)} : app.miningTarget ?? cursor);
      const seen=target && sight.visible(target.x+8,target.y+8);
      if (target?.fixture) {
        const x=target.x-cam, y=target.y;
        b.shade(x,y,16,16,target.ok?'84eda6':'ef7777',0.38);
        packItem(b,x+8,y+8,item);
      }
      if (item || seen && target.material && (!app.miningTarget || target.ok)) drawTarget(b,cam,target,h.action?.mining?.progress);
      if (seen && target.hint) {
        const label=itemName(target.material)+' · '+target.hint;
        const w=textWidth(label);
        const x=limit(target.x+8-cam,w/2+4,width-w/2-4);
        const y=max(target.y-14,3-b.offsetY);
        text(b,label,x,y,'fff2c5',.5,1,2);
        hoverLabel={x,y:y+b.offsetY,w};
      }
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
      } else if (app.mode === 'play' && sight.visible(px,py)) {
        const fixture=hoveredFurnishing(g.decor,px,py);
        const chest = !fixture && g.chests.find(c => c.name && px >= c.x-8 && px < c.x+8 && py >= c.y-16 && py < c.y);
        if (fixture || chest) {
          const label=chest ? chest.name : fixture.item==='sign' ? fixture.text :
            fixture.item==='pump' ? 'ПКМ · Пуск / стоп    Shift · Реверс' :
            (fixture.amount?itemName(bucketOf(fixture.liquid)):'Пусто')+' · '+fixture.amount+' / 8';
          const margin=chest ? 60 : fixture.item==='sign' ? 100 : 110;
          const x=limit((chest ? chest.x : fixture.x+8)-cam,margin,width-margin);
          const y=max(chest ? chest.y-30 : fixture.y-15,3-b.offsetY);
          text(b,label,x,y,'fff2c5',.5,1,2);
          hoverLabel={x,y:y+b.offsetY,w:textWidth(label)};
        }
      }
    }
    drawAfflictions(b,h,x,y,t);
    drawRareForeground(b,g,cam);
    drawBreath(b,g,x,y);
    b.offsetY = 0;
    if(options.edges)drawDamageEdges(b,g);
    if (g.respawn > 0) b.shade(0, 0, width, height, '301c40', 0.42);
    overlay(b,app,(layer,sx,sy)=>{
      // Keep the bar above the region title, independent of the enemy's dive.
      if(options.bars && app.mode==='play') {
        const boss=g.miniBoss,cx=Math.floor(layer.w/2);
        drawMiniHealth(layer,boss,cx,7);
        if(boss?.disengaged)text(layer,'Вернись к месту вызова',cx,31,'fff2c5',.5,1,2);
        else if(boss?.phase==='warning' && boss.attack?.hint) {
          text(layer,boss.attack.name,cx,30,'ffce85',.5,1,2);
          text(layer,boss.attack.hint,cx,41,'fff2c5',.5,1,2);
        }
      }
      const top=app.viewTop;
      app.viewTop=(g.h.y+top)*sy-g.h.y;
      if (hoverLabel) {
        hoverLabel.x*=sx;
        hoverLabel.w*=sx;
        hoverLabel.y*=sy;
      }
      hud(layer,g,g.h.x-(g.h.x-cam)*sx,app,hoverLabel);
      app.viewTop=top;
    });
    app.viewTop=-cameraTop;
    return b;
  };
}
