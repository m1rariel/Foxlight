import { bloodMoonBladeChance } from './rare-event.js';
import { heroNumber } from './combat-numbers.js';
import { nextFang, isFang, fangBonus } from './fang.js';
import { copyStack } from './backpack.js';
import { healthLimit } from './vitals.js';
import { mimicItems } from './gear.js';

const treasures=Object.keys(mimicItems);

// Use the saved combat stream, independent of animation particles and terrain.
export function combatRoll(g) {
  g.combatSeed=(Math.imul(g.combatSeed,1664525)+1013904223)>>>0;
  return g.combatSeed/4294967296;
}

export function mimicDrop(g,x,y) {
  const treasure=treasures[Math.floor(combatRoll(g)*treasures.length)];
  const amount=15+Math.floor(combatRoll(g)*16);
  if(treasure==='fangBlade')return {x,y,vy:0,treasure,fang:nextFang(g),amount};
  if(bloodMoonBladeChance(g,treasures.length)){
    const preview={mapSpec:g.mapSpec,fangCount:g.fangCount};
    const fang=nextFang(preview);
    if(fang.rarity>=2){
      g.fangCount=preview.fangCount;
      return {x,y,vy:0,treasure:'fangBlade',fang,amount};
    }
  }
  return {x,y,vy:0,treasure,amount};
}

const rewards={
  valley:[[1,2],[3,4]], jungle:[[2,3],[4,6]], mushroom:[[3,5],[6,8]],
  desert:[[4,7],[8,12]], frost:[[6,10],[12,16]],
};

export function coinReward(g,m,heavy) {
  const ranges=Object.hasOwn(rewards,m.zone)?rewards[m.zone]:rewards.valley;
  const [low,high]=ranges[heavy?1:0];
  const factor=m.modifiers?.length===2?5:m.modifiers?.length===1?3:1;
  return factor*(low+Math.floor(combatRoll(g)*(high-low+1)));
}

// The item and the coins may have been collected separately.
export function savedTreasure({treasure,amount,coin,fang}) {
  return {
    ...(treasures.includes(treasure) && {treasure}),
    ...(treasure==='fangBlade' && isFang(fang) && {fang:copyStack(fang)}),
    ...(coin!==false && Number.isInteger(amount) && (treasure===undefined ? amount>=1 && amount<=80 : amount>=15 && amount<=30) && {amount}),
  };
}

export function enemyCoins(g,base) {
  let total=base;
  if(g.h?.greedRing) {
    const fifths=(g.coinFifths??0)+base;
    total+=Math.floor(fifths/5);
    g.coinFifths=fifths%5;
  }
  const paid=Math.min(total,Number.MAX_SAFE_INTEGER-g.coins);
  g.coins+=paid;
  return paid;
}

export function hungerHeal(h) {
  if(h.fangTier!==4 || h.hp<=0 || h.hungerCooldown || h.hp>=healthLimit(h))return 0;
  const gain=Math.min(5,healthLimit(h)-h.hp);
  h.hp+=gain;
  h.hungerCooldown=3;
  return gain;
}

export function victoryHeal(g) {
  const h=g.h;
  if(!h.mimicNecklace || h.hp<=0 || combatRoll(g)>=.1)return 0;
  const gain=Math.min(10,healthLimit(h)-h.hp);
  h.hp+=gain;
  heroNumber(g,gain,'heal');
  return gain;
}

// The apex height is proportional to the square of the launch speed.
export const jumpVelocity=(h,vy)=>h?.springBoots ? vy*Math.sqrt(1.15) : vy;
export const gloveRate=h=>(h?.goldGlove ? 1.1 : 1)*(fangBonus(h,'attack')?1.05:1);
