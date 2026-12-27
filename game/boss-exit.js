// A defeated body is removed immediately by combat. Retain only its final
// pose for the renderer, scoped to this encounter and never to the save.
const endings=new WeakMap();

export function rememberDefeat(scene,actor,now) {
  endings.set(scene,{pose:{...actor,hurt:0},start:now});
}

export function defeatPose(scene,now) {
  const entry=endings.get(scene);
  if(!entry)return;
  const age=now-entry.start;
  if(age>=0 && age<.8)return {pose:entry.pose,age,start:entry.start};
}
