import { stationNames } from './workshop.js';

export const isFixture = item => item==='chest' || Object.hasOwn(stationNames,item);
export const houseParts = Object.freeze({
  window:'window', doorBottom:'door', ladder:'ladder', platform:'platform',
  floor:'floor', fence:'fence', gate:'gate', paving:'paving',
  roof:'roof', slopeLeft:'slope', slopeRight:'slope',
});
export const plumbingParts = ['tank','pipe','pump'];
export const furnishings = ['torch','table','shelf','sign','rack','mannequin','bed','teleporter',
  'chair','wardrobe','frame','carpet','curtains','lamp','bench','lantern','campfire','flowerBox','vane'];
export const fluidReactions=new Map([
  ['lava:water','obsidian'], ['honey:water','amberBlock'],
  ['dew:lava','astralGlass'], ['honey:poison','healingResin'],
]);
export const reactionProducts=[...fluidReactions.values()];

export const buildingMaterials = ['sand','gravel','wood','ice','snow',...reactionProducts];
export const fluidTypes = ['water','lava','honey','poison','dew'];
export const buckets = ['bucket',...fluidTypes.map(t=>t+'Bucket')];

export const placementTool = 8;
const items = new Set(['dirt','stone','wall','paint',...Object.values(houseParts),
  ...buildingMaterials,...plumbingParts,...furnishings,...buckets]);
export const isPlacementMaterial = item => items.has(item) || isFixture(item);
export const canInstall = item => isPlacementMaterial(item) && !buckets.includes(item);
export const hasLayers = item => ['dirt','stone','paint'].includes(item);

export function placement(item, app) {
  const material = item==='door' ? 'doorBottom' :
    item==='slope' ? (app.slope ?? 'slopeLeft') : item;
  const layer = item==='wall' ? 'back' : hasLayers(item) ? app.blockLayer : 'front';
  const finish = item==='paint' ? app.finish ?? {color:'teal',texture:'brick'} : undefined;
  return {material, layer, finish, place:true};
}
