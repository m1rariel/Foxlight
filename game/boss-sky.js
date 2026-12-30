import { Screen, TAU, limit, mix, mod, pal } from './art.js';
import { attackFrame, bossPosition, bossFeet } from './boss-fight.js';
import { defeatPose } from './boss-exit.js';

const {sin,cos,round,PI}=Math;
const smooth=t=>limit(t)**2*(3-2*limit(t));
const swell=t=>t>0 && t<1?sin(PI*t)**2:0;
const clearance=38;

// Zenith, horizon, storm front and light scattered by the atmosphere.
const skies={
  valley:   pal('123038 90ac51 513044 ffc65a'),
  mushroom: pal('251344 8759a7 5c164e ffa6d9'),
  desert:   pal('59324d f5b15a 8b282e ffd477'),
  frost:    pal('162858 4a9cc7 282768 81ffef'),
  jungle:   pal('0f2733 52a969 391c46 ff8976'),
  crystal:  pal('21174d 7068c3 391965 7cfbff'),
  depths:   pal('26172a b44425 500e24 ff993c'),
  sky:      pal('425892 ffd7a6 221342 f7c8ff'),
};

function valley(b,t,p,ink) {
  // Gaps in the canopy open into long shafts of amber sunlight.
  for(let i=0;i<12;i++){
    const x=(i+.5)*b.w/12+14*sin(i*7+t*.4),w=(4+i%4)*(1+p);
    const u=x+54+34*p+12*sin(t*.27),v=b.h*(.54+.34*sin(i*23)**2);
    b.poly(ink(3,.19),x,0,x+w,0,u+w*2,v,u,v);
    b.line(x-4,0,u-4,v,ink(3,.35));
    for(let j=0;j<5;j++){
      const y=8+j*4+10*cos(i*4+j+t*.4);
      b.oval(x-14+j*9,y,15,7,ink(0,.82));
      b.oval(x-5+j*9,y+7,6,2,ink(1,.54));
    }
  }
}

function mushroom(b,t,p,ink) {
  // Bioluminescent veils unfurl from a row of floating caps.
  for(let i=0;i<6;i++){
    const x=b.w*(i+.48)/6+8*sin(i+t*.45),y=43+20*cos(i*4+t*.6);
    const r=18+7*sin(4*i)+10*p;
    for(let j=-4;j<=4;j++){
      const u=x+j*r*.21,h=(32+20*cos(i+j))*(.55+p);
      b.line(u,y,u+6*sin(j+t),y+h*.55,ink(3,.28));
      b.line(u+6*sin(j+t),y+h*.55,u+8*sin(j+t+.8),y+h,ink(3,.18));
    }
    b.oval(x,y,r,r*.49,ink(2,.76));
    b.oval(x,y+3,r,r*.28,ink(3,.53));
    b.oval(x,y+5,r*.88,r*.17,ink(0,.74));
    for(let j=-2;j<=2;j++)b.oval(x+j*r*.32,y-r*.29+j*j,3,2,ink(3,.69));
  }
}

function desert(b,t,p,ink) {
  // Follow the sun already painted behind the pyramids.
  const x=Math.floor(b.w/2)-71,y=b.h+clearance-126;
  b.oval(x,y,33,33,ink(2,.62));
  b.oval(x-8+8*p,y-4,24+8*p,24+8*p,ink(0,.86));
  for(let i=0;i<32;i++){
    const a=TAU*i/32+t*.09,d=5+(i%4?4:24)*(1+p),u=cos(a),v=sin(a);
    b.poly(ink(3,.58),x+36*u-2*v,y+36*v+2*u,x+(36+d)*u,y+(36+d)*v,x+36*u+2*v,y+36*v-2*u);
  }
  for(let i=0;i<9;i++){
    const u=mod(i*97-t*18-34*p,b.w+180)-90;
    b.oval(u,92+i*6,58+27*sin(i),2+i%3,ink(1,.31));
  }
}

function frost(b,t,p,ink) {
  for(let x=0;x<b.w;x+=3){
    const a=x*.021+t*.68;
    const y=56+17*sin(a)+7*cos(2*a)+21*p;
    const h=(33+14*cos(x*.09)+9*sin(a*3))*(1+p*.55);
    for(let j=0;j<6;j++)
      b.r(x,y-h*(j+1)/6,3,h/6+1,ink(3,.44-j*.07));
    b.r(x,y,3,2,ink(3,.64));
    b.line(x,y+5,x+2,y+5,ink(1,.74));
  }
}

function jungle(b,t,p,ink) {
  // Two flowering crowns push into the room from above.
  for(const d of [-1,1]){
    const x=b.w*(.5+.34*d);
    for(let j=0;j<18;j++){
      const a=PI*(j+.5)/18+.05*sin(j+t);
      const u=cos(a),v=sin(a),r=(j%2?54:91)*(1+.5*p);
      const k=x+u*r*.55,h=v*r*.55;
      const w=j%2?8:13;
      b.poly(ink(j%2?3:0,.74),x,0,k-v*w,h+u*w,x+u*r,v*r,k+v*w,h-u*w);
      b.line(x,0,x+u*r,v*r,ink(j%2?1:3,.44));
      b.oval(x+u*r,v*r,2,3,ink(3,.74));
    }
  }
}

function crystal(b,t,p,ink) {
  const x=b.w*.28,y=66+8*sin(t*.7),r=24+14*p;
  b.poly(ink(1,.64),x-r,y,x,y-r*1.6,x+r,y,x,y+r*1.6);
  b.poly(ink(0,.74),x-r,y,x,y-r*1.6,x,y+r*1.6);
  for(const d of [-1,1]){
    b.line(x,y-r*1.6,x+d*r,y,ink(3,.83));
    b.line(x,y+r*1.6,x+d*r,y,ink(3,.54));
    for(let j=-2;j<=2;j++){
      const h=y+j*(23+10*p)+12*sin(j+t*.45);
      const u=d<0?0:b.w;
      b.poly(ink(j%2?3:1,.32),x,y,u,h-8,u,h+8);
      b.line(x,y,u,h,ink(j%2?1:3,.55));
    }
  }
}

function depths(b,t,p,ink) {
  for(let i=0;i<10;i++){
    let x=b.w*(i+.5)/10,y=0;
    for(let j=0;j<7;j++){
      const u=x+11*sin(i*17+j*4),v=y+(8+5*cos(i))*(1+.7*p);
      b.line(x,y,u,v,ink(2,.8),7-j);
      b.line(x,y,u,v,ink(3,.87),j<4?2:1);
      if(j%2)b.line(x,y,x-13,y+11,ink(3,.4));
      x=u;y=v;
    }
    b.line(x,y,x,y+9+7*cos(i+t),ink(1,.7),2);
  }
}

function sky(b,t,p,ink,height) {
  const x=Math.floor(b.w*.7),y=Math.floor(height*.2);
  for(let i=0;i<72;i++){
    const a=TAU*i/72+t*.06,u=cos(a),v=sin(a);
    const r=35+13*cos(8*a-t*.5)+p*(i%3?16:56);
    b.line(x+u*23,y+v*23,x+u*r,y+v*r,ink(3,i%3?.36:.74));
    b.line(x+u*31,y+v*31,x+u*32,y+v*32,ink(1,.68),2);
  }
  for(let i=0;i<4;i++){
    const a=t*.2+i*PI*.5,r=70+30*p;
    b.star(x+r*cos(a),y+r*.6*sin(a),3,ink(3,.8));
  }
}

const scenery={valley,mushroom,desert,frost,jungle,crystal,depths,sky};
let layer;

export function drawBattleSky(b,g,s,cx,floor,flashes=true,particles='high') {
  const id=s.portal.biome,t=g.t,end=!s.boss && defeatPose(s,t);
  const m=s.boss || end?.pose;
  if(!m || !skies[id])return;
  const [zenith,horizon,storm,light]=skies[id];
  const phase=m.phase===2?smooth((m.change??1)*2):0;
  const fade=end?smooth(end.age/.8):0;
  const opacity=(1-fade)*smooth(1-(m.intro??0)/1.4);
  if(!opacity)return;
  const frame=m.arena && !m.intro && !m.mirror?.copy?attackFrame(m):null;
  const wind=frame?(frame.active?1-smooth(frame.progress):smooth(frame.progress)):0;
  const turn=m.phase===2?swell(m.change):0;
  // Ordinary attacks draw the light in. Only a major event can release it
  // in a single coloured pulse. Neither clock depends on the last frame.
  const signature=!!frame?.signature && !m.interrupted;
  const contact=signature && frame.active?swell(frame.progress/.85):0;
  const release=end?swell(end.age/.49):0;
  const pulse=flashes?Math.max(turn,contact,release):0;
  const power=limit(.32*phase+wind*(signature?.71:.34)+.59*turn+.55*fade);
  const upper=mix(zenith,storm,phase),lower=mix(horizon,light,.52*phase);
  const band=Math.ceil(floor/18);
  for(let y=0;y<floor;y+=band){
    const f=y/floor;
    const tint=mix(mix(upper,lower,smooth(f)),zenith,wind*(signature?.51:.24));
    b.shade(0,y,b.w,Math.min(band,floor-y),mix(tint,light,pulse*.48),
      opacity*(.32+.18*phase+.16*power)*(1-.54*f));
  }
  b.shade(0,floor,b.w,b.h-floor,mix(upper,light,.25+.6*pulse),opacity*(.12+.09*power+.09*pulse));

  // Clip the animated motifs well above the actors' feet and hazard markers.
  // The bottom of the room only gets reflected colour.
  const h=floor-clearance;
  if(!layer || layer.w!==b.w || layer.h!==h)layer=new Screen(b.w,h);
  layer.data.fill(0);
  const density=opacity*(.5+.43*power);
  const ink=(i,amount)=>(skies[id][i]&0xffffff)|(round(255*amount*density)<<24);
  scenery[id](layer,t,power,ink,b.h);
  if(particles!=='off'){
    for(let i=0;i<(particles==='low'?13:42);i++){
      const u=mod(61*i+sin(i+t)*7-t*9,b.w);
      const v=mod(i*41+t*(id==='depths'||id==='mushroom'?-18:21),h);
      layer.line(u,v,u-2,v+(id==='jungle'?8:2),ink(3,.7));
    }
  }
  b.blit(layer);
  if(pulse>0 && !m.field?.burrow)b.glow(cx+bossPosition(m),floor+bossFeet(m)-75,112,light,.34*pulse*opacity);
}
