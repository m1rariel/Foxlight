import { surface } from './art.js';
import { drawHero } from './hero.js';
import { effect } from './effects.js';
import { ancientStrokeGap } from './ancient-combat.js';
import { yesterdayLight } from './ancient-items.js';

const silhouette=surface(112,96);
function echoBody(b,record,cam,t,stroke,age,fade=0) {
  const ix=56,iy=56;
  const x=Math.round(record.x-cam),y=Math.round(record.y);
  if(x+54<0 || x-54>b.w || y+b.offsetY<0 || y+b.offsetY>b.h+55)return;
  silhouette.data.fill(0);
  drawHero(silhouette,{species:record.species,x:record.x,y:record.y,face:stroke?.face??record.face,
    grounded:true,tool:0,stride:0,vx:0,vy:0,seriesWeapon:{item:yesterdayLight},
    action:stroke && {...stroke,t:age,tool:0}},ix,iy,t);
  const phase=Math.floor(t*9);
  for(let v=iy-49;v<iy+29;v++)for(let u=6;u<106;u++) {
    if(!silhouette.data[v*silhouette.w+u] || (u+v+phase)%4<fade)continue;
    b.p(x+u-ix,y+v-iy,(u+2*v+phase)%6<2 ? 'e6fbce' : '6bbaac');
  }
  b.r(x-8,y+1,16,1,'84d9cd');
}

export function drawAncient(b,g,cam,scene=g,yOffset=0) {
  const state=scene.ancient;
  if(!state)return;
  const oldOffset=b.offsetY;
  b.offsetY+=yOffset;
  try {
    drawRelics(b,state,cam,g.t);
  } finally {
    b.offsetY=oldOffset;
  }
}

function drawRelics(b,state,cam,t) {
  if(state.echo)echoBody(b,state.echo,cam,t);
  if(state.replay) {
    const {at,strokes}=state.replay;
    const i=Math.min(2,Math.floor((t-at)/ancientStrokeGap));
    const age=t-at-i*ancientStrokeGap, stroke=strokes[i];
    echoBody(b,state.replay,cam,t,stroke,age,i===2 ? Math.max(0,Math.floor((age-.18)*18)) : 0);
    if(age>=.06)effect(b,'slash',state.replay.x-cam,state.replay.y+5,age-.06,stroke.face);
  }
}
