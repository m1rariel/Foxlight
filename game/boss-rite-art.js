import { TAU, mod } from './art.js';

const {sin,cos}=Math;
const ivory='fff2bc',ink='32233e';

// An arena-wide command should read as one event across the entire floor.
// The travelling front, gaze and silence each use the combat clock, including
// the last frames of recovery. The caller clips the art to the actual volume.
export function drawRite(b,w,h,{signature,active,progress:t},caster) {
  const phase=active?1+t:t;
  const a=phase*TAU;
  const mid=signature==='forge'?caster:w/2;
  switch(signature){
    case 'tremor':
      for(let x=0;x<w;x+=4){
        const d=Math.abs(x-mid),k=sin(.09*d-a*2);
        const y=h-8-(active?16:6*t)*(.5+.5*k);
        b.line(x,h-2,x,y,'6c422c',4);
        b.line(x,y,x+2,y-2,'bfe965',2);
        if(k>.76)b.line(x,y-5,x+1,y-11,ivory);
      }
      break;
    case 'gaze':
      for(let i=0;i<7;i++){
        const x=(i+.5)*w/7,y=h*.5+14*sin(i*2+a*.5);
        const r=active?14:3+10*t;
        b.poly(ink,x-27,y,x,y-r-4,x+27,y,x,y+r+4);
        b.poly('ff81b7',x-24,y,x,y-r-2,x+24,y,x,y+r+2);
        b.oval(x,y,r+3,r,'fff2d6');
        b.oval(x+(3-i)*2,y,4,r,'581a69');
        b.p(x+(3-i)*2,y-2,ivory);
        for(let j=-1;j<=1;j++)
          b.line(x+j*8,y+r+4,x+j*19,h-3,'c25997');
      }
      break;
    case 'sleep':
      for(let i=0;i<48;i++){
        const x=mod(i*71+sin(a+i)*13,w),y=mod(i*17-phase*43,h);
        const r=2+i%5;
        b.oval(x,y,r,r,'dbaaff');
        b.oval(x+1,y-1,r-1,r-1,'473064');
        b.p(x-1,y-r+1,ivory);
      }
      break;
    case 'forge':
      for(let i=0;i<18;i++){
        const u=(i+.5)*w/18;
        const f=mod(phase+i*.17,1);
        const x=u+(mid-u)*f,y=h-10-66*f-29*sin(f*Math.PI);
        b.line(x,y,x+(u-mid)*.06,y+6,'ed552d',3);
        b.star(x,y,3,'ffca5c');
      }
      for(let i=0;i<16;i++){
        const theta=TAU*i/16+a*.25,r=active?18+30*t:52-34*t;
        b.line(mid+cos(theta)*r,h-75+sin(theta)*r,
          mid+cos(theta)*(r+9),h-75+sin(theta)*(r+9),ivory,2);
      }
      break;
    case 'bellows':
      for(let i=0;i<7;i++){
        const x=mod(caster+(i-3)*64-phase*95,w);
        const d=x<caster?-1:1;
        for(let j=0;j<4;j++){
          const y=h-10-j*13-6*sin(a+i);
          b.poly('da4823',x,y,x-17*d,y-9,x+19*d,y-3,x-15*d,y+4);
          b.line(x,y,x+13*d,y-3,'ffdf7b',2);
        }
      }
      break;
    default:return false;
  }
  return true;
}
