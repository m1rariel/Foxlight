import { limit, mix } from './art.js';
import { drawGreenPortal } from './portal-art.js';
import { drawTrailNode } from './trail-rooms.js';
import { drawDungeonScenery } from './dungeon-scenery.js';
import {
  dungeonFeatureColor, isDungeonVolume, paintDungeonFeature, paintDungeonFloor,
  paintDungeonLandmark, paintDungeonLedge, paintMineRail
} from './dungeon-props.js';
import { dungeonFeatures, dungeonId, dungeonMap, dungeonOpen, threshold } from './dungeon.js';

const materials = {
  green:['14232c','26514e','47836e','9dd6ac'],
  blue:['172036','364971','567ab2','a6def6'],
  purple:['21152d','432546','754876','c991bf'],
  gold:['231b28','50363b','966451','edc374'],
  black:['151227','342a4b','715f9c','bb9eea'],
  126:['201c28','503338','96593c','edb169'],
  127:['201b29','4b3439','8d604e','edbe86'],
  128:['261b31','513951','896277','dcb495'],
  129:['2a1c25','573741','99705c','dfa87e'],
  130:['12212d','20464b','508079','a7ca99'],
  131:['1b1b2e','353950','636087','b7c9ae'],
  132:['121d37','284364','5187a2','c8f5fb'],
  133:['251b27','47313b','806152','c0a184'],
  134:['15132c','31274b','69588e','cfacf1'],
  135:['1c2943','394d6e','7891a4','fae1a2'],
  136:['281725','542c31','91513f','edb16e'],
  137:['251525','4c2735','8d493e','f4a66e']
};

export function dungeonCamera(s,w,h) {
  const {width}=dungeonMap(s.portal);
  const cam=Math.round(limit(s.x-w/2,0,Math.max(0,width-w)));
  const base=Math.floor(h/2)+64;
  // Hold the view for ordinary hops. Follow high decks or deep drops once
  // the hero reaches the corresponding edge of the vertical dead zone.
  const floor=Math.round(limit(base,h*.37-s.y,h*.79-s.y));
  return {cam,floor};
}

function door(b,x,y,p,t,open) {
  const [ink,shade,face,edge]=p;
  const light=open?edge:'efa075';
  b.glow(x,y-38,64,light,open?.32:.12);
  b.poly(ink,x-31,y,x-31,y-53,x,y-79,x+31,y-53,x+31,y);
  for(const d of [-1,1]){
    b.line(x,y-76,x+28*d,y-52,face,5);
    b.line(x,y-77,x+28*d,y-53,edge);
    b.line(x,y-60,x+17*d,y-47,shade,3);
    for(let i=0;i<5;i++){
      b.r(x+25*d-5,y-10-i*10,10,9,shade);
      b.r(x+25*d-5,y-10-i*10,10,1,face);
    }
    b.r(x+17*d,y-46,2,46,face);
  }
  for(let i=0;i<5;i++)b.r(x-15,y-2-i*3,31,2,mix(edge,ink,.35+i*.13));
  b.star(x,y-61,4,light);
  if(open){
    const u=x+Math.round(Math.sin(t*3)*2);
    b.line(u-8,y-33,u+7,y-33,edge,2);
    for(const d of [-1,1])b.line(u+7,y-33,u+1,y-33+d*5,edge,2);
  } else {
    for(let j=-12;j<=12;j+=6)b.r(x+j,y-46,2,45,face);
    for(const v of [-40,-15])b.r(x-16,y+v,32,2,shade);
    b.oval(x,y-32,4,5,light);
    b.oval(x,y-32,2,3,ink);
    b.r(x-6,y-31,13,9,light);
    b.r(x,y-28,2,3,ink);
  }
}

export function drawDungeon(b,s,t,cam,floor) {
  const id=dungeonId(s.portal),p=materials[id],map=dungeonMap(s.portal),features=dungeonFeatures(s);
  drawDungeonScenery(b,id,cam,floor,t,map.width);
  for(let i=1;i<map.ground.length;i++){
    const u=i*64+32,x=u-cam,y=floor+map.ground[i];
    if(x<-50||x>b.w+50||y<-10||y>b.h+95||i%3!==1)continue;
    if(Math.abs(u-threshold)<76||Math.abs(u-map.exit.x)<70)continue;
    if(features.some(f=>!isDungeonVolume(f.kind)&&Math.abs(u-f.x)<55&&Math.abs(map.ground[i]-f.y)<65))continue;
    if(map.clues.some(r=>Math.abs(u-r.x)<48&&Math.abs(map.ground[i]-r.y)<65))continue;
    paintDungeonLandmark(b,id,x,y,i,p,t);
  }
  for(let i=0;i<map.ground.length;i++){
    const x=i*64-cam,y=floor+map.ground[i];
    if(x+64<=0||x>=b.w||y>=b.h)continue;
    paintDungeonFloor(b,id,x,y,i,p);
  }
  if(id===126)paintMineRail(b,cam,floor,p);
  for(const r of map.ledges){
    const x=r.x-cam,y=floor+r.y;
    if(x+r.w>0 && x<b.w && y>=-32 && y<b.h)paintDungeonLedge(b,id,x,y,r.w,p);
  }
  for(const f of features)paintDungeonFeature(b,f,cam,floor,t,p);
  for(const r of map.clues)if(r.x-cam>=-48 && r.x-cam<=b.w+48)
    drawTrailNode(b,s,r.index,r.x-cam,r.y+floor,t);
  if(cam<=threshold+40)drawGreenPortal(b,threshold-cam,floor,t,s.portal.color);
  const {x,y}=map.exit;
  if(x-cam>=-64 && x-cam<=b.w+64)door(b,x-cam,floor+y,p,t,dungeonOpen(s));
}

// One coordinate transform covers the ground, suspended paths and objectives.
export function drawDungeonRoute(b,s) {
  const map=dungeonMap(s.portal),features=dungeonFeatures(s);
  const highest=Math.min(...map.ground,...map.ledges.map(r=>r.y),...features.map(f=>f.y),map.exit.y);
  const deepest=Math.max(...map.ground,...features.map(f=>f.y+(isDungeonVolume(f.kind)?f.h:0)),map.exit.y);
  const w=Math.min(164,b.w-16),h=29,left=Math.round((b.w-w)/2),top=54;
  const x=u=>left+Math.round(u*w/map.width);
  const y=v=>top+Math.round(limit((v-highest+36)/(deepest-highest+58))*h);
  b.shade(left-5,top-5,w+10,h+10,'10111f',.78);
  for(const f of features)if(isDungeonVolume(f.kind)){
    const a=x(f.x-f.w/2),v=y(f.y),u=x(f.x+f.w/2);
    b.shade(a,v,Math.max(1,u-a),Math.max(1,y(f.y+f.h)-v),dungeonFeatureColor(f),.46);
  }
  for(let i=0;i<map.ground.length;i++){
    const a=x(i*64),v=y(map.ground[i]);
    b.r(a,v,x((i+1)*64)-a,2,'a39f96');
    if(i>0){
      const last=y(map.ground[i-1]);
      b.r(a,Math.min(v,last),1,Math.abs(v-last)+1,'a39f96');
    }
  }
  for(const r of map.ledges)b.r(x(r.x),y(r.y),Math.max(1,x(r.x+r.w)-x(r.x)),1,'83a899');
  for(const f of features)if(!isDungeonVolume(f.kind))b.r(x(f.x)-1,y(f.y)-3,3,2,dungeonFeatureColor(f));
  for(const r of map.clues)b.p(x(r.x),y(r.y)-2,'d9bf8e');
  for(const m of s.enemies??[])if(m.hp>0)b.r(x(m.x)-1,y(m.y)-3,2,2,'f58983');
  b.r(x(threshold)-1,y(0)-4,2,4,'6de4ad');
  b.r(x(map.exit.x)-1,y(map.exit.y)-4,3,4,dungeonOpen(s)?'f7c169':'ce7459');
  const u=x(s.x),v=y(s.y)-2;
  b.r(u-2,v-2,5,5,'171426');
  b.r(u-1,v-1,3,3,'fff5ca');
}
