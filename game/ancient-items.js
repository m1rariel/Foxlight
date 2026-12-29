export const yesterdayLight='yesterdayLight';
export const dawnThread='dawnThread';
export const hollowStar='hollowStar';

const mainHand=Object.freeze(['mainHand']);
export const ancientItems=Object.freeze({
  [yesterdayLight]:Object.freeze({item:yesterdayLight,kind:'sword',name:'Вчерашний свет',tool:0,slots:mainHand,
    effect:'Третий удар · запись / G · повтор'}),
  [dawnThread]:Object.freeze({item:dawnThread,kind:'sword',name:'Нить рассвета',tool:0,slots:mainHand,
    effect:'Два попадания · нить / F · мост / G · взрыв'}),
  [hollowStar]:Object.freeze({item:hollowStar,kind:'staff',name:'Полая звезда',tool:0,slots:mainHand,
    effect:'Заклинание · отпечаток / F · обмен'}),
});

export const ancientItem=id=>typeof id==='string' && Object.hasOwn(ancientItems,id) ? ancientItems[id] : undefined;

export function isAncient(stack) {
  return !!ancientItem(stack?.item) && stack.count===1 && stack.rarity===6 &&
    typeof stack.instanceId==='string' && !!stack.instanceId.trim() && stack.instanceId.length<=96;
}

export const activeAncient=h=>h.tool===0 && !h.offHandTool ? ancientItem(h.seriesWeapon?.item)?.item : undefined;
