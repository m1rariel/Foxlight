// One unit of attack power is a starter sword strike. Resolve in HP before armor.
export const strikeHP=10;
const metalDamage=[14,19,25,32,40];
export const weaponHP=(tier,kind)=>metalDamage[tier]*(kind==='dagger'?.8:1);
export const specialDamage=Object.freeze({yesterdayLight:32,dawnThread:40,hollowStar:25,fangBlade:25});

// #208. Baseline pools calibrated against full combos with the stage weapon.
// Separate pools for enemies with shells, vulnerability windows or a second phase.
export const enemyPools=Object.freeze({
  slime:30, hedgehog:32, wasp:25, boar:70, magpie:21, stump:46,
  frog:54, leech:52, heron:52, crab:140, dragonfly:52, doll:86,
  amanita:108, snail:308, jelly:100, mantis:168, mole:108, puffball:108,
  mimic:756, scorpion:180, cobra:120, vulture:115, scarab:252, hound:180,
  ibex:416, owl:160, golem:325, leopard:256, bat:125, centipede:300,
});
// Late species use the deep alloy blade and their original hit budgets.
export const lateUnit={crystal:44,depths:46,sky:48};
const miniPools={valley:150,jungle:224,mushroom:400,desert:450,frost:576,crystal:760,depths:800,sky:880};
export const miniHP=zone=>miniPools[zone]??miniPools.valley;
