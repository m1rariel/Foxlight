import { drawCreature } from './creature-art.js';
import { biomeMobStats } from './biome-creatures.js';
import { beamEnd } from './mob-biomes.js';

// World-space tells share the locked targets used for contact.
export function drawBiomeMob(b,g,m,cam) {
  if(!Object.hasOwn(biomeMobStats,m.id) || !m.ai || m.stun || m.freeze || m.respawn>0)return;
  const a=m.ai, x=m.x-cam, y=m.y, u=a.targetX-cam, floor=a.floor;
  const t=g.t, d=a.dir??m.dir, danger=m.attacking, tell=m.warning;
  if(m.id==='crystal-crab' && a.state==='shell') {
    b.poly('304766',x-14,y-3,x-11,y-14,x,y-22,x+12,y-16,x+15,y-3);
    b.poly('72bcc8',x-11,y-11,x,y-22,x+12,y-16,x+3,y-9);
    b.line(x,y-20,x+3,y-9,'effffd',2);
  }
  if(m.id==='living-geode' && a.lit) {
    const r=12+Math.round(4*Math.sin(t*8));
    b.glow(x,y-13,r,'e996ff',.46);
    b.star(x-4,y-21,2+Math.round((1+Math.sin(t*8))/2),'ffedfe');
  }
  if(m.id==='floating-eye' && a.blind>0) {
    b.line(x-7,y-21,x+7,y-18,'f4ffee',3);
    b.star(x+4,y-26,2,'d3fff6');
  }
  if(m.id==='star-deer' && a.backing>0)b.star(x-12*d,y-15,3,'ffe8a9');
  if(!tell && !danger)return;
  const p=Math.min(1,a.time/(tell?a.windup:a.duration));
  switch(a.kind) {
    case 'beam': {
      const end=beamEnd(g,m), abyss=m.id==='abyss-eye', tint=abyss?'cc82ff':'8afff3';
      b.line(x,y-14,end.x-cam,end.y,abyss?'55236c':'2e637a',danger?7:3);
      b.line(x,y-14,end.x-cam,end.y,danger?'fff4ff':tint,danger?3:1);
      b.oval(x+2*d,y-14,tell?2:4,tell?5:4,tint);
      break;
    }
    case 'blinkClaws': {
      const pos=danger?a.origin:m;
      if(pos && a.blink)for(let i=0;i<5;i++){
        const drift=(p*23+i*4)%26;
        b.oval(pos.x-cam+(i-2)*5,pos.y-5-drift,5+drift*.17,3+drift*.12,i%2?'30283a':'4d4156');
      }
      if(danger)slashes(b,x,y,d,'ffc0a9');
      break;
    }
    case 'mirror':
      for(const side of [-1,1]){
        const px=a.blink? a.blink.x-cam+side*(14+12*p):x+side*20;
        drawCreature(b,m.id,'idle',t,px,a.blink?.y??y,side,true,false,.34*(1-(danger?p:0)));
      }
      if(danger)slashes(b,x,y,d,'e8faff');
      break;
    case 'wave': {
      const r=danger?Math.max(4,64*Math.min(1,a.time/.38)):8+19*p;
      ring(b,x,y-14,Math.max(4,r-5),danger?'623285':'6f487a');
      ring(b,x,y-14,r,danger?'ffd1fa':'d996d6');
      break;
    }
    case 'pillars':
      for(const mark of a.marks) {
        const px=mark.x-cam, floor=mark.y;
        b.oval(px,floor-2,9,4,'762b64');b.oval(px,floor-3,7,3,'381c46');
        const pts=[[0,-9],[6,0],[-8,-5],[8,-5],[-6,0],[0,-9]];
        for(let i=1;i<pts.length;i++)
          b.line(px+pts[i-1][0],floor+pts[i-1][1],px+pts[i][0],floor+pts[i][1],'ffc6fb');
        if(danger) {
          b.poly('b32d68',px-7,floor,px-5,floor-33,px,floor-47,px+7,floor-34,px+7,floor);
          b.poly('ffd2a9',px-2,floor,px-4,floor-25,px+2,floor-43,px+3,floor);
        }
      }
      break;
    case 'lightning': {
      const mark=a.marks[0];
      if(!mark)break;
      const u=mark.x-cam,floor=mark.y;
      b.line(u-11,floor-1,u+11,floor-1,'6bcfff',2);
      b.line(u-7,floor-4,u+7,floor-4,'fff1ab',2);
      b.star(u,floor-6,3,'fffad1');
      if(danger){
        const pts=[[u+6,floor-76],[u-5,floor-54],[u+4,floor-48],[u-4,floor-24],[u+4,floor-19],[u,floor]];
        for(let i=1;i<pts.length;i++) {
          b.line(...pts[i-1],...pts[i],'6098ff',6);
          b.line(...pts[i-1],...pts[i],'fffeee',2);
        }
      }
      break;
    }
    case 'dust':
      for(let i=0;i<9;i++) {
        const q=((i*7)%11+1)/12, spread=danger?49*Math.min(1,a.time/.24):11;
        b.star(x+d*(4+spread*q),y-14+Math.sin(i*5+t*12)*11,i%3===0?2:1,i%2?'ffd0ff':'a9ffed');
      }
      break;
    case 'drop':
      b.line(x,y-19,x+d,y-44,'d9ffff');
      b.star(u,floor-4,3,'aaeef4');
      break;
    case 'bounds':
      for(let i=0;i<4;i++)b.oval(x+d*(13+i*4),y-10-Math.sin(p*6+i)*4,4,3,i%2?'482548':'292238');
      break;
    case 'orb':case 'gust':
      if(tell)b.glow(x+10*d,y-14,10+8*p,a.kind==='orb'?'82caff':'dbfaff',.62);
      break;
    case 'sword':
      if(tell)b.line(x+2,y-20,x-2,y-15,'fff3bb',2);
      else b.line(x+d*11,y-14,x+d*49,y-10,'ffb796',4);
      break;
    case 'spear':
      if(danger)b.line(x+d*8,y-16,x+d*45,y-11,'ffe39b',3);
      break;
    default:
      if(danger)slashes(b,x,y,d,m.zone==='crystal'?'d4ffff':'ffe7ab');
  }
}

function slashes(b,x,y,d,color) {
  for(let i=0;i<3;i++)b.line(x+d*(12+i*3),y-22+i*5,x+d*(24+i*3),y-16+i*5,color);
}
function ring(b,x,y,r,color) {
  for(let i=0;i<32;i++) {
    const a=i*Math.PI/16, q=a+Math.PI/16;
    b.line(x+Math.cos(a)*r,y+Math.sin(a)*r,x+Math.cos(q)*r,y+Math.sin(q)*r,color);
  }
}

export function drawSkyShot(b,p,x,y) {
  if(p.kind==='skyOrb') {
    b.glow(x,y,13,'70bbff',.65);
    b.oval(x,y,5,5,'3b6bbc');
    b.star(x,y,4,'edf7ff');
    return true;
  }
  if(p.kind==='skyGust') {
    const d=Math.sign(p.vx)||1;
    for(let i=-1;i<=1;i++) {
      b.line(x-d*8,y+i*4,x+d*2,y+i*4-3,'92bad1',2);
      b.p(x+d*3,y+i*4-3,'effeff');
    }
    return true;
  }
  return false;
}
