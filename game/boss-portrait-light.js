import { mix, mod } from './art.js';
import { bossPose, bossScale } from './boss-portrait.js';

// Backlight and airborne flecks only. Keep the floor, markers, health text
// and the foreground (including the player) out of the lighting pass.
const colors={
  valley:['92cb54','ffaa36','fff2aa'],
  mushroom:['d077ef','fd519e','ffe9c3'],
  desert:['ffa33d','ff6538','fff1ab'],
  frost:['66cfff','5df6ff','f1fffc'],
  jungle:['79e36e','ff6488','fff57f'],
  depths:['f34122','ff821b','ffe391'],
  crystal:['74e2ef','b99bff','e3f9ff'],
  sky:['ffbc52','a080ff','fff2be'],
};

function fleck(b,id,x,y,hue,rim,f) {
  if(id==='valley'){
    const d=f>.5?1:-1;
    b.poly(hue,x-3*d,y-2,x+d,y-1,x+3*d,y+2,x-d,y+1);
    b.line(x,y,x+2*d,y+1,rim);
  } else if(id==='mushroom'){
    b.oval(x,y,2,2,hue);
    b.r(x-1,y-1,2,1,rim);
  } else if(id==='desert'){
    b.line(x-4,y+1,x+3,y-1,hue);
    b.r(x-2,y,3,1,rim);
  } else if(id==='frost'){
    b.poly(hue,x-2,y,x,y-4,x+2,y,x,y+4);
    b.line(x,y-2,x,y,rim);
  } else if(id==='jungle'){
    b.glow(x,y,6,hue,.33);
    b.r(x-1,y,2,2,rim);
  } else if(id==='depths'){
    b.line(x,y,x+1,y+4,hue,2);
    b.r(x,y+2,2,2,rim);
  } else b.star(x,y,2,rim);
}

export function drawBossLight(b,id,x,y,t,m,flashes=true,particles='high') {
  const palette=colors[id];
  if(!palette)return;
  const a=bossPose(t,m.phase,1-(m.intro??0)/1.4,false,m);
  const [day,night,rim]=palette;
  const hue=mix(day,night,a.change);
  const energy=.43*a.wind+(flashes?.7:.32)*a.strike+.54*a.flare;
  const light=.19+.05*a.wave(2.6)+energy;
  const scale=bossScale(id);
  const radius=Math.min(Math.round(39*scale),Math.floor((y-69)/2));
  if(radius<10)return;
  for(const d of [-1,1]) {
    const u=Math.round(x+d*(21+7*a.snap+4*a.flare)*scale);
    const v=Math.round(y-radius-2);
    b.glow(u,v,radius,hue,light*.88);
    b.glow(u+d*7,v-3,Math.round(radius*.53),rim,light*.29);
  }
  if(particles==='off')return;
  const span=Math.min(74*scale,y-87);
  for(let i=0;i<(particles==='low'?5:12);i++) {
    const f=mod(t*(id==='depths' ? .55 : .27)+i*.618,1);
    const d=i%2?1:-1;
    const u=Math.round(x+d*(27+(i*17)%23+6*a.wave(3,i)+4*a.snap)*scale);
    const v=Math.round(y-11-span*(id==='frost'?1-f:f));
    if(f<.1 || f>.9 || i>4 && energy<.06*(i-4))continue;
    if(f<.22 || f>.78)b.p(u,v,hue);
    else fleck(b,id,u,v,hue,rim,f);
  }
}
