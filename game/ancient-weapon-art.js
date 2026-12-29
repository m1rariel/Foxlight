import { dawnThread, hollowStar, yesterdayLight } from './ancient-items.js';

export function drawAncientIcon(b,item,x,y) {
  drawAncientWeapon(b,item,x-3,y+3,-Math.PI/4,.54);
}

export function drawAncientWeapon(b,item,x,y,angle,scale=1) {
  const dx=Math.cos(angle)*scale,dy=Math.sin(angle)*scale;
  const point=(along,across=0)=>[x+dx*along-dy*across,y+dy*along+dx*across];
  function paintLine([x1,y1],[x2,y2],color,width=1) {
    const steps=Math.max(1,Math.abs(Math.round(x2)-Math.round(x1)),Math.abs(Math.round(y2)-Math.round(y1)));
    const half=Math.floor(width/2);
    for(let i=0;i<=steps;i++) {
      const u=x1+(x2-x1)*i/steps,v=y1+(y2-y1)*i/steps;
      if(width===1)b.p(u,v,color);
      else b.r(u-half,v-half,width,width,color);
    }
  }
  const line=(p,q,color,width)=>paintLine(p,q,color,Math.max(1,Math.round(width*scale)));
  function star([u,v],radius,color) {
    paintLine([u-radius+1,v],[u+radius-1,v],color);
    paintLine([u,v-radius],[u,v+radius],color);
    if(radius>2)b.r(u-1,v-1,3,3,color);
  }
  const dark='382341';
  if(item===yesterdayLight) {
    line(point(-5),point(22),dark,5);
    line(point(2),point(22),'a5f7df',3);
    line(point(4,-1),point(21,-1),'fffee1',1);
    line(point(1,-4),point(1,4),'de9ef2',2);
    star(point(22),Math.max(1,Math.round(2*scale)),'fff4b7');
  } else if(item===dawnThread) {
    line(point(-5),point(21),dark,4);
    line(point(2),point(20),'f39b69',2);
    line(point(4,-2),point(18,-2),'ffdb86',1);
    line(point(2),point(4,-2),'fff5ba',1);
    line(point(18,-2),point(21),'fff5ba',1);
    b.p(...point(8,-2),'fff4b7');
    b.p(...point(16,-2),'fff4b7');
  } else if(item===hollowStar) {
    line(point(-9),point(17),dark,4);
    line(point(-7),point(15),'ab87e2',2);
    const p=point(19), r=Math.max(2,Math.round(5*scale));
    star(p,r,'dfa9ff');
    b.r(p[0]-1,p[1]-1,3,3,'3a285b');
    b.p(...point(20,-1),'fff4cc');
  }
}
