import { yesterdayLight } from './ancient-items.js';
import { drawAncientRewards, handleAncientReward } from './ancient-rewards.js';
import { confirmRareCall, rareCallOptions, rareCallPrice, rareCallRefusal, selectRareCall } from './rare-event-call.js';
import { rareEvents } from './rare-event.js';
import { text } from './type.js';

export function enterBeacon(app) {
  app.beaconTab='main';
  app.beaconChoice=null;
  app.beaconHint='';
  app.ancientChoice=null;
}

function openTab(app,tab) {
  app.beaconTab=tab;
  app.beaconChoice=null;
  app.beaconHint='';
  app.ancientChoice=tab==='rewards'?yesterdayLight:null;
  app.inspectionTime=0;
}

export function beaconAction(g,app,id,canUseBeacon) {
  if(id==='beacon:exit' || (id==='beacon:back' && app.beaconTab==='main'))return 'close';
  if(id==='beacon:back') {
    openTab(app,'main');
    return;
  }
  if(app.beaconTab==='main') {
    if(id==='beacon:rewards')openTab(app,'rewards');
    if(id==='beacon:events')openTab(app,'events');
    return;
  }
  if(app.beaconTab==='rewards') {
    if(id.startsWith('reward:') && canUseBeacon() && handleAncientReward(g,app,id))return 'save';
    return;
  }
  if(id.startsWith('beacon:choose:')) {
    app.beaconChoice=selectRareCall(g,id.slice('beacon:choose:'.length));
    app.beaconHint='';
  } else if(id==='beacon:confirm' && app.beaconChoice) {
    app.beaconHint=canUseBeacon() ? confirmRareCall(g,app.beaconChoice) : 'Действие у маяка изменилось';
    app.beaconChoice=null;
    if(!app.beaconHint)return 'started';
  }
}

export function beaconKey(g,app,key) {
  if(key==='Escape')return 'beacon:back';
  if(app.beaconTab==='main') {
    if(key==='Digit1')return 'beacon:rewards';
    if(key==='Digit2')return 'beacon:events';
  }
  if(app.beaconTab==='events') {
    if(key==='Enter')return 'beacon:confirm';
    if(/^Digit[1-3]$/.test(key)) {
      const id=rareCallOptions(g.clock)[Number(key.at(-1))-1];
      if(id)return 'beacon:choose:'+id;
    }
  }
}

export function drawBeaconMenu(b,app,g,button,panel) {
  const x=Math.floor(b.w/2),y=Math.floor(b.h/2);
  function action(id,label,left,top,width) {
    const color=button(b,app,id,left,top,width,20);
    text(b,label,left+width/2,top+6,color,.5);
  }
  if(app.beaconTab==='rewards')drawAncientRewards(b,app,g,button);
  else {
    const width=Math.min(320,b.w-16),left=x-Math.floor(width/2);
    panel(b,left,y-89,width,178);
    if(app.beaconTab==='main') {
      text(b,'Маяк',x,y-67,'fff0b8');
      action('beacon:rewards','1 · Древние находки',left+17,y-39,width-34);
      action('beacon:events','2 · Вызвать событие',left+17,y-12,width-34);
    } else {
      text(b,'Вызвать событие',x,y-76,'fff0b8');
      text(b,rareCallPrice+' монет · В кошельке '+g.coins,x,y-57,'ffda8c',.5);
      const options=rareCallOptions(g.clock);
      for(const [i,id] of options.entries()) {
        const row=y-43+22*i;
        action('beacon:choose:'+id,(i+1)+' · '+rareEvents[id].name,left+17,row,width-34);
        if(app.beaconChoice?.id===id)b.r(left+21,row+5,2,10,'ffcb62');
      }
      const refusal=app.beaconHint || rareCallRefusal(g);
      if(app.beaconChoice)action('beacon:confirm','Подтвердить · Enter',left+17,y+25,width-34);
      if(refusal)text(b,refusal,x,y+55,'ffae93',.5);
    }
  }
  const footer=Math.min(y+100,b.h-22);
  if(app.beaconTab!=='main')action('beacon:back','Назад · Esc',x-118,footer,112);
  action('beacon:exit','Выйти',app.beaconTab==='main'?x-56:x+6,footer,112);
}
