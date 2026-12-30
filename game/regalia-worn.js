// The small worn pieces share colours with the inventory illustrations.
// Anchors come from the hero's pose, including bent knees and the moving wrist.
import { regaliaPalettes } from './regalia-art.js';

const ink='211b30';

export function battleHelm(b,id,x,y) {
  const {L,M,D,l,m,g,H}=regaliaPalettes[id];
  if(id==='mini-mushroom-armor') {
    b.oval(x,y-2,14,4,ink);
    b.oval(x,y-5,10,6,ink);
    b.oval(x,y-5,9,5,M);
    b.oval(x,y-2,13,3,M);
    b.r(x-10,y,21,1,D);
    for(const [dx,dy] of [[-8,-4],[-3,-7],[4,-6],[8,-3],[0,-3]]) {
      b.r(x+dx-1,y+dy,3,2,L);
      b.p(x+dx,y+dy,H);
    }
    return;
  }
  b.r(x-10,y-4,21,5,ink);
  b.r(x-9,y-3,19,3,M);
  b.r(x-8,y-3,16,1,L);
  if(id==='boss-desert-armor') {
    for(const dx of [-8,-4,0,4,8]) {
      const top=y-11+Math.abs(dx)/2;
      b.poly(ink,x+dx-3,y-3,x+dx,top-1,x+dx+3,y-3);
      b.poly(M,x+dx-2,y-2,x+dx,top,x+dx+2,y-2);
      b.line(x+dx,top+1,x+dx-1,y-4,L);
    }
    b.oval(x+2,y-3,3,3,D);
    b.oval(x+2,y-3,2,2,l);
    b.p(x+1,y-4,H);
    return;
  }
  const tusks=id==='mini-valley-armor';
  for(const s of [-1,1]) {
    const tip=x+s*(tusks?14:11),base=x+s*8;
    b.poly(ink,base-s*3,y,tip,y-10,tip+s,y-4,base+s*2,y+2);
    b.poly(tusks?L:l,base-s,y,tip,y-8,tip,y-4,base+s*2,y+1);
    b.line(base+s*2,y,tip,y-5,tusks?M:m);
  }
  b.poly(ink,x-2,y-3,x+2,y-8,x+6,y-3,x+2,y+1);
  b.poly(tusks?g:L,x-1,y-3,x+2,y-7,x+5,y-3,x+2,y);
  b.p(x+2,y-5,H);
  if(!tusks)b.r(x+2,y-4,1,3,m);
}

export function battleCloak(b,id,x,y,trail,bob) {
  const {L,M,D,l,m,g,H}=regaliaPalettes[id];
  const end=x-(trail?22:14), hem=y+(trail?10:17)+bob;
  b.poly(ink,x-3,y-2,x+4,y+2,x-3,hem,end-3,hem-1,end+3,y+5);
  b.poly(D,x-4,y,x+2,y+2,x-4,hem-1,end-1,hem-2,end+4,y+6);
  if(id==='boss-sky-armor') {
    b.line(x-4,hem-2,end-1,hem-3,g);
    const cx=Math.round((x+end)/2)-2,cy=y+7;
    b.oval(cx,cy,4,4,g);
    b.oval(cx+1,cy-1,3,3,D);
    b.p(cx-4,cy+4,H);
    b.p(cx+5,cy+2,l);
    return;
  }
  const petals=id==='boss-jungle-armor';
  for(let i=0;i<4;i++) {
    const u=end+3*i-2, v=hem+2-i+(petals?i%2:0);
    b.poly(ink,x-6+i,y+1,u-2,v-5,u,v+1,u+4,v-2);
    b.poly(i%2?M:m,x-6+i,y+1,u-1,v-5,u,v,u+3,v-2);
    b.line(u+1,v-2,u+2,v-5,i%2?L:l);
  }
}

export function battleCoat(b,id,x,y,waist,w) {
  const {L,M,D,l,m,g,H}=regaliaPalettes[id];
  const reach=7+w;
  b.poly(ink,x-reach-1,y,x+reach+1,y,x+reach+2,waist,x+1,waist+3,x-reach-1,waist);
  b.poly(D,x-reach,y,x+reach,y,x+reach,waist-1,x+1,waist+2,x-reach,waist-1);
  b.poly(M,x+1,y,x+reach,y,x+reach,waist-1,x+1,waist+1);
  b.line(x-reach,y+1,x-3,y+2,L);
  b.line(x+2,y+2,x+reach,y+1,H);
  // The belt and near arm overlap nearly all of a crouching rabbit's chest.
  // Leave the two tassets and the far shoulder outside that overlap.
  const right=x+reach;
  b.poly(ink,right-4,y-1,right+1,y-2,right+4,y+2,right+3,y+5,right-3,y+3);
  b.poly(M,right-3,y,right+1,y-1,right+3,y+2,right+2,y+4,right-2,y+2);
  b.line(right-2,y,right+1,y-1,L);
  for(const s of [-1,1]){
    const edge=x+s*reach;
    b.poly(ink,edge-s*4,waist-1,edge,waist-2,edge+3*s,waist+4,edge-s*3,waist+5);
    b.line(edge-s*2,waist+1,edge+s,waist+3,D,3);
    b.line(edge-s*2,waist+3,edge+s,waist+2,L);
    b.p(edge,waist+2,l);
  }
  if(id==='boss-valley-armor') {
    b.line(right,y+2,right+4,y-2,l,2);
    for(const dx of [-4,0,4]){
      b.line(x+dx-1,y+1,x+dx,waist-2,L);
      b.line(x+dx,waist-2,x+dx+2,waist-4,l);
    }
  }else if(id==='boss-mushroom-armor'){
    b.oval(right,y+1,2,2,l);
    b.p(right,y,H);
    b.oval(x+2,y+4,3,3,m);
    b.oval(x+2,y+3,2,2,l);
    for(const s of [-1,1])b.line(x+2,waist-1,x+2+s*4,y+4,L);
  }else if(id==='boss-frost-armor'){
    b.poly(H,right-1,y,right+3,y+1,right+4,y+6);
    for(const dx of [-5,-1,3,6])b.poly(L,x+dx-1,y+1,x+dx+2,y+1,x+dx,waist+(dx===3?1:-1));
  }else{
    b.r(right,y+1,2,2,g);
    b.oval(x+2,y+4,4,3,ink);
    for(const dx of [0,2,4])b.r(x+dx,y+3,1,3,dx===2?H:g);
    b.r(x-4,y+2,2,2,l);
  }
}

export function battleGreaves(b,id,x,y,w) {
  const {L,M,D,l}=regaliaPalettes[id];
  for(const s of [-1,1]){
    const u=x+s*(5+w);
    b.poly(ink,u-3,y-2,u+3,y-2,u+4,y+2,u,y+5,u-3,y+3);
    b.r(u-2,y-1,5,4,D);
    b.line(u-2,y,u,y+2,M,2);
    b.line(u,y+2,u+2,y,l);
    b.r(u-1,y-1,3,1,L);
  }
}

export function battleGlove(b,id,x,y,ex,ey) {
  const {L,M,D,l,H}=regaliaPalettes[id];
  const u=Math.round((x+ex)/2),v=Math.round((y+ey)/2);
  b.line(u,v,x,y,D,5);
  b.line(u,v-1,x,y-1,L,2);
  b.oval(x,y,3,3,ink);
  b.oval(x,y,2,2,M);
  if(id==='mini-jungle-armor')b.line(u,v,u-2,v-4,l,2);
  if(id==='mini-crystal-armor')b.poly(l,u-2,v,u,v-5,u+2,v);
  if(id==='boss-depths-armor')b.r(x+1,y-1,1,3,l);
  b.r(x-1,y-2,2,1,H);
}

export function battleBoots(b,armor,kx,ky,x,y) {
  if(armor.legs) {
    const p=regaliaPalettes[armor.legs];
    b.line(kx,ky-1,x,y-4,p.D,4);
    b.r(kx-2,ky-2,5,3,p.M);
    b.r(kx-1,ky-2,4,1,p.L);
    b.p(kx+1,ky,p.l);
  }
  if(armor.feet) {
    const p=regaliaPalettes[armor.feet];
    b.r(x-2,y-5,5,4,p.D);
    b.r(x-1,y-4,4,2,p.M);
    b.r(x,y-3,4,2,p.L);
    b.line(x-3,y-3,x-5,y-7,p.M,2);
    b.p(x-4,y-6,p.H);
  }
}
