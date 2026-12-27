// Original boss portraits, painted on a two-pixel grid. All positions are
// relative to the feet; the arena and actors remain independent of combat.
import { floor, round, sin, limit } from './art.js';

const ink = '201d30';
const realms = {
  valley: ['253c42','416354','679066','314343','7e9367'],
  mushroom: ['211f3b','393655','665076','352e49','9e7bab'],
  desert: ['47354a','86604e','c18c63','614751','dfba7f'],
  frost: ['26384f','405773','7290a4','3c4c68','c5e2e8'],
  jungle: ['182f35','2b4f43','46784d','243c38','81a36b'],
  depths: ['241e2d','42313c','6b484a','332935','976451'],
  sky: ['8cbbcf','b0d3d2','d7e4ce','586d8e','faf0bd'],
};

function painter(b, x, y, flash, ghost) {
  const color = c => flash ? 'fff4dc' : ghost ? ({[ink]:'45365d'}[c] ?? '947ab5') : c;
  const r = (u,v,w,h,c) => b.r(x+round(u)*2,y+round(v)*2,round(w)*2,round(h)*2,color(c));
  const line = (u,v,a,z,c,size=1) => b.line(x+round(u)*2,y+round(v)*2,x+round(a)*2,y+round(z)*2,color(c),size*2);
  const oval = (u,v,w,h,c) => b.oval(x+round(u)*2,y+round(v)*2,round(w)*2,round(h)*2,color(c));
  const stone = (u,v,w,h,c,light,shadow) => {
    r(u,v,w,h,ink); r(u+1,v+1,w-2,h-2,c);
    r(u+1,v+1,w-3,1,light); r(u+w-2,v+2,1,h-3,shadow);
  };
  return {r,line,oval,stone};
}

function roots(p,t,phase,appear) {
  const {r,line,stone} = p, sway = round(sin(t*(phase===2?4:2))*2);
  // A hollow ancient tree: crown, crooked shoulder, hanging root fingers.
  for (const side of [-1,1]) {
    line(side*5,-8,side*11,-1,'352b30',5);
    line(side*5,-8,side*11,-1,'82604b',3);
    line(side*11,-1,side*15,0,'b49465');
  }
  stone(-9,-26,18,21,'76543e','c3a071','4d3b35');
  r(-6,-23,2,15,'aa8056'); r(4,-22,2,13,'4f3d32');
  r(-5,-24,8,3,'ac9660');
  line(-8,-23,-13,-19+sway,'382e30',5);
  line(-13,-19+sway,-16,-11+sway,'8f6b48',4);
  for (let i=0;i<3;i++) line(-17+i*2,-12+sway,-18+i*2,-6+sway,'b59161');
  line(7,-23,13,-28-sway,'49392f',4);
  line(13,-28-sway,17,-27-sway,'a17e51',2);
  stone(-10,-32,13,12,'8d6a45','c2a176','564137');
  r(-11,-28,6,2,'362c32'); r(-10,-28,4,1,phase===2?'fff090':'a9d88a');
  r(-10,-24,4,1,'372c30');
  for (const [u,v] of [[-7,-33],[0,-32],[5,-27]]) {
    line(u,v,u-2,-37+appear*3,'75523b',2);
    line(u-2,-37+appear*3,u-5,-38+appear*3,'96754e');
    r(u-5,-39+appear*3,5,2,phase===2?'c1b65e':'769961');
  }
  if (phase===2) { r(-2,-20,2,9,'d4b66e'); r(-3,-17,4,2,'f8e3a0'); }
  for (let i=0;i<4;i++) r(-7+i*4,-10-i%2,2,2,'54764e');
}

function spores(p,t,phase,appear) {
  const {r,line,oval,stone} = p;
  const pulse = round(sin(t*(phase===2?5:2)));
  // Wide split cap and veiled face, a skirt of separate living gills.
  for (let i=0;i<7;i++) {
    const u=-12+i*4, drift=round(sin(t*3+i)*2);
    line(u,-14,u+drift,-2+Math.abs(i-3),'493952',3);
    line(u,-13,u+drift,-3+Math.abs(i-3),'a797bf');
  }
  stone(-6,-24,13,16,'bda5c5','efd5da','806482');
  r(-9,-21,4,9,'766283'); r(7,-21,4,10,'756083');
  r(-7,-22,6,3,'3b334b'); r(-7,-22,2,1,phase===2?'fff0ae':'e3a9c7');
  r(-8,-18,2,7,'ddd0dc');
  oval(0,-28,17+appear*3,7,ink);
  oval(-1,-29,16+appear*3,6,phase===2?'a14b7a':'66578f');
  r(-14,-28,27,3,'8d6b9c');
  oval(0,-31-pulse,12+appear*2,7,'a96e9f');
  oval(-3,-33-pulse,9,4,'d49bb5');
  for (const [u,v,w] of [[-10,-32,3],[-3,-35,4],[7,-32,3],[11,-28,2]]) {
    r(u,v-pulse,w,2,'f5dfb9'); r(u+1,v+2-pulse,w-1,1,'79547e');
  }
  for (let i=0;i<8;i++) r(-14+i*4,-24,1,3+(i%3),'d1acc3');
  if (phase===2) {
    line(-9,-14,-15,-18+round(sin(t*5)*2),'b58abc',2);
    line(8,-14,15,-18-round(sin(t*5)*2),'b58abc',2);
    r(-3,-15,5,3,'f2c1da');
  }
}

function king(p,t,phase,appear) {
  const {r,line,oval,stone} = p, arm=round(sin(t*3)*(phase===2?4:1));
  // A heavy funerary mask and broken crown above layered funeral wrappings.
  stone(-8,-12,7,12,'917d70','d9bf8b','66505d');
  stone(3,-12,7,12,'ae9674','e8ca94','69505b');
  stone(-11,-26,23,17,'9a775e','dcb889','654858');
  for(let i=0;i<4;i++) { r(-9,-23+i*4,18,1,'e2bc86'); r(-4+i%2*3,-22+i*4,1,3,'644956'); }
  r(0,-25,4,16,'426d75'); r(1,-24,1,12,'a2c6bb');
  stone(-10,-36,18,14,'c9a165','f8db92','96704e');
  r(-11,-32,4,8,'3d6972'); r(6,-32,4,10,'3d6972');
  r(-9,-31,7,2,'38293a'); r(-8,-31,4,1,phase===2?'fff3bf':'74d5d0');
  r(-10,-27,5,1,'65454a'); r(-6,-25,8,2,'3c6971');
  for(let i=0;i<3;i++) stone(-9+i*6,-40-(i===1?2:0),4,6,'b38a50','f7dc91','7b5b47');
  line(-10,-23,-16,-17-arm,'6e5556',4);
  line(-16,-17-arm,-21,-19-arm,'d3b282',3);
  line(11,-24,17,-16+arm,'806352',4);
  line(17,-16+arm,21,-22+arm,'c8a875',3);
  line(21,-4,21,-34-appear*3,'6b4b49',2);
  line(20,-4,20,-34-appear*3,'d9ad61');
  oval(20,-35-appear*3,3,4,'e6bf72'); r(19,-37-appear*3,2,3,'49828a');
  if(phase===2) { r(-3,-36,2,10,'594052'); r(-4,-32,4,1,'fff1bf'); }
}

function devourer(p,t,phase,appear) {
  const {r,line,oval,stone}=p;
  const breath=round(sin(t*(phase===2?4:1.7))*2);
  // A low, broad white beast: hunched back, heavy hooked claws, and a split
  // ice jaw. The mane unfolds as it rises; phase two exposes the blue throat.
  line(8,-18,18,-10,'526982',5);
  line(18,-10,22,-16+breath,'a3c3d0',3);
  oval(3,-22,14,12,ink);oval(2,-23,13,11,'a6c6d0');
  oval(-1,-26,10,9,'e3ece7');
  stone(-8,-15,8,14,'c5d9dc','f3f6e8','7794aa');
  stone(8,-15,8,13,'99bac8','e2e8df','526c8a');
  for(const u of [-9,-5,7,11])line(u,-2,u-2,0,'f3f5e4',2);
  line(-9,-23,-17,-17+breath,'657f98',5);
  stone(-22,-18+breath,11,9,'d3e1df','fff9e7','89a6b6');
  for(let i=0;i<3;i++)line(-22+i*3,-11+breath,-24+i*3,-6+breath,'f6f6df');
  line(8,-25,15,-20-breath,'69849a',5);
  stone(12,-21-breath,9,8,'b2cdd4','eef3e8','708aa1');
  oval(-8,-29,10,10,ink);oval(-9,-30,9,9,'e4eee9');
  r(-19,-31,9,5,'b7d3dc');r(-20,-28,13,5,'33485f');
  r(-19,-28,12,2,phase===2?'76e7fa':'57718a');
  const jaw=phase===2?3+Math.max(0,breath):1;
  r(-18,-24+jaw,12,3,'e1ede5');r(-17,-25+jaw,10,1,'9bbbc8');
  for(const u of [-18,-14,-10])r(u,-28,1,3,'fff8dc');
  r(-17,-33,6,2,'36465c');r(-16,-33,4,1,phase===2?'d6fbff':'91cbe2');
  for(let i=0;i<6;i++) {
    const u=-8+i*4,v=-34+(i%3)*2+appear;
    line(u,v+5,u-3,v-4-appear,'597b95',2);
    line(u,v+4,u-3,v-4-appear,phase===2?'b3f3fa':'e4eeeb');
    r(u-5,v-5-appear,4,2,'f3f6e9');
  }
  if(phase===2) {
    r(-5,-23,3,8,'8adae7');r(-4,-22,1,6,'edffff');
    for(let i=0;i<3;i++)line(i*4,-19+i%2,2+i*4,-14+i%2,'d4f7f6');
  }
}

function heart(p,t,phase,appear) {
  const {r,line,oval,stone} = p, pulse=round(sin(t*(phase===2?6:3))*2);
  // An exposed seed-heart suspended in an asymmetric cage of vines.
  for(let i=0;i<5;i++) {
    const u=-12+i*6;
    line(u,-14,u+round(sin(t*2+i)*3),-2,'254238',3);
    line(u,-14,u+round(sin(t*2+i)*3),-2,'6b9355');
  }
  oval(0,-22,12,13,ink); oval(0,-22,10,12,'345d45');
  oval(-2,-23,7+pulse,-pulse+9,phase===2?'c95871':'b85d77');
  oval(-4,-25,4,5,'f39891');
  r(-3,-29,2,10,'ffd3a7'); r(1,-20,2,5,'7d395b');
  for(let i=0;i<4;i++) {
    const v=-34+i*7;
    line(-10,v,-7,-15+i*3,'a3af64',2);
    line(9,v,6,-13+i*3,'476d43',2);
    r(-13,v-1,7,3,'658a48'); r(-14,v-2,3,2,'b4c77c');
    r(8,v+2,7,3,'31593d');
  }
  line(-9,-26,-17,-25-pulse,'294238',4);
  line(-17,-25-pulse,-20,-16-pulse,'6d9253',2);
  line(9,-28,16,-34-pulse,'294238',4);
  line(16,-34-pulse,18,-25-pulse,'85a05e',2);
  stone(-10,-36,12,8,'638354','b2bc7b','35513d');
  r(-11,-33,5,2,'222f36'); r(-11,-33,3,1,'ffe4a5');
  for(let i=0;i<5;i++) {
    const u=-8+i*4;
    line(u,-35,u-3,-39-appear*2,'4d784b',2);
    r(u-5,-40-appear*2,5,3,phase===2?'d9888d':'bac888');
  }
}

function titan(p,t,phase,appear) {
  const {r,line,stone} = p, shift=round(sin(t*(phase===2?4:1.5)));
  // Uneven slabs, one massive fist, and a furnace split through the chest.
  stone(-11,-12,9,12,'65545a','a18a80','3d3443');
  stone(3,-13,10,13,'756267','b49a87','403443');
  stone(-13,-29,27,21,'544650','a18a81','352d3c');
  stone(-16,-34,13,11,'766267','b7a18c','453b48');
  stone(6,-32,12,12,'62535c','968576','3a3240');
  line(-13,-25,-18,-17+shift,'332c3c',7);
  stone(-24,-18+shift,12,11,'796369','b8a18e','3e3441');
  line(14,-24,19,-12-shift,'332c3c',6);
  stone(15,-14-shift,9,8,'64535d','9b8679','3e3441');
  stone(-8,-39,16,13,'65565e','aa9281','382e3d');
  r(-10,-34,10,3,'2c2937'); r(-9,-34,7,1,'ffb25b');
  r(-6,-30,3,1,'e16c4a');
  for (const [u,v] of [[-5,-25],[-2,-21],[-4,-17],[0,-13],[9,-28],[-19,-14]]) {
    r(u,v,2,4,'c44b43'); r(u,v,1,3,phase===2?'ffe4a3':'f59857');
  }
  if(phase===2) { r(-8,-23,12,1,'f18b4c'); r(-2,-27,2,15,'ffe1a0'); }
  for(let i=0;i<3;i++) stone(3+i*4,-39-i%2*3-appear*2,3,7,'4d424e','a38a78','342c3b');
}

function guardian(p,t,phase,appear) {
  const {r,line,oval,stone} = p, float=round(sin(t*2)*2);
  // A slender masked astronomer, six articulated feathers and an eclipse halo.
  oval(0,-32,13,13,phase===2?'d4c4e5':'f5d9a0');
  oval(phase===2?-2:4,-33,11,11,phase===2?'302b4b':'8195b4');
  for(const side of [-1,1]) {
    for(let i=0;i<3;i++) {
      const stretch=round(sin(t*(phase===2?4:2)+i)*2)+appear*3;
      line(side*5,-26,side*(13+i*3),-32+i*6-stretch,'343148',3);
      line(side*5,-26,side*(13+i*3),-32+i*6-stretch,phase===2?'9586c9':'eed2a0');
    }
  }
  for(let i=0;i<4;i++) {
    r(-8+i*4,-18+float,3,16-Math.abs(i-1)*2,'33354f');
    r(-8+i*4,-16+float,1,12-Math.abs(i-1)*2,phase===2?'a497ce':'b3c6d3');
  }
  stone(-7,-29+float,14,15,'737b9e','d7d7d6','42455f');
  r(-2,-27+float,3,13,phase===2?'b6a3e1':'efd29a');
  oval(-3,-33+float,6,7,'302d45'); oval(-4,-34+float,4,5,'d9d5db');
  r(-9,-34+float,7,2,'39334d'); r(-8,-34+float,4,1,'ffedb7');
  line(-8,-26+float,-14,-17+float,'b3b0c1',2);
  line(7,-26+float,12,-18+float,'8f94b1',2);
  r(-5,-40+float,3,3,'f7dfa6'); r(1,-39+float,2,3,'d2c3db');
  r(-3,-4+float,2,2,'e1c8a8');
}

const artists = {valley:roots,mushroom:spores,desert:king,frost:devourer,jungle:heart,depths:titan,sky:guardian};

export function drawBoss(b, biome, x, y, t, phase, intro, hit, illusion=false) {
  const paint = artists[biome];
  if(!paint) return;
  const entering = 1-limit(intro);
  // Rising from the arena and unfurling are separate from the idle animation.
  const rise = round(entering*entering*20);
  const p = painter(b,round(x),round(y)+rise,hit,illusion);
  paint(p,t,phase,round(entering*3));
  if(illusion) {
    // Interrupt the veil with dark scan gaps rather than drawing a solid twin.
    for(let i=0;i<4;i++) p.r(-8,-30+i*6,12,1,'45365d');
  }
}

export function drawRealm(b,biome,t,phase) {
  const palette = realms[biome];
  if(!palette) return;
  const [sky,far,middle,ground,edge] = biome==='sky' && phase===2
    ? ['211e3a','37314e','514568','33324b','a69ac2'] : palette;
  const floorY = floor(b.h/2)+64;
  b.r(0,0,b.w,b.h,sky);
  b.r(0,floorY-44,b.w,44,far);
  for(let i=0;i<11;i++) {
    const x=floor(i*b.w/10)-18, h=20+(i*37%59);
    if(biome==='valley' || biome==='jungle') {
      b.r(x,floorY-h-38,11,h+38,far);
      for(let j=0;j<4;j++) b.r(x-15+j*3,floorY-h-50+j*6,39-j*4,8,far);
      if(biome==='jungle') b.line(x+17,0,x+9,62+i%3*19,middle,2);
    } else if(biome==='mushroom') {
      b.r(x+7,floorY-h,8,h,middle);
      b.oval(x+10,floorY-h,24,9,far);
      b.r(x-9,floorY-h,39,3,middle);
      b.r(x+3,floorY-h-7,4,2,edge);
    } else if(biome==='desert') {
      b.r(x,floorY-h,18,h,far); b.r(x-3,floorY-h,24,4,middle);
      for(let j=0;j<3;j++) b.r(x+3,floorY-h+8+j*15,2,8,middle);
    } else if(biome==='frost') {
      for(let j=0;j<6;j++)b.r(x+15-j*5,floorY-h-38+j*10,8+j*10,11,far);
      b.r(x-6,floorY-18,36,18,middle);
      b.r(x-6,floorY-20,36,3,edge);
      b.line(x+13,floorY-15,x+17,floorY-4,far,2);
    } else if(biome==='depths') {
      for(let j=0;j<6;j++) b.r(x-j*2,0,8+j*4,6+j*5,far);
      b.r(x,floorY-h/2,23,h/2,middle);
    } else {
      const drift=floor(sin(t*.2+i)*4);
      b.r(x+drift,65+i%3*24,39,5,far);
      b.r(x+7+drift,60+i%3*24,19,5,far);
      if(phase===2) { b.r((i*79+13)%b.w,14+i%4*13,2,2,edge); }
    }
  }
  if(biome==='sky') {
    const sunX=floor(b.w*.7), sunY=floor(b.h*.2);
    b.oval(sunX,sunY,20,20,phase===2?'d0c5dd':'fff0ba');
    if(phase===2) b.oval(sunX-3,sunY-2,18,18,sky);
  }
  b.r(0,floorY,b.w,b.h-floorY,ground);
  b.r(0,floorY,b.w,3,edge);
  b.r(0,floorY+3,b.w,3,middle);
  for(let i=0;i<floor(b.w/17)+1;i++) {
    const x=i*17;
    b.r(x+2,floorY+9+(i%3)*7,7,2,middle);
    b.r(x+7,floorY+30+(i%2)*9,2,5,far);
  }
}
