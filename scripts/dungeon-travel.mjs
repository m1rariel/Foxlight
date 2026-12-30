import assert from 'node:assert/strict';
import { STEP, tick } from '../game/world.js';
import { dungeonFeatures, dungeonId, dungeonMap, dungeonOpen } from '../game/dungeon.js';

// Replay actual controls. Each route uses its own landmarks, including the
// moving platforms. No teleports, inventory edits or writes to quest state.
export function travelDungeon(g,step=input=>tick(g,STEP,input),back=false){
  const s=g.expedition,id=dungeonId(s.portal),map=dungeonMap(s.portal);
  assert.equal(s.trail,true);
  let frames=0;
  function press(input={}){
    assert.ok(++frames<8000&&g.expedition===s&&g.h.hp>0,
      id+' at '+[s.x,s.y,s.vy,s.seals,g.h.hp,frames].join(','));
    step(input);
  }
  function wait(done,input={}){
    while(!done())press(input);
  }
  function use(){
    press({use:true,press:true});
    if(g.expedition===s)press();
  }
  function walk(x,down=false,auto=true){
    let blocked=false;
    while(Math.abs(s.x-x)>1.4){
      const old=s.x;
      press({right:old<x,left:old>x,down,jump:auto&&blocked&&s.grounded});
      blocked=s.x===old;
    }
  }
  function land(down=false){wait(()=>s.grounded,{down});}
  function go(x,down=false){walk(x,down);land(down);}
  function hop(x){press({jump:true});walk(x,false,false);land();}
  function swim(x,up){
    while(Math.abs(s.x-x)>1.5)press({right:s.x<x,left:s.x>x,up,down:!up});
  }
  const exit=map.exit;
  if(id===130){
    if(back){
      swim(1190,false);swim(1020,false);swim(844,true);
      swim(419,false);swim(160,true);
    }else{
      swim(389,false);swim(562,false);swim(805,true);
      swim(1001,false);swim(1305,false);swim(1504,true);
    }
    land();
  }
  if(id===137){
    const path=back?[...map.ledges].reverse():map.ledges;
    go(back?1812:207);
    for(const r of path){
      hop(back?r.x+r.w-6:r.x+6);
      assert.equal(s.y,r.y,'basalt at '+r.x);
      go(back?r.x+3:r.x+r.w-3);
    }
    hop(back?202:1812);
  }
  if(id===129){
    const target=back?64:exit.x;
    while(Math.abs(s.x-target)>2)press({right:!back,left:back,jump:s.grounded});
    land(true);
  }
  if(back){
    if(id==='black'){go(857,true);use();go(1248,true);use();}
    go(64,true);
    return;
  }
  switch(id){
    case 'green':
      go(742,true);
      wait(()=>s.y<=-135);
      hop(846);break;
    case 'blue':
      for(const x of [246,882,1920]){go(x,true);use();}
      break;
    case 'purple':
      for(const m of s.enemies){
        go(m.home-96,true);
        while(m.hp){
          const dx=m.x-s.x;
          press({left:dx<-24,right:dx>24,slash:Math.abs(dx)<40});
        }
      }
      break;
    case 'gold':
      go(587,true);go(235,true);
      for(const x of [285,383,476,565])hop(x);
      go(767);go(1150,true);break;
    case 'black':
      go(363);use();go(1400);use();go(805);hop(745);break;
    case 126:
      go(256);use();wait(()=>!s.railDir);break;
    case 127:
      go(641,true);use();go(216,true);
      for(const x of [262,348,440,520,600])hop(x);
      break;
    case 128:
      go(327,true);use();go(1060,true);use();
      hop(1024);hop(950);hop(861);go(578);use();go(395);hop(313);break;
    case 131:
      go(357,true);hop(474);go(614);hop(750);go(906);hop(1036);break;
    case 133:
      for(const x of [343,742,1179])go(x,true);
      break;
    case 134:
      go(575,true);
      wait(()=>s.y<=-199&&dungeonFeatures(s)[0].x>596);
      hop(756);go(928);hop(998);break;
    case 135:
      for(const [x,y,next] of [[325,-130,444],[595,-226,763],[953,-340,1140]]){
        walk(x);wait(()=>s.y<=y);go(next);
      }
      break;
    case 136:
      for(const x of [374,1100,1370]){
        go(x-48,true);
        wait(()=>{
          const hammer=dungeonFeatures(s).find(r=>r.x===x);
          return !hammer.active&&!hammer.warning;
        });
        go(x+43,true);
      }
      go(1570,true);use();break;
  }
  go(exit.x,[129,132,137].includes(id));
  assert.equal(s.y,exit.y,id+' exit height');
  assert.ok(dungeonOpen(s),id+' door locked '+s.seals);
}

export function reachDungeonRoom(g,step=input=>tick(g,STEP,input)){
  const gate=g.expedition.portal;
  travelDungeon(g,step);
  step({press:true,use:true});
  assert.equal(g.expedition?.portal,gate);
  assert.ok(!g.expedition.trail);
  assert.equal(g.expedition.x,-176);
}

// The route itself can unlock faster running before the return trip.
export function crossColorHall(g,key){
  const target=key==='right'?168:-176;
  for(let i=0;i<300 && Math.abs(g.expedition.x-target)>1;i++)tick(g,STEP,{[key]:true});
  assert.ok(Math.abs(g.expedition.x-target)<=1);
}
