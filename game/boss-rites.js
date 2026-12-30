// The same limbs and spells acquire different rules in the second phase.
// Volumes are relative to the floor at each column, as in the base attacks.
import { copyPositions } from './boss-field.js';
export const copies=[-24,62];
const span=(left,right,high=132,low=0)=>({left,right,low,high});
const all=()=>span(-220,220);
// Someone baiting an attack from the far wall still has time to escape.
const front=(x,home)=>x<=home?span(-220,Math.min(x+46,home+5)):span(Math.max(x-46,home-5),220);
const band=(x,r,high)=>span(x-r,x+r,high);
const gap=(x,r)=>[span(-220,x-r),span(x+r,220)].filter(z=>z.right>z.left);
const rite=(signature,name,hint,zones)=>({signature,name,hint,zones});

export function riteFrame(m,home,active,t) {
  const x=m.target;
  switch(m.arena){
    case 'valley':
      switch(m.pattern){
        case 3:return rite('tremor','Слух земли','Замри на земле до конца гула',[all()]);
        case 4:return rite('canopy','Полог ветвей','Под ветвями · не прыгай',[span(-220,220,132,34)]);
        case 5:{
          // The thorn hedge pinches the marked refuge down to a single step.
          const center=Math.min(196,Math.max(-196,x));
          return rite('hedge','Кольцо терна','Останься внутри кольца',gap(center,active?37-22*t:15));
        }
        case 7:{
          const z=front(x,home);
          const zones=x<=home?[span(z.left,Math.min(27,z.right)),span(61,z.right)]:[z];
          return rite('uproot','Корчевание','На корни или выйди за край разлома',zones.filter(v=>v.left<v.right));
        }
      }
      break;
    case 'mushroom':
      switch(m.pattern){
        case 5:return rite('gaze','Взгляд матери','Отвернись от матери и не оборачивайся',[all()]);
        case 6:{
          const sources=(copyPositions(m)??copies).filter((_,i)=>m.mask&(1<<i));
          // Every surviving double fires into the locked target. Its half of
          // the crossfire vanishes the instant the player breaks that copy.
          const shots=[home,...sources].map(u=>active?band(u+(x-u)*t,12,46):
            span(Math.min(u,x)-12,Math.max(u,x)+12,46));
          return rite('chorus','Хор двойников','Уйди от метки · разбей двойников',shots);
        }
        case 7:return rite('sleep','Сонный мицелий','Прекрати атаку и не заряжай оружие',[all()]);
        case 4:return rite('sporeRing','Споровый круг','Шагни в просвет под шляпкой',
          gap(Math.max(-192,Math.min(192,x+(x<=home?32:-32))),20));
      }
      break;
    case 'depths':
      switch(m.pattern){
        case 3:return rite('forge','Сердце печи','Ударь титана во время замаха',m.interrupted?[]:[all()]);
        case 4:return rite('slag','Шлаковый дождь','Спасайся в тени титана',gap(home,25));
        case 5:return rite('bellows','Мехи горна','Удерживай блок лицом к титану',[all()]);
        case 7:{
          // Two vents take turns on the ledge. Cross the seam as it opens.
          const left=x<home;
          const edge=Math.max(102,Math.min(174,home+(left?30:-16)*(active?t:1)));
          return rite('furnace','Разлив магмы',left?'Уйди к правому краю уступа':'Уйди к левому краю уступа',
            [left?span(77,edge):span(edge,220)]);
        }
      }
      break;
    case 'sky':
      switch(m.pattern){
        case 3:return rite('gale','Ураган','Беги против ветра за край урагана',[front(x,home)]);
        case 4:return rite('zenith','Зенит','Держись земли · не взлетай',[span(-220,220,140,36)]);
        case 5:{
          const center=Math.max(-212,Math.min(212,x));
          const dir=center<=home?1:-1;
          const start=Math.min(197,Math.max(-197,center+dir*16)),end=Math.min(197,Math.max(-197,center+dir*44));
          const zones=active?gap(start+(end-start)*t,23):
            [span(-220,Math.max(start,end)-23),span(Math.min(start,end)+23,220)];
          return rite('umbra','Тень затмения','Иди вместе с тенью к стражу',zones);
        }
        case 7:return rite('sunrise','Восход','Прыгни выше солнечного диска',[span(-220,220,active?38+32*t:70)]);
      }
  }
}

export function withstand(signature,s,h,home,fired) {
  switch(signature){
    case 'tremor':return s.grounded && !h.vx;
    case 'gaze':return (s.x-home)*h.face>0;
    case 'sleep':return !fired && !h.action && !h.charge;
    case 'bellows':return h.guarding && (home-s.x)*h.face>=0;
    default:return false;
  }
}
