import { text } from './type.js';
import { itemName } from './inventory.js';
import { RARITIES } from './rarity.js';
import { stationNames } from './workshop.js';
import { capacityDescription, gearEnhancements, isGearInstance, upgradeDescription } from './gear-limits.js';
import { gearOperations, gearUpgradePlan } from './gear-upgrade.js';

export function drawGearUpgrade(b,g,app,button,panel) {
  const p=app.properties, operation=gearOperations[p.key], stack=g.pack.cells[p.slot];
  const w=432,h=205,x=Math.floor((b.w-w)/2),y=Math.floor((b.h-h)/2);
  panel(b,x,y,w,h);
  const label=(value,u,v,ink='fff1c8')=>text(b,value,x+u,y+v,ink);
  function action(id,title,u,v,size) {
    const ink=button(b,app,'property:'+id,x+u,y+v,size,22);
    text(b,title,x+u+size/2,y+v+7,ink,.5);
  }
  label(operation.label,16,16,'ffcb62');
  action('cancel','Назад',340,9,76);
  const plan=gearUpgradePlan(g,p);
  if (isGearInstance(stack) && stack.instanceId===p.instanceId) {
    const status=c=>'Улучшение '+upgradeDescription(c);
    label(itemName(stack.item)+' · '+RARITIES[stack.rarity].name,16,43);
    label('Сейчас',16,66,'ffcb62');
    label(status(stack),16,82);
    label(capacityDescription(stack),16,96);
    if (plan.preview) {
      label('После',223,66,'a4e6cc');
      label(status(plan.preview),223,82);
      label(capacityDescription(plan.preview),223,96);
    }
    const before=gearEnhancements(stack)[p.key];
    const after=plan.preview ? '  >  +'+gearEnhancements(plan.preview)[p.key] : '';
    label(operation.effect+'  +'+before+after,16,120,'a4e6cc');
  }
  const costs=Object.entries(operation.costs).map(([item,count])=>itemName(item)+' ×'+count);
  label('Цена · '+costs.join(' + ')+' · '+stationNames[operation.station],16,140);
  if (plan.error) label(plan.error,16,160,'ffab91');
  else action('gear-confirm','Подтвердить',264,172,152);
}
