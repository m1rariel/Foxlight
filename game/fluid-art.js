import { surface } from './art.js';

const palettes = {
  lava:['a63e39','e26837','ffbc60','72313b'],
  honey:['a57232','cf9a42','f8d880','795131'],
  poison:['466b42','7d9c49','c4d879','304c3c'],
  dew:['5575a6','8fadd5','d9f0ed','3c4e7e'],
  water:['315e86','548fae','a8d9df','274663'],
};
const kinds = new Set(['lava','honey','poison','dew']);
const plumbing = new Set(['tank','pipe','pump']);
const tiles = new Map();
const edge='2b2b40', dark='3d4e64', metal='718c9d', light='bfd0cd', brass='d5ac67';

function tile(type) {
  if (!tiles.has(type)) {
    const [base,mid,bright,shade] = palettes[type];
    const image=surface(16,16,b=>{
      b.r(0,0,16,16,base);
      if(type==='lava') {
        b.line(0,5,5,6,mid,2);
        b.line(5,6,8,11,mid,2);
        b.line(8,11,15,9,mid,2);
        b.line(1,5,5,6,bright);
        b.line(9,11,13,10,bright);
        b.r(10,3,5,2,shade);
        b.r(1,12,4,2,shade);
      } else if(type==='honey') {
        b.r(2,5,9,2,mid);
        b.r(6,10,8,2,mid);
        b.r(3,5,6,1,bright);
        b.r(9,10,4,1,bright);
        b.r(0,8,3,1,shade);
        b.r(13,4,3,1,shade);
      } else if(type==='poison') {
        for(const [x,y] of [[3,6],[11,11]]) {
          b.r(x-1,y,4,3,shade);
          b.r(x,y-1,2,3,mid);
          b.r(x,y-1,2,1,bright);
        }
        b.r(7,4,4,1,mid);
        b.r(1,12,5,1,mid);
      } else if(type==='dew') {
        for(const [x,y] of [[3,5],[11,11]]) {
          b.r(x-1,y,3,1,bright);
          b.r(x,y-1,1,3,bright);
          b.p(x+1,y+1,mid);
        }
        b.r(8,5,5,1,mid);
        b.r(1,12,5,1,shade);
      } else {
        b.r(1,5,8,1,mid);
        b.r(7,11,8,1,mid);
        b.r(2,5,3,1,bright);
      }
    });
    image.freezeLayer();
    tiles.set(type,image);
  }
  return tiles.get(type);
}
function liquid(b,x,y,type,exposed,t) {
  b.blit(tile(type),x,y);
  if(!exposed)return;
  const [,mid,bright]=palettes[type];
  const phase=((Math.floor((Number.isFinite(t)?t:0)*3)%4)+4)%4;
  b.r(x,y,16,2,mid);
  for(const start of [phase,phase+8]) {
    b.r(x+start,y,Math.min(4,16-start),1,bright);
    b.r(x+start+1,y+1,Math.min(2,15-start),1,bright);
  }
}

export function drawFluid(b,x,y,type,exposed,t=0) {
  if(!kinds.has(type))return;
  liquid(b,x,y,type,exposed,t);
}

function pipeArm(b,x,y,dx,dy) {
  if(dx) {
    b.r(x+(dx<0?0:8),y+5,8,6,edge);
    b.r(x+(dx<0?0:8),y+6,8,4,metal);
    b.r(x+(dx<0?0:8),y+6,8,1,light);
    b.r(x+(dx<0?0:8),y+9,8,1,dark);
  } else {
    b.r(x+5,y+(dy<0?0:8),6,8,edge);
    b.r(x+6,y+(dy<0?0:8),4,8,metal);
    b.r(x+6,y+(dy<0?0:8),1,8,light);
    b.r(x+9,y+(dy<0?0:8),1,8,dark);
  }
}
function drawTank(b,x,y,entry,t) {
  b.r(x+1,y,14,16,edge);
  b.r(x+2,y+2,12,12,'253e51');
  const amount=Number.isFinite(entry.amount)?Math.max(0,Math.min(8,Math.floor(entry.amount))):0;
  const height=Math.floor(12*amount/8);
  if(height && Object.hasOwn(palettes,entry.liquid)) {
    const fill=surface(16,16);
    liquid(fill,0,0,entry.liquid,true,t);
    for(let py=0;py<height;py++)for(let px=0;px<12;px++)
      b.p(x+2+px,y+14-height+py,fill.data[py*16+px+2]);
  }
  b.r(x+1,y,14,2,metal);
  b.r(x+2,y,12,1,light);
  b.r(x+1,y+14,14,2,dark);
  b.r(x+2,y+14,12,1,metal);
  b.r(x+1,y+2,1,12,light);
  b.r(x+14,y+2,1,12,dark);
  // A small glass reflection leaves the contents and level visible.
  b.r(x+3,y+3,1,3,'a1bbc1');
  for(const dy of [4,7,10])b.p(x+13,y+dy,light);
}

export function drawPlumbing(b,g,cam) {
  const entries=(g.decor??[]).filter(entry=>entry && plumbing.has(entry.item) && Number.isFinite(entry.x) && Number.isFinite(entry.y));
  const occupied=new Set(entries.map(entry=>`${entry.x},${entry.y}`));
  for(const entry of entries) {
    const x=entry.x-cam,y=entry.y;
    if(x+16<=0||x>=b.w||y+b.offsetY+16<=0||y+b.offsetY>=b.h)continue;
    if(entry.item==='tank') {drawTank(b,x,y,entry,g.clock??0);continue;}
    const connections=[[0,-1],[1,0],[0,1],[-1,0]].filter(([dx,dy])=>occupied.has(`${entry.x+dx*16},${entry.y+dy*16}`));
    if(entry.item==='pipe') {
      for(const [dx,dy] of connections)pipeArm(b,x,y,dx,dy);
      b.r(x+4,y+4,8,8,edge);
      b.r(x+5,y+5,6,6,metal);
      b.r(x+5,y+5,6,1,light);
      b.r(x+5,y+10,6,1,dark);
      b.r(x+7,y+7,2,2,brass);
    } else {
      // Pumps always expose horizontal ports; the arrow states flow direction.
      pipeArm(b,x,y,-1,0);
      pipeArm(b,x,y,1,0);
      b.r(x+3,y+2,10,12,edge);
      b.r(x+4,y+3,8,10,dark);
      b.r(x+4,y+3,8,1,metal);
      b.r(x+5,y+4,2,2,entry.enabled?'9edb8a':'af6466');
      const direction=entry.reverse?-1:1,center=x+8;
      b.r(x+5,y+8,7,1,brass);
      b.p(center+direction*2,y+7,brass);
      b.p(center+direction,y+6,brass);
      b.p(center+direction*2,y+9,brass);
      b.p(center+direction,y+10,brass);
      b.p(x+4,y+12,light);
      b.p(x+11,y+12,light);
    }
  }
}
