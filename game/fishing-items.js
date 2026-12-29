export const fishingRod='fishingRod';
export const fishingTool=7;

export const catchItems=Object.freeze({common:'fish',rare:'rareFish',legendary:'legendaryFish'});
export const catchModes=Object.freeze([
  Object.freeze({id:'common',name:'Обычный',level:1}),
  Object.freeze({id:'rare',name:'Редкий',level:2}),
  Object.freeze({id:'legendary',name:'Легендарный',level:5}),
]);
export const fishingItems=Object.freeze({
  [fishingRod]:'Удочка',
  [catchItems.common]:'Рыба',
  [catchItems.rare]:'Редкая рыба',
  [catchItems.legendary]:'Легендарная рыба',
});
