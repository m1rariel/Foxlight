import { surface } from './art.js';

const palettes = {
  lava:['a63e39','e26837','ffbc60','72313b'],
  honey:['a57232','cf9a42','f8d880','795131'],
  poison:['466b42','7d9c49','c4d879','304c3c'],
  dew:['5575a6','8fadd5','d9f0ed','3c4e7e'],
};
const kinds = new Set(['lava','honey','poison','dew']);
const tiles = new Map();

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
