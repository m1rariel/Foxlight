import { settleResidents } from './residents.js';
import { blocked } from './terrain.js';

export const scarfColors = Object.freeze({
  crimson: { name: 'Малиновый', palette: ['be385f', 'ff8faf', '862749'] },
  blue: { name: 'Лазурный', palette: ['3882c9', '87dbff', '285485'] },
  green: { name: 'Мятный', palette: ['388e6b', '91f0c4', '265f4d'] },
});

const validScarf = color => typeof color === 'string' && Object.hasOwn(scarfColors,color);
export const scarfPalette = color => validScarf(color) ? scarfColors[color].palette : undefined;

export function canVisitTailor(g) {
  const site=g.recipeSites?.tailor;
  return !!site && !g.expedition && !g.respawn && !g.noclip && g.h.hp>0 &&
    Math.abs(g.h.x-site.x)<=16 && Math.abs(g.h.y-site.y)<=12 && !blocked(g,site.x,site.y,4,12);
}

export function tailorTarget(g,candidate) {
  if (!canVisitTailor(g)) return;
  const {x,y}=g.recipeSites.tailor;
  candidate('tailor',x,y,16,{label:'Поговорить с портным'},3);
}

export function restoreScarf(g,save) {
  const color=save?.tailor?.gift;
  if (!validScarf(color)) return;
  g.scarfGift=color;
  if (save.tailor.worn===true) g.h.cosmeticScarf=color;
}

export function scarfDelta(g) {
  if (g.scarfGift) return {tailor:{gift:g.scarfGift,worn:g.h.cosmeticScarf===g.scarfGift}};
  return {};
}

export function editScarf(g,app,action,color) {
  if (action==='claim' && !g.scarfGift && validScarf(color) && canVisitTailor(g)) {
    g.scarfGift=color;
    g.h.cosmeticScarf=color;
    const moved=settleResidents(g);
    if(moved) {
      g.toast='Шарф надет'+moved;
      g.toastTime=3;
    }
  } else if (action==='toggle' && g.scarfGift) {
    if (g.h.cosmeticScarf) delete g.h.cosmeticScarf;
    else g.h.cosmeticScarf=g.scarfGift;
  } else return false;
  app.packHint=g.h.cosmeticScarf ? 'Шарф надет' : 'Шарф снят';
  delete app.properties;
  return true;
}
