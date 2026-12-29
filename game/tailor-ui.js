import { drawHero } from './hero.js';
import { scarfColors } from './tailor.js';
import { text } from './type.js';

export function drawTailor(b,g,app,button,panel) {
  const x=Math.floor((b.w-360)/2),y=Math.floor((b.h-158)/2);
  panel(b,x,y,360,158);
  const label=(value,u,v,ink='fff1c8')=>text(b,value,x+u,y+v,ink,.5);
  function action(id,caption,u,v) {
    const ink=button(b,app,'property:'+id,x+u,y+v,102,22);
    label(caption,u+51,v+7,ink);
  }
  label(g.scarfGift?'Косметика':'Портной',180,14,'ffcb62');
  label(g.scarfGift?'Шарф · '+scarfColors[g.scarfGift].name:'Выбери один шарф в подарок',180,30);
  const preview=(color,u)=>drawHero(b,{...g.h,cosmeticScarf:color,action:null,charge:0,
    grounded:true,stride:0,vx:0,face:1,hurt:0,land:0},x+u,y+99,0);
  if (g.scarfGift) {
    preview(g.h.cosmeticScarf,180);
    action('scarf-toggle',g.h.cosmeticScarf?'Снять шарф':'Надеть шарф',129,102);
  } else {
    Object.entries(scarfColors).forEach(([color,{name}],i)=>{
      const u=15+i*114;
      preview(color,u+51);
      action('scarf-claim:'+color,name,u,102);
    });
  }
  action('cancel','Назад',129,128);
}
