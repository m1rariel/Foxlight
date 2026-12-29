import { RAMP, smooth, bump, ease, seg } from 'pixelfx';
import { surface } from './art.js';

const contact=.18, end=.35, reach=59;
const jaw=surface(2*reach+1,65), axis=32;
const {blood,candy}=RAMP;
const ink='290f29', ivory='fff2c2';

// Draw away from the hinge. The stagger between rows lets the teeth interlock.
function jaws(root,tip,gap,red,t) {
  const length=tip-root, pitch=red?10:7;
  for(const side of [-1,1]) {
    for(let i=0;i<=length;i++) {
      const u=i/length, x=root+i;
      const arch=Math.sin(Math.PI*u);
      const y=axis+side*Math.round(3+gap*u+arch*(red?5:2));
      const ridge=red?blood[4]:candy[(Math.floor(u*7)+Math.floor(t*9))%7];
      const size=2+Math.round(arch*(red?4:2));
      jaw.r(x,y-size,1,2*size+1,ink);
      jaw.r(x,y-size+1,1,2*size-1,red?blood[2]:'502356');
      jaw.r(x,y+(side>0?size-2:1-size),1,2,ridge);
      if(i%pitch<4) jaw.p(x,y+side*(size-1),red?blood[6]:'fff8ed');
      if(i<4 || i>length-2) continue;
      const phase=(i+(side>0?Math.floor(pitch/2):0))%pitch;
      const tooth=(red?9:6)-Math.abs(phase-3)*2;
      if(tooth<=0) continue;
      const base=y-side*(size-1);
      jaw.r(x,side>0?base-tooth:base,1,tooth+1,ink);
      jaw.r(x,side>0?base-tooth+1:base,1,tooth,phase<3?'ca8879':ivory);
    }
  }
  jaw.oval(root,axis,4,5,ink);
  jaw.oval(root,axis,3,3,red?blood[4]:candy[4]);
  jaw.r(root-1,axis-2,2,5,ink);
  jaw.p(root-1,axis-2,'ffffff');
}

function tongue(root,tip,time) {
  const curl=4*(1-smooth(.1,contact,time))+3*smooth(contact,.28,time);
  for(let x=root;x<=tip;x++) {
    const u=(x-root)/(tip-root);
    const y=axis+Math.round(curl*Math.sin(u*Math.PI*2));
    const radius=x>=tip-4?3:2;
    jaw.r(x,y-radius,1,radius*2+1,ink);
    jaw.r(x,y-radius+1,1,radius*2,'d52e67');
    jaw.p(x,y-radius+1,'ff98ab');
  }
  jaw.p(tip-1,axis-1,ivory);
}

export function drawFang(b,h,x,y,t) {
  const a=h.action, ancient=h.fangTier===6;
  const pull=ancient && a?.fangMove==='pull';
  const bite=h.fangTier===5 && a?.fangMove==='bite';
  const active=pull || bite;
  if(h.fangBlade===false || !(active || (ancient && h.maw>0))) return;
  if(active && !(a.t>=0 && a.t<end)) return;
  jaw.data.fill(0);
  if(active) {
    const time=a.t;
    const extend=ease.inQuad(seg(time,.045,contact));
    const retract=smooth(.205,end,time);
    const lunge=extend*(1-retract);
    const root=16+Math.round(7*lunge-4*bump(time,0,.09));
    const tip=Math.round(35+((bite?2:1)*reach-35)*lunge);
    const open=(1-smooth(.135,contact,time))*(7+10*bump(time,0,.17));
    if(pull) tongue(root,tip,time);
    jaws(root,bite?tip:root+19,open,bite,t);
    if(time>=contact && time<.225) {
      const r=Math.ceil(6*(1-smooth(contact,.225,time)));
      jaw.star(tip-5,axis,r,bite?blood[5]:candy[2]);
      jaw.star(tip-5,axis,Math.ceil(r/2),'ffffff');
    }
    // Break the silhouette into short glints as the blade returns to guard.
    if(time>.28) {
      const fade=smooth(.28,end,time);
      for(let i=0;i<jaw.data.length;i++) {
        if(jaw.data[i] && ((i*17)%31)/31<fade) jaw.data[i]=0;
      }
    }
  } else {
    const breathe=Math.sin((2-h.maw)*Math.PI*4);
    jaws(17,40,9+2*breathe,false,t);
  }
  const flip=(active?a.face:h.face)<0;
  b.blit(jaw,Math.round(x)-(flip?jaw.w-1:0),Math.round(y)-17-axis,flip);
}
