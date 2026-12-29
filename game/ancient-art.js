import { surface } from './art.js';
import { drawHero } from './hero.js';
import { effect } from './effects.js';
import { ancientAnimationTime, ancientStrokeGap } from './ancient-combat.js';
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

function line(b,a,z,cam,col,width=1) {
  b.line(a.x-cam,a.y,z.x-cam,z.y,col,width);
}
function beads(b,a,z,cam,t,col,big=false) {
  const length=Math.hypot(z.x-a.x,z.y-a.y);
  if(!length)return;
  for(let p=(t*28)%12;p<=length;p+=12) {
    const f=p/length;
    b.r(a.x-cam+(z.x-a.x)*f,a.y+(z.y-a.y)*f,big?3:2,big?3:1,col);
  }
}
function sigil(b,mark,cam,t,large=false) {
  const x=mark.x-cam,y=mark.y-16,r=(large?9:6)+Math.round(2*Math.sin(t*8));
  b.glow(x,y,18,'bf92ee',.28);
  b.star(x,y,r,'d6a8f7');
  b.oval(x,y,3,3,'403563');
  b.p(x+1,y-1,'fff0ce');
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
  if(state.mark)b.star(state.mark.x-cam,state.mark.y,4,'ffda93');
  if(state.thread) {
    const {a,b:z}=state.thread;
    line(b,a,z,cam,'a77068',3);
    line(b,a,z,cam,'f0a067');
    beads(b,a,z,cam,t,'fff2a9');
    for(const p of [a,z])b.star(p.x-cam,p.y,4,'ffe8a2');
  }
  if(state.bridge) {
    const {a,b:z,at}=state.bridge;
    const age=t-at;
    line(b,a,z,cam,'92576f',4);
    line(b,a,z,cam,'ffd490');
    beads(b,a,z,cam,t,'fff3bf');
    if(age<ancientAnimationTime)beads(b,{x:a.x,y:a.y-6*(1-age/ancientAnimationTime)},
      {x:z.x,y:z.y-6*(1-age/ancientAnimationTime)},cam,t,'fff9d5',true);
  }
  if(state.burst) {
    const {a,b:z,at}=state.burst, progress=(t-at)/ancientAnimationTime;
    line(b,a,z,cam,progress<.28?'fff6b8':'d88d7e',Math.max(1,Math.round(7*(1-progress))));
    const flare=9*progress;
    beads(b,{x:a.x,y:a.y-flare},{x:z.x,y:z.y-flare},cam,t,'ffd295',true);
    beads(b,{x:a.x,y:a.y+flare},{x:z.x,y:z.y+flare},cam,t,'f9a472');
  }
  if(state.imprint)sigil(b,state.imprint,cam,t);
  if(state.swap) {
    const {from,to,at}=state.swap;
    const a={x:from.x,y:from.y-16},z={x:to.x,y:to.y-16};
    if(t-at<.2)line(b,a,z,cam,'a78cda',2);
    beads(b,a,z,cam,t,'f2ceff',true);
    sigil(b,from,cam,t,true);
    sigil(b,to,cam,t);
  }
}
