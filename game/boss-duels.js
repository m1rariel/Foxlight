import { mirrorLedge } from './boss-mirror.js';

// The second phase reuses the saved target, the healing flower and the
// skater's velocity. No independent clocks or random rolls on restore.
export const plantX=26;
const edge=224;
const strip=(left,right,high,low=0)=>({left,right,low,high});
const spot=(x,r,high,low)=>strip(x-r,x+r,high,low);
function move(signature,name,hint,zones) {
  return {signature,name,hint,zones:zones.filter(z=>z.left<218 && z.right>-218)};
}

function desert({target:x,pattern},home,active,t) {
  switch(pattern) {
    case 3: {
      // The tell leaves the intersection of all safe positions open.
      // Following the eye itself gives more leeway than standing still.
      const dir=x>home?-1:1;
      const center=Math.max(-181,Math.min(181,x+dir*40));
      const eye=active?center+dir*14*(2*t-1):center;
      const gap=active?26:12;
      return move('sandEye','Око бури','Иди за просветом',[
        strip(-edge,eye-gap,96),strip(eye+gap,edge,96),
      ]);
    }
    case 5: {
      // Even at the far wall the nearest shelter is a half-second walk.
      const shade=Math.max(42,Math.abs(x-home)-50);
      const radius=shade+(active?26*(1-t):0);
      return move('royalShelter','Тень царя','Укройся у царя',[
        strip(-edge,home-radius,116),strip(home+radius,edge,116),
      ]);
    }
    case 7: {
      const r=active?12+36*Math.sqrt(t):48;
      return move('sinkingSand','Зыбучий песок','Выбеги из воронки',[spot(x,r,90)]);
    }
  }
}

function frost({target:x,pattern},active,t) {
  switch(pattern) {
    case 3:
      return move('iceRun','Стужа','Разгонись',[spot(x,112,active?42+50*t:92)]);
    case 4: {
      const low=active?38+60*(1-t)**2:38;
      return move('iceCeiling','Ледяной свод','Останься на земле',[spot(x,128,active?low+26:124,low)]);
    }
    case 7:
      return move('iceBrake','Хрупкий лёд','Затормози',[spot(x,active?36+104*t:140,92)]);
  }
}

// On bare ground the arena also writes the current walking speed to iceVx.
// Check actual momentum, since releasing a key does not stop a slide.
export function duelSafe(frame,s) {
  const speed=Math.abs(s.iceVx??0);
  return frame.signature==='iceRun'?speed>=80:frame.signature==='iceBrake' && speed<=55;
}

function jungle({target:x,pattern,plant},home,active,t) {
  switch(pattern) {
    case 3: {
      // Cutting the flower severs the link immediately. The short end
      // still lashes out from the Heart, inside the original tell.
      const end=plant?plantX:home+(x>home?36:-36);
      const tip=active?home+(end-home)*t:end;
      return move('thornLink','Живая связь',plant?'Сруби цветок или отойди':'Отойди от сердца',[
        strip(Math.min(tip,home)-10,Math.max(tip,home)+10,84),
      ]);
    }
    case 5: {
      const radius=active?88-54*t:34;
      return move('vineJaws','Челюсти лоз','Замри в просвете',[-1,1].map(side=>
        active?spot(x+side*radius,18,86):spot(x+side*61,45,86)));
    }
    case 7: {
      const r=active?28+20*Math.sin(Math.PI*t):48;
      return move('bloom','Цветение',plant?'Сруби цветок или беги':'Встань в центр',
        plant?[spot(x,r,96)]:[strip(x-r,x-16,26),strip(x+16,x+r,26)]);
    }
  }
}

function crystal({target:x,pattern},home,active,t) {
  switch(pattern) {
    case 3: {
      const wall=x>home?218:-218;
      const pos=home+(wall-home)*(1-Math.abs(2*t-1));
      return move('prismReturn','Рикошет','Прыгай через обе волны',[
        active?spot(pos,16,24):strip(Math.min(home,wall)-16,Math.max(home,wall)+16,24),
      ]);
    }
    case 5: {
      // The second image opens as the original closes.
      return move('mirrorTwin','Двойник','Уйди от обеих меток',[
        spot(x,active?26-14*t:26,86),spot(-x,active?12+14*t:26,86),
      ]);
    }
    case 6: {
      // The ledge redirects a shot at its foot. Otherwise walking under
      // the high ray would leave the player pinned against the step.
      const byStep=x>=mirrorLedge.left-22 && x<mirrorLedge.left;
      const wall=x>home || byStep?218:-218;
      const upper=strip(Math.min(home,x)-12,Math.max(home,x)+12,66,42);
      const lower=strip(Math.min(x,wall)-12,Math.max(x,wall)+12,26);
      // Hold the bounce for one full simulation step. A fractional clock
      // can otherwise advance the first low hit past the marked position.
      const rebound=Math.max(0,(t-.54)/.46);
      const ray=t<.5?spot(home+(x-home)*2*t,12,66,42):spot(x+(wall-x)*rebound,12,26);
      return move('skyMirror','Преломление',wall>0?'Под лучом влево':'Под лучом вправо',active?[ray]:[upper,lower]);
    }
  }
}

export function duel(m,home,active,t) {
  switch(m.arena) {
    case 'desert':return desert(m,home,active,t);
    case 'frost':return frost(m,active,t);
    case 'jungle':return jungle(m,home,active,t);
    case 'crystal':return crystal(m,home,active,t);
  }
}
