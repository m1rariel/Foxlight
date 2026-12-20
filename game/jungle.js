import { pal, random, surface } from './art.js';
import { tuft, tendril } from './valley.js';
import { hash } from './strata.js';

const emerald = pal('13283a 153843 13504c 156350 218058 409959 6ebb59 aada67 e6e885');
const lagoon = pal('17263e 163449 134451 115960 11736a 1c906c 45b978 81d87b d3f294');
const bark = pal('221d36 39263e 593345 804349 af6345 e49550');
const groundCover = new Map();
const distance = pal('152c41 15334a 193f50 184858 1c555b 206260 2a7066 3a816a 589575');

// Broad leaves behind the path break up the pine line without adding trunks.
export function thicket(b,rng,variant) {
  const y=244;
  for(let i=0;i<5;i++) {
    const x=70+i*28, h=rng(14,32)+(i===2?variant%4*10:0);
    b.oval(x,y-7,30,h,distance[0]);
    tuft(b,x,y-h+3,23,13,distance,i%3,rng);
    for (const dir of [-1,1])
      frond(b,x,y-h+4,dir*rng(17,30),rng(-21,9),9,7,distance);
  }
}

// The two faces of a leaf follow the same arched rib.
function frond(b, x, y, dx, dy, rise, length, colors) {
  const count = Math.ceil(Math.abs(dx));
  const dir = Math.sign(dx);
  for (let i=0;i<=count;i++) {
    const t=i/count, px=x+dx*t, py=y+dy*t-4*rise*t*(1-t);
    const cut = i%7===2 || i%11===5;
    const blade = length*Math.sin(Math.PI*t)**.7*(cut ? .48 : 1);
    const edge = px+dir*blade*.4;
    b.line(px,py,edge,py+blade+1,colors[1],2);
    b.line(px,py,edge,py+blade*.8,colors[cut?3:4],2);
    b.line(px,py,px,py-blade*.42,colors[cut?4:6],2);
    b.r(px,py,1,2,colors[7]);
  }
}

function flower(b,x,y,coral) {
  const petals=coral?'ff7044':'ef5896';
  b.oval(x,y+1,3,2,'64274e');
  for(const s of [-1,1]) {
    b.r(x+s*2-1,y-2,3,3,petals);
    b.p(x+s*3,y-2,'ffbc82');
  }
  b.r(x-1,y-3,2,6,petals);
  b.r(x-1,y-1,3,2,'ffda64');
  b.p(x,y-1,'fff4ac');
}

function trunk(b,x,y,h,sway,palm) {
  for(let i=0;i<=h;i++) {
    const t=i/h, u=x+sway*t*t+Math.sin(t*5)*3;
    const r=(palm?5:9)*(1-.62*t)+Math.max(0,10-i)*.54;
    b.r(u-r-1,y-i,2*r+3,1,bark[0]);
    b.r(u-r+1,y-i,2*r,1,bark[1]);
    for(let j=0;j<4;j++) {
      const shift=Math.sin(i*.15+j)*r*.16;
      b.r(u+(.32*j-.32)*r+shift,y-i,Math.max(1,r*.29),1,bark[2+j%3]);
    }
    if(palm && i%9<2) b.r(u-r,y-i,r*2,1,bark[2]);
    if(i%13<6) b.p(u+r-1,y-i,bark[4]);
  }
}

export function jungleTree(b,rng,variant) {
  const x=128, y=244, palm=variant%3===0, wide=variant%3===1;
  const colors=variant%2 ? emerald : lagoon;
  const h=Math.round(palm?rng(75,116):wide?rng(84,108):rng(111,145));
  const sway=rng(-19,19), top=y-h, crown=x+sway-3;
  trunk(b,x,y,h,sway,palm);
  if(palm) {
    for(let i=3;i>=0;i--) for(const dir of [-1,1])
      frond(b,crown,top,dir*rng(47,69)*(1-i*.16),rng(17,45)-i*18,rng(13,22),14,colors);
    for(const dir of [-1,1]) {
      frond(b,crown,top,dir*rng(17,33),rng(12,26),10,10,colors);
      frond(b,crown,top,dir*rng(10,20),rng(-38,-26),6,7,colors);
    }
    for(let i=0;i<5;i++) {
      const u=crown+rng(-6,6), v=top+rng(1,7);
      b.oval(u,v,3,4,'5e343e');
      b.oval(u+1,v-1,2,3,'b4613d');
      b.p(u+2,v-2,'f3b35a');
    }
  } else {
    const crowns=[];
    for(let i=0;i<5;i++) {
      const dir=i%2?1:-1, reach=wide?46:32;
      const u=crown+dir*(reach-i*5+rng(-6,6)), v=top+(4-i)*(wide?6:11)+rng(-5,5);
      const fork=x+sway*.37, mid=y-h*.6;
      for(let j=0;j<3;j++) {
        b.line(fork,mid,u-dir*9,v+14,bark[j],8-j*3);
        b.line(u-dir*9,v+14,u,v,bark[j],6-j*2);
      }
      if(i<2 && rng()<.75) tendril(b,u,v+5,rng(29,48),rng,colors);
      crowns.push([u,v]);
    }
    for(const [i,[u,v]] of crowns.entries())
      tuft(b,u,v,wide?24:19,wide?12:15,colors,Math.min(3,i),rng);
    tuft(b,crown,top-5,25,15,colors,3,rng);
    if(variant%4===1) for(const [u,v] of crowns)
      for(let i=0;i<3;i++) flower(b,u+rng(-12,12),v+rng(-7,1),true);
  }
  for(const dir of [-1,1]) {
    b.line(x,y-15,x+dir*14,y,bark[0],5);
    b.line(x,y-15,x+dir*14,y,bark[3],2);
    frond(b,x,y-2,dir*18,-5,9,5,colors);
  }
}

// Individual anchors keep the low plants rooted on steps.
export function understory(b,g,cam,index,step) {
  for(let i=0;i<3;i++) {
    const n=hash(g.mapSpec.seed,index,i+31);
    if(n%5===0) continue;
    const x=index*step+i*36+n%25;
    if(g.map.biomeAt(x-24,0)!=='jungle' || g.map.biomeAt(x+24,0)!=='jungle') continue;
    const variant=(n>>>8)%32;
    if(!groundCover.has(variant)) {
      const rng=random(variant*173+59), colors=variant%2?emerald:lagoon;
      const plant=surface(48,48);
      if(variant%3===0) tuft(plant,23,43,13,9,colors,1,rng);
      for(const dir of [-1,1]) for(let k=0;k<3;k++) {
        const height = variant%3===1 ? 32 : 14;
        frond(plant,24,46,dir*rng(10,19),-rng(2,height),rng(4,9),rng(4,7),colors);
      }
      if(variant%4<2) for(let j=0;j<1+variant%3;j++) {
        const u=rng(14,35), v=rng(23,39);
        plant.line(24,46,u,v,colors[5]);
        flower(plant,u,v,variant%4===0);
      }
      plant.freezeLayer();
      groundCover.set(variant,plant);
    }
    b.blit(groundCover.get(variant),x-cam-24,g.map.ground(x)-46);
  }
}
