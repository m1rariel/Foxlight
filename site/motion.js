'use strict';

// The OS setting always wins. Only an explicit preference is saved.
const motionPreference=matchMedia('(prefers-reduced-motion: reduce)');
const motionSwitch=$('.motion-switch');
const motionKey='foxlight.motion';
let motionAllowed=true;
try{motionAllowed=localStorage.getItem(motionKey)!=='off'}catch{}
const motionEnabled=()=>motionAllowed&&!motionPreference.matches;
const moving=new Set();
function animateOnce(element,frames,options){
  if(!motionEnabled()||!element.animate)return;
  const effect=element.animate(frames,options);
  moving.add(effect);
  effect.finished.catch(()=>{}).finally(()=>moving.delete(effect));
  return effect;
}
function applyMotion(){
  const enabled=motionEnabled();
  document.documentElement.classList.toggle('quiet',!enabled);
  motionSwitch.disabled=motionPreference.matches;
  motionSwitch.title=motionPreference.matches?'Движение отключено в системе':enabled?'Выключить анимации':'Включить анимации';
  motionSwitch.setAttribute('aria-pressed',String(enabled));
  if(!enabled){
    moving.forEach(effect=>effect.cancel());
    sparks.querySelectorAll('.firefly').forEach(el=>el.remove());
  }
}
motionSwitch.onclick=()=>{
  motionAllowed=!motionAllowed;
  try{
    if(motionAllowed)localStorage.removeItem(motionKey);
    else localStorage.setItem(motionKey,'off');
  }catch{}
  applyMotion();
};
motionPreference.addEventListener('change',applyMotion);
applyMotion();

if(motionEnabled()&&(!location.hash||location.hash==='#home')){
  // The hero follows the light from the ornament down to the first action.
  document.querySelectorAll('.intro>*').forEach((el,i)=>{
    animateOnce(el,[{opacity:0,transform:'translateY(17px)'},{opacity:1,transform:'translateY(0)'}],
      {duration:i===1?830:630,delay:55+i*93,easing:'cubic-bezier(.16,.83,.26,1)',fill:'backwards'});
  });
}
if('IntersectionObserver' in window){
  const revealObserver=new IntersectionObserver(entries=>{
    for(const entry of entries){
      if(!entry.isIntersecting)continue;
      revealObserver.unobserve(entry.target);
      if(!motionEnabled())continue;
      const group=entry.target;
      const cascade=group.matches('#stories,#regions');
      const nodes=group.querySelectorAll(cascade?':scope > *':':scope > .eyebrow,:scope > h2,:scope > .sub,:scope > .hero-stage');
      nodes.forEach((node,i)=>{
        animateOnce(node,[{opacity:0,transform:'translateY(20px)'},{opacity:1,transform:'none'}],
          {duration:530,delay:Math.min(i*56,250),easing:'cubic-bezier(.18,.76,.26,1)',fill:'backwards'});
      });
    }
  },{rootMargin:'0px 0px -3% 0px'});
  document.querySelectorAll('.block,#regions,#stories').forEach(el=>revealObserver.observe(el));
}

// A short-lived trail of warm motes follows the pointer across the landscape.
// Limit the active count and do no background work between pointer events.
const finePointer=matchMedia('(hover: hover) and (pointer: fine)');
let lastTime=-Infinity,lastX=0,lastY=0;
function motes(event){
  if(!motionEnabled()||!finePointer.matches||event.pointerType==='touch'||!sparks.animate||
     event.timeStamp-lastTime<44||Math.hypot(event.clientX-lastX,event.clientY-lastY)<9||
     event.target.closest('button,a')||sparks.childElementCount>=50)return;
  lastTime=event.timeStamp;lastX=event.clientX;lastY=event.clientY;
  const box=sparks.getBoundingClientRect();
  const dot=document.createElement('span');
  const radius=1.6+Math.random()*1.8;
  dot.className='firefly';
  dot.style.cssText='left:'+(lastX-box.left)+'px;top:'+(lastY-box.top)+'px;width:'+radius+'px;height:'+radius+'px';
  sparks.append(dot);
  const x=Math.round(Math.random()*42-21),y=Math.round(32+Math.random()*42);
  const drift=animateOnce(dot,[
    {opacity:0,transform:'scale(.4)'},{opacity:.95,offset:.21,transform:'translateY(-8px) scale(1)'},
    {opacity:0,transform:'translate('+x+'px,-'+y+'px) scale(.25)'}
  ],{duration:680+Math.random()*420,easing:'ease-out'});
  drift.finished.catch(()=>{}).finally(()=>dot.remove());
}
for(const surface of [$('.hero'),viewer])surface.addEventListener('pointermove',motes,{passive:true});
