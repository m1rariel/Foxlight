import { mix, random, TAU } from './art.js';

// The horizon and all landmarks are anchored to the playable ledge.
function grotto(b,c,f,rnd) {
  b.glow(c+29,f-104,169,'4ebbad',.49);
  for(const [x,w,h] of [[-139,55,120],[112,63,94],[7,38,66],[-64,25,82],[60,19,89]]){
    b.poly('22424b',c+x-w,f,c+x-8,f-h,c+x+6,f-h-13,c+x+w,f);
    b.poly('2a565a',c+x-8,f-h,c+x+6,f-h-13,c+x+10,f-h+42,c+x-21,f-24);
  }
  // Twin falls spill behind the rock shelf into a narrow, reflected pool.
  for(const [dx,w] of [[-47,14],[32,30],[68,6]]){
    const x=c+dx,y=f-181;
    b.r(x,y,w,f-y-37,'39757a');
    for(let i=0;i<w;i+=3){
      b.r(x+i,y,2,f-y-38,i%2?'539a97':'458a8b');
      b.r(x+i,y+rnd(38,72),1,rnd(9,43),'82bdac');
    }
    b.oval(x+w/2,f-37,w+7,5,'528780');
    b.glow(x+w/2,f-44,40,'52aa93',.25);
  }
  b.r(c-210,f-36,420,36,'193338');
  for(let i=0;i<86;i++){
    const x=rnd(-118,118);
    b.r(c+x,f-rnd(9,37),rnd(2,18),1,Math.abs(x-48)<21?'457673':'24484a');
  }
  for(const side of [-1,1]){
    for(let j=0;j<7;j++){
      const x=c+side*(85+j*24),h=47+j*13+rnd(0,32);
      b.poly('15232f',x-side*37,f,x-side*9,f-h+8,x+side*7,f-h,x+side*39,f);
      b.poly('253947',x-side*37,f,x-side*9,f-h+8,x+side*7,f-h,x-side*13,f-40);
      b.line(x-side*9,f-h+8,x+side*7,f-h,'4a7165',3);
    }
  }
  for(let i=-11;i<=11;i++){
    const x=c+i*21,y=f-157+Math.abs(i)*3+rnd(-14,12);
    b.poly('152431',x-24,0,x+28,0,x+17,y-13,x+3,y,x-9,y+8,x-22,y-24);
    b.poly('223944',x-9,y+8,x+3,y,x+17,y-13,x+7,y-50);
    const length=rnd(9,47);
    b.r(x-6,y,1,length,'395a4d');
    for(let j=4;j<length;j+=6)b.r(x-6+(j%4?-3:1),y+j,3,2,'507858');
  }
  b.glow(c+168,f-19,51,'ef9c48',.25);
}

function trial(b,c,f) {
  const y=f-101;
  b.glow(c,y,148,'407fca',.66);
  for(const side of [-1,1]){
    for(const dx of [55,107,171]){
      const x=c+side*dx,top=y-21-dx/3;
      b.r(x-11,top,23,f-top,'17273e');
      b.r(x-side*8-2,top,5,f-top,'314f73');
      b.r(x-side*11,top,1,f-top,'547fa3');
      for(const dy of [0,6,17])b.r(x-15,top+dy,31,dy===6?2:5,'3a5e82');
      b.poly('203f68',x-7,top+22,x+7,top+22,x+7,top+65,x,top+75,x-7,top+65);
      b.line(x,top+32,x,top+61,'5b96ba');
      b.star(x,Math.round(top+42),3,'8dcfe6');
    }
    b.line(c,y-57,c+side*54,y-21,'1a304a',9);
    b.line(c,y-52,c+side*54,y-16,'6b98b3',2);
  }
  for(let j=0;j<14;j++){
    const w=39+j*6;
    b.r(c-w,y+26+j*5,w*2,5,'192a42');
    b.r(c-w,y+26+j*5,w*2,1,mix('5479a1','263852',j/14));
  }
  // The beacon motif is carved into the distant sanctuary.
  b.oval(c,y,28,28,'79a8bc');
  b.oval(c,y,26,26,'173551');
  b.oval(c,y,22,22,'2c5374');
  b.poly('54a2d0',c,y-30,c+13,y,c,y+25,c-13,y);
  b.poly('a6e5f5',c,y-30,c,y+12,c-13,y);
  b.poly('234665',c,y-12,c+5,y,c,y+12,c-5,y);
  b.glow(c,y,44,'529cff',.36);
}

function colony(b,c,f,rnd) {
  b.glow(c-36,f-109,148,'833996',.54);
  for(let i=0;i<55;i++){
    const x=c+rnd(-195,195),y=f-rnd(55,150);
    b.oval(x,y,7,3,'4d3360');
    b.r(x-1,y,3,f-y,'372942');
  }
  for(const [dx,h,w] of [[-164,107,46],[-70,134,69],[113,101,63],[162,125,44],[22,76,37],[-113,61,24],[81,56,19]]){
    const x=c+dx,y=f-h,lean=dx>0?14:-13;
    b.poly('49314e',x-w/4,y,x+w/4,y,x+lean+4,y+h/2,x+w/3,f,x-w/3,f,x+lean-7,y+h/2);
    b.line(x-w/6,y,x+lean-5,y+h/2,'744865',4);
    b.oval(x,y,w,w*.26,'301e43');
    b.oval(x,y,w-3,w*.22,'98517f');
    for(let i=-8;i<=8;i++)b.line(x,y-5,x+i*w/9,y+Math.sqrt(81-i*i)*w/44,'cd7baa');
    b.oval(x,y-w*.15,w*.91,w*.41,'582b69');
    b.oval(x-w*.16,y-w*.26,w*.63,w*.28,'793784');
    for(let i=0;i<9;i++){
      const a=rnd(-.64,.64);
      b.oval(x+w*a,y-w*(.42-a*a*.44)+rnd(-2,3),rnd(1,4),2,'c46ebb');
    }
    b.glow(x,y+6,w,'ea77c5',.29);
    for(let i=0;i<6;i++)b.p(x+rnd(-w,w),y+rnd(10,36),'df99c6');
  }
}

function treasury(b,c,f,rnd) {
  const y=f-99;
  b.glow(c,y,165,'ce803d',.38);
  // A massive sun seal with inlaid spokes and a stepped sandstone surround.
  for(const [r,k] of [[67,'291d29'],[63,'95603b'],[59,'402732'],[48,'754530'],[45,'382430'],[28,'b5763c'],[24,'633932']])
    b.oval(c,y,r,r,k);
  for(let i=0;i<24;i++){
    const a=i*TAU/24,dx=Math.cos(a),dy=Math.sin(a);
    b.line(c+dx*50,y+dy*50,c+dx*58,y+dy*58,'ad7142',3);
    b.line(c+dx*28,y+dy*28,c+dx*(i%2?34:42),y+dy*(i%2?34:42),'cc8b45',2);
  }
  b.poly('c48345',c,y-20,c+14,y,c,y+20,c-14,y);
  b.poly('f4bd63',c,y-20,c,y+6,c-14,y);
  b.glow(c,y,49,'f09a38',.34);
  for(const side of [-1,1]){
    for(const dx of [91,155]){
      const x=c+side*dx;
      b.r(x-17,0,35,f,'402933');
      for(let j=-1;j<=1;j++)b.r(x+j*9-3,0,6,f,'593737');
      for(let j=0;j<7;j++){
        const w=20+Math.abs(j-3)*3;
        b.r(x-w,y-44+j*5,w*2,5,j%2?'6b4134':'915935');
        b.r(x-w,y-44+j*5,w*2,1,'c1884b');
      }
    }
    for(let i=0;i<11;i++){
      const x=c+side*(63+i*13),top=f-24-rnd(0,32);
      b.r(x-11,top,23,f-top,'442932');
      b.r(x-10,top,21,4,'86512d');
      b.r(x-8,top,16,1,'bc8042');
      b.line(x-9,top,x-9,f,'64402f',2);
    }
  }
}

function anomaly(b,c,f,rnd) {
  const y=f-101;
  b.glow(c,y,137,'684c9b',.67);
  for(let i=0;i<194;i++){
    const x=c+rnd(-213,213),v=rnd(0,f-36);
    if(i%19)b.p(x,v,'827498');
    else b.star(Math.round(x),Math.round(v),2,'ccbad7');
  }
  b.oval(c,y,42,42,'947cbb');
  b.oval(c,y,39,39,'edd5eb');
  b.oval(c+2,y-2,39,39,'0a0813');
  for(let i=0;i<190;i++){
    const a=i*TAU/190;
    if(Math.sin(a)<0 && Math.abs(Math.cos(a))<.42)continue;
    const dx=Math.cos(a)*84;
    b.r(c+dx,y+Math.sin(a)*12-dx*.29,3,1,i%7?'9984bc':'e3ceea');
  }
  for(let i=0;i<23;i++){
    const dx=(i%2?1:-1)*rnd(85,208),x=c+dx,v=f-rnd(42,163),w=rnd(5,19);
    b.poly('30263f',x-w,v,x,v-w*.5,x+w,v-2,x+4,v+w*1.8);
    b.poly('534065',x-w,v,x,v-w*.5,x+4,v+w*1.8);
    b.line(x-w,v,x,v-w*.5,'9b7cb4');
  }
}

const halls={green:grotto,blue:trial,purple:colony,gold:treasury,black:anomaly};
const rock={
  green:['14212a','2b3b45','48615c','a39a91'],
  blue:['11182d','263452','455d78','91b8ca'],
  purple:['21172e','402643','704462','bd8fac'],
  gold:['231725','452b2c','704532','cb9960'],
  black:['0c0a18','211930','473856','a390ba'],
};
export function paintHall(b,color) {
  const key=color in halls?color:'green',c=Math.floor(b.w/2),f=Math.floor(b.h/2)+64;
  const [ink,base,facet,rim]=rock[key],rnd=random(555);
  b.r(0,0,b.w,b.h,ink);
  halls[key](b,c,f,rnd);
  // Shade the actor lane and the title area, leave the central vista clear.
  for(let i=0;i<8;i++){
    b.shade(0,f-48+i*6,b.w,6,ink,.1+i*.1);
    b.shade(0,i*7,b.w,7,ink,.84-i*.1);
  }
  for(const side of [-1,1]){
    const x=c+side*224;
    for(let d=0;d<b.w/2-224;d+=38){
      const u=x+side*d;
      for(let y=-20;y<f;y+=39){
        const edge=u+side*rnd(3,14);
        b.poly(base,u,y,u+side*38,y-4,u+side*38,y+34,edge,y+38,u,y+22);
        b.line(u,y+2,edge,y+30,facet,2);
      }
    }
    for(let y=-10;y<f;y+=27){
      const d=rnd(6,23);
      b.poly(ink,x+side*33,y,x-side*d,y+3,x-side*(d-4),y+24,x+side*29,y+31);
      b.line(x-side*d,y+4,x-side*(d-5),y+23,facet,3);
      b.line(x-side*d,y+3,x+side*12,y,base,2);
    }
  }
  b.r(0,f,b.w,b.h-f,ink);
  for(let y=f+5;y<b.h;y+=17){
    for(let x=-42+Math.round(rnd(0,35));x<b.w;x+=43){
      b.r(x,y,41,15,base);
      b.r(x+2,y,37,2,facet);
      b.r(x+1,y+2,2,9,facet);
      b.line(x+39,y+11,x+35,y+15,ink,2);
      if(rnd()<.42)b.line(x+13,y,x+19,y+6,ink);
    }
  }
  b.r(0,f,b.w,4,facet);
  b.r(0,f,b.w,1,rim);
  for(let i=0;i<8;i++)b.shade(0,f+8+i*7,b.w,7,ink,.12+i*.11);
  b.r(0,f+64,b.w,b.h-f-64,ink);
}
