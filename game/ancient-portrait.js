import { dawnThread, hollowStar } from './ancient-items.js';
import { mix } from './art.js';

// The inspection painting uses its own proportions. Coordinates run from
// pommel to point along the blade, with the origin at the guard.
export function drawAncientPortrait(b,item,cx,cy,t=0,particles='high') {
  const dawn=item===dawnThread, staff=item===hollowStar;
  const light=staff?'e3b4ff':dawn?'ffb660':'80ffe5';
  const low=staff?'422856':dawn?'5f2836':'164154';
  const dark='100f21', gold='ebb15e', shine='fff1b1', bronze='995134';
  const x=cx-22,y=cy+17;
  const at=(u,v)=>[x+.8*u+.6*v,y-.6*u+.8*v];
  function shape(color,...pts) {
    for(let i=0;i<pts.length;i+=2)[pts[i],pts[i+1]]=at(pts[i],pts[i+1]);
    b.poly(color,...pts);
  }
  const line=(u,v,a,z,color,w=1)=>b.line(...at(u,v),...at(a,z),color,w);
  function jewel(u,v,r) {
    for(const [size,col] of [[r+2,dark],[r+1,gold],[r,low],[r-2,dawn?'ff4156':light]])
      shape(col,u-size,v,u,v-size,u+size,v,u,v+size);
    shape('fffde7',u-r+2,v,u,v-r+2,u+1,v);
    b.p(...at(u+1,v+2),shine);
  }

  // Orbital engraving behind the weapon, broken by the cardinal settings.
  b.r(cx-79,cy-57,159,115,'121122');
  for(let i=11;i>0;i--)b.oval(cx,cy,6*i,5*i-2,mix('121122',low,(12-i)/12));
  for(let i=0;i<320;i++) {
    const a=i*Math.PI/160,dx=Math.cos(a),dy=Math.sin(a);
    if(i%80<4 || i%80>76)continue;
    b.p(cx+47*dx,cy+47*dy,'745644');
    if(i%5===0)b.line(cx+50*dx,cy+50*dy,cx+dx*(i%20?51:54),cy+dy*(i%20?51:54),'94714e');
    if(i%40<27)b.p(cx+43*dx,cy+43*dy,mix(low,light,.26));
  }
  for(const side of [-1,1]) {
    const u=cx+side*47;
    b.poly(gold,u-3,cy,u,cy-5,u+3,cy,u,cy+5);
    b.r(u-1,cy-1,3,3,low);
  }
  const count=particles==='off'?0:particles==='low'?9:27;
  for(let i=0;i<count;i++) {
    const u=cx+(i*83%143)-71,v=cy+(i*i*13%97)-48;
    b.p(u,v,mix(low,light,.44+.34*Math.sin(t*2+i)));
  }
  b.glow(cx,cy,39,light,.16);
  // Wrapped grip, collars and lantern pommel.
  line(-33,0,staff?72:5,0,dark,8);
  line(-32,0,staff?72:5,0,staff?'9067aa':'673951',5);
  line(-32,-2,staff?72:5,-2,staff?'f6d3ff':'bd7380');
  for(let i=-28;i<-5;i+=4)line(i,-2,i+2,2,'301b34',2);
  for(const i of [-30,-26,-6])line(i,-3,i,3,gold,2);
  jewel(-34,0,5);

  if(staff) {
    for(const s of [-1,1]) {
      shape('9c68ca',55,0,78,s*17,73,s*6,91,0,74,s*11);
      line(56,0,78,s*17,'f5cbff',2);
      line(78,s*17,73,s*6,gold);
    }
    jewel(74,0,7);
    b.star(...at(91,0),4,shine);
  } else if(dawn) {
    // Swept sabre. Two planes meet along an incandescent hollow fuller.
    shape(dark,0,-8,30,-5,59,-4,78,-7,91,-12,82,0,67,6,43,9,0,8);
    shape('b3384c',1,-6,32,-4,61,-3,89,-10,80,0,59,6,1,7);
    shape('ff7540',4,0,36,2,68,-1,89,-10,79,0,55,5,4,7);
    shape('ffcc63',4,5,42,6,67,2,89,-10,79,1,65,5,43,8,4,7);
    shape('ffe698',5,-6,46,-3,24,-1,12,-2);
    line(45,8,67,4,shine);line(67,4,88,-9,shine);
    shape('731c40',9,-3,55,0,23,2);
    for(const s of [-1,1]) {
      shape(bronze,-6,0,-3,s*13,10,s*21,23,s*19,6,s*12,15,s*9,2,s*5);
      shape(gold,-4,0,-1,s*12,10,s*19,22,s*19,2,s*12,10,s*9,0,s*6);
      line(-1,s*11,10,s*19,shine);
    }
    // A single thread loops behind the tip and crosses the blade twice.
    for(let i=0;i<=105;i++) {
      const u=i-15,v=12*Math.sin(i*.082)-i*.09;
      if(u>33 && u<49)continue;
      b.p(...at(u,v),shine);
      if(count && (i+Math.floor(t*22))%36===0)b.star(...at(u,v),2,'fffde1');
    }
  } else {
    shape(dark,0,-10,14,-12,19,-8,70,-7,96,0,70,7,19,8,14,12,0,10);
    shape('418ba4',1,-9,14,-10,20,-7,70,-6,94,0,70,6,20,7,14,10,1,9);
    shape('98ebdc',2,0,14,-10,20,-7,70,-6,94,0);
    shape('ecfff0',14,-10,20,-7,70,-6,94,0,68,-3,22,-4);
    shape('205079',6,0,22,-4,71,0,22,4);
    shape('55cdbd',21,5,69,3,94,0,70,6,20,7);
    line(22,0,80,0,light);
    for(const u of [25,35,45]) {
      line(u,-3,u+4,0,shine);line(u+4,0,u,3,shine);
    }
    for(const s of [-1,1]) {
      shape(dark,-7,0,-5,15*s,2,23*s,15,26*s,6,17*s,12,10*s,4,6*s);
      shape('7861a2',-5,0,-3,15*s,3,22*s,13,25*s,3,16*s,10,10*s,2,6*s);
      shape('f5b657',-4,2*s,1,15*s,13,25*s,3,21*s,-3,14*s);
      line(-3,14*s,3,21*s,shine);line(3,21*s,13,25*s,gold);
      line(1,7*s,13,10*s,gold,2);line(13,10*s,22,6*s,shine);
    }
  }
  jewel(0,0,8);
  b.glow(x,y,14,light,.26);
  const flash=Math.max(0,Math.sin(t*2.7));
  const [u,v]=at(staff?74:dawn?67:69,staff?-5:dawn?4:-6);
  b.glow(u,v,10,light,.35+.25*flash);
  b.star(u,v,2+Math.round(3*flash),'fffde9');
}
